import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import Stripe from "stripe";
import {
  BookingStatus,
  Currency,
  PaymentProvider,
  PaymentStatus,
  RefundReason,
  RefundStatus,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { RecordOfflinePaymentDto } from "./dto/record-offline-payment.dto";

type CheckoutBooking = {
  id: string;
  reference: string;
  currency: Currency;
  totalAmount: { toString(): string };
  taxAmount: { toString(): string };
  deliveryAmount: { toString(): string };
  paymentExpiresAt: Date;
  user: { email: string };
  category: { name: string };
};

type CheckoutPayment = {
  id: string;
  provider: PaymentProvider;
  amount: { toString(): string };
};

type EsewaResponse = {
  transaction_code: string;
  status: string;
  total_amount: string | number;
  transaction_uuid: string;
  product_code: string;
  signed_field_names: string;
  signature: string;
  [key: string]: string | number;
};

@Injectable()
export class PaymentsService {
  private readonly stripe: Stripe;
  private readonly stripeSecretKey: string;
  private readonly stripeWebhookSecret: string;
  private readonly stripeTtlMinutes: number;
  private readonly webUrl: string;
  private readonly apiPublicUrl: string;
  private readonly esewaProductCode: string;
  private readonly esewaSecretKey: string;
  private readonly esewaPaymentUrl: string;
  private readonly esewaStatusUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.stripeSecretKey =
      config.getOrThrow<string>("STRIPE_SECRET_KEY");
    this.stripeWebhookSecret = config.getOrThrow<string>(
      "STRIPE_WEBHOOK_SECRET",
    );
    this.stripeTtlMinutes = config.get<number>(
      "STRIPE_CHECKOUT_TTL_MINUTES",
      30,
    );
    this.webUrl = config.getOrThrow<string>("WEB_URL");
    this.apiPublicUrl = config.getOrThrow<string>("API_PUBLIC_URL");
    this.esewaProductCode =
      config.getOrThrow<string>("ESEWA_PRODUCT_CODE");
    this.esewaSecretKey = config.getOrThrow<string>("ESEWA_SECRET_KEY");
    this.esewaPaymentUrl =
      config.getOrThrow<string>("ESEWA_PAYMENT_URL");
    this.esewaStatusUrl =
      config.getOrThrow<string>("ESEWA_STATUS_URL");
    this.stripe = new Stripe(this.stripeSecretKey);
  }

  async createCheckout(
    booking: CheckoutBooking,
    payment: CheckoutPayment,
  ) {
    if (payment.provider === PaymentProvider.STRIPE) {
      return this.createStripeCheckout(booking, payment);
    }

    if (payment.provider === PaymentProvider.ESEWA) {
      return this.createEsewaCheckout(booking, payment);
    }

    throw new BadRequestException(
      "Offline payments cannot be initiated by customers",
    );
  }

  async handleStripeWebhook(rawBody: Buffer, signature: string) {
    if (
      !this.stripeWebhookSecret.startsWith("whsec_") ||
      this.stripeWebhookSecret.includes("replace_")
    ) {
      throw new ConflictException(
        "Stripe webhook sandbox credentials are not configured",
      );
    }

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.stripeWebhookSecret,
      );
    } catch {
      throw new UnauthorizedException("Invalid Stripe webhook signature");
    }

    const webhook = await this.claimWebhook(
      PaymentProvider.STRIPE,
      event.id,
      event.type,
      rawBody,
    );

    if (webhook.processedAt) {
      return { received: true, duplicate: true };
    }

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;

      if (session.payment_status !== "paid") {
        throw new BadRequestException(
          "Stripe Checkout Session is not paid",
        );
      }

      const payment = await this.findStripePayment(session);
      this.assertProviderAmount(
        payment.amount,
        session.amount_total === null ? null : session.amount_total / 100,
        payment.currency,
        session.currency?.toUpperCase(),
      );
      await this.confirmPayment(
        payment.id,
        webhook.id,
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id,
        {
          checkoutSessionId: session.id,
          paymentStatus: session.payment_status,
        },
      );
    } else if (event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const payment = await this.findStripePayment(session);
      await this.expirePayment(payment.id, webhook.id);
    } else {
      await this.markWebhookProcessed(webhook.id);
    }

    return { received: true };
  }

  async handleEsewaSuccess(paymentAttemptId: string, encodedData: string) {
    const response = decodeEsewaResponse(encodedData);

    if (
      !verifyEsewaSignedFields(
        response,
        response.signed_field_names,
        response.signature,
        this.esewaSecretKey,
      )
    ) {
      throw new UnauthorizedException("Invalid eSewa response signature");
    }

    if (
      response.status !== "COMPLETE" ||
      response.product_code !== this.esewaProductCode ||
      response.transaction_uuid !== paymentAttemptId
    ) {
      throw new BadRequestException("eSewa returned an invalid payment result");
    }

    const payment = await this.prisma.paymentAttempt.findFirst({
      where: {
        id: paymentAttemptId,
        provider: PaymentProvider.ESEWA,
      },
    });

    if (!payment) {
      throw new BadRequestException("eSewa payment attempt was not found");
    }

    this.assertProviderAmount(
      payment.amount,
      Number(response.total_amount),
      payment.currency,
      Currency.NPR,
    );

    const status = await this.verifyEsewaStatus(
      payment.id,
      formatAmount(payment.amount),
    );

    if (
      status.status !== "COMPLETE" ||
      status.product_code !== this.esewaProductCode ||
      status.transaction_uuid !== payment.id ||
      Number(status.total_amount) !== Number(payment.amount)
    ) {
      throw new BadRequestException(
        "eSewa could not verify the completed payment",
      );
    }

    const raw = Buffer.from(JSON.stringify(response));
    const webhook = await this.claimWebhook(
      PaymentProvider.ESEWA,
      response.transaction_code,
      "PAYMENT_COMPLETE",
      raw,
    );

    if (!webhook.processedAt) {
      await this.confirmPayment(
        payment.id,
        webhook.id,
        response.transaction_code,
        response,
      );
    }

    return payment.bookingId;
  }

  async handleEsewaFailure(paymentAttemptId: string) {
    const payment = await this.prisma.paymentAttempt.findFirst({
      where: {
        id: paymentAttemptId,
        provider: PaymentProvider.ESEWA,
      },
    });

    if (!payment || payment.status !== PaymentStatus.PENDING) {
      return payment?.bookingId;
    }

    const status = await this.verifyEsewaStatus(
      payment.id,
      formatAmount(payment.amount),
    );

    if (status.status === "COMPLETE" || status.status === "PENDING") {
      throw new ConflictException(
        "eSewa still reports this payment as complete or pending",
      );
    }

    await this.prisma.$transaction([
      this.prisma.paymentAttempt.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.CANCELLED,
          failureReason: "Customer returned through the eSewa failure flow",
        },
      }),
      this.prisma.booking.update({
        where: { id: payment.bookingId },
        data: { status: BookingStatus.PAYMENT_FAILED },
      }),
    ]);

    return payment.bookingId;
  }

  async processRefund(refundId: string) {
    const refund = await this.prisma.refund.findUnique({
      where: { id: refundId },
      include: { paymentAttempt: true },
    });

    if (!refund) {
      throw new BadRequestException("Refund was not found");
    }

    if (refund.status === RefundStatus.SUCCEEDED) {
      return refund;
    }

    if (
      refund.paymentAttempt.provider === PaymentProvider.ESEWA ||
      refund.paymentAttempt.provider === PaymentProvider.OFFLINE
    ) {
      return this.prisma.refund.update({
        where: { id: refund.id },
        data: { status: RefundStatus.MANUAL_REQUIRED },
      });
    }

    if (
      !this.stripeSecretKey.startsWith("sk_test_") ||
      this.stripeSecretKey.includes("replace_")
    ) {
      return this.prisma.refund.update({
        where: { id: refund.id },
        data: {
          status: RefundStatus.FAILED,
          failureReason: "Stripe test-mode credentials are not configured",
        },
      });
    }

    if (!refund.paymentAttempt.providerPaymentId) {
      throw new ConflictException(
        "Stripe payment reference is missing",
      );
    }

    await this.prisma.refund.update({
      where: { id: refund.id },
      data: {
        status: RefundStatus.PROCESSING,
        failureReason: null,
      },
    });

    try {
      const stripeRefund = await this.stripe.refunds.create(
        {
          payment_intent: refund.paymentAttempt.providerPaymentId,
          amount: Math.round(Number(refund.amount) * 100),
          metadata: {
            refundId: refund.id,
            bookingId: refund.bookingId,
          },
        },
        { idempotencyKey: refund.id },
      );
      return this.finalizeRefund(
        refund.id,
        refund.paymentAttemptId,
        stripeRefund.id,
      );
    } catch (error) {
      return this.prisma.refund.update({
        where: { id: refund.id },
        data: {
          status: RefundStatus.FAILED,
          failureReason:
            error instanceof Error
              ? error.message.slice(0, 1_000)
              : "Stripe refund failed",
        },
      });
    }
  }

  async completeManualRefund(
    actorId: string,
    refundId: string,
    providerReference: string,
  ) {
    const refund = await this.prisma.refund.findUnique({
      where: { id: refundId },
    });

    if (!refund) {
      throw new BadRequestException("Refund was not found");
    }

    if (
      refund.status !== RefundStatus.MANUAL_REQUIRED &&
      refund.status !== RefundStatus.FAILED
    ) {
      throw new ConflictException(
        "Refund is not awaiting manual completion",
      );
    }

    const completed = await this.finalizeRefund(
      refund.id,
      refund.paymentAttemptId,
      providerReference,
    );
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: "MANUAL_REFUND_COMPLETED",
        entityType: "Refund",
        entityId: refund.id,
        metadata: { providerReference },
      },
    });
    return completed;
  }

  async recordOfflinePayment(
    actorId: string,
    bookingId: string,
    input: RecordOfflinePaymentDto,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new BadRequestException("Booking was not found");
    }

    if (
      booking.status !== BookingStatus.PENDING_PAYMENT ||
      booking.paymentExpiresAt <= new Date()
    ) {
      throw new ConflictException(
        "Booking is not awaiting a valid payment",
      );
    }

    const paymentId = randomUUID();
    const now = new Date();
    const [, payment] = await this.prisma.$transaction([
      this.prisma.paymentAttempt.updateMany({
        where: {
          bookingId,
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.CANCELLED,
          failureReason: "Replaced by staff-recorded offline payment",
        },
      }),
      this.prisma.paymentAttempt.create({
        data: {
          id: paymentId,
          bookingId,
          provider: PaymentProvider.OFFLINE,
          status: PaymentStatus.SUCCEEDED,
          amount: booking.totalAmount,
          currency: booking.currency,
          providerReference: `OFFLINE-${paymentId}`,
          providerPayload: {
            method: input.method,
            reference: input.reference.trim(),
            note: input.note?.trim() ?? null,
            receivedById: actorId,
          },
          paidAt: now,
        },
      }),
      this.prisma.booking.update({
        where: { id: bookingId },
        data: {
          status: BookingStatus.CONFIRMED,
          confirmedAt: now,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "OFFLINE_PAYMENT_RECORDED",
          entityType: "Booking",
          entityId: bookingId,
          metadata: {
            paymentAttemptId: paymentId,
            method: input.method,
            reference: input.reference.trim(),
            amount: booking.totalAmount.toString(),
            currency: booking.currency,
          },
        },
      }),
      ...(Number(booking.securityDeposit) > 0
        ? [
            this.prisma.depositAccount.upsert({
              where: { bookingId },
              create: {
                bookingId,
                amount: booking.securityDeposit,
                currency: booking.currency,
              },
              update: {},
            }),
          ]
        : []),
    ]);

    return payment;
  }

  private async createStripeCheckout(
    booking: CheckoutBooking,
    payment: CheckoutPayment,
  ) {
    if (
      !this.stripeSecretKey.startsWith("sk_test_") ||
      this.stripeSecretKey.includes("replace_")
    ) {
      throw new ConflictException(
        "Stripe test-mode credentials are not configured",
      );
    }

    const session = await this.stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: booking.user.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: booking.currency.toLowerCase(),
            unit_amount: Math.round(Number(booking.totalAmount) * 100),
            product_data: {
              name: `${booking.category.name} rental`,
              description: `Booking ${booking.reference}`,
            },
          },
        },
      ],
      metadata: {
        bookingId: booking.id,
        paymentAttemptId: payment.id,
        bookingReference: booking.reference,
      },
      success_url: `${this.webUrl}/bookings/${booking.id}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.webUrl}/bookings/${booking.id}/payment-cancelled`,
      expires_at: Math.floor(
        (Date.now() + this.stripeTtlMinutes * 60_000) / 1_000,
      ),
    });

    if (!session.url) {
      throw new Error("Stripe did not return a Checkout URL");
    }

    await this.prisma.paymentAttempt.update({
      where: { id: payment.id },
      data: {
        providerReference: session.id,
        checkoutUrl: session.url,
        providerPayload: {
          checkoutSessionId: session.id,
          expiresAt: session.expires_at,
        },
      },
    });

    return {
      provider: PaymentProvider.STRIPE,
      method: "REDIRECT" as const,
      url: session.url,
      expiresAt: new Date(session.expires_at * 1_000),
    };
  }

  private async createEsewaCheckout(
    booking: CheckoutBooking,
    payment: CheckoutPayment,
  ) {
    const totalAmount = formatAmount(booking.totalAmount);
    const taxAmount = formatAmount(booking.taxAmount);
    const deliveryAmount = formatAmount(booking.deliveryAmount);
    const amount = formatAmount(
      Number(totalAmount) - Number(taxAmount) - Number(deliveryAmount),
    );
    const signedFieldNames =
      "total_amount,transaction_uuid,product_code";
    const signature = signEsewaFields(
      {
        total_amount: totalAmount,
        transaction_uuid: payment.id,
        product_code: this.esewaProductCode,
      },
      signedFieldNames,
      this.esewaSecretKey,
    );
    const fields = {
      amount,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      transaction_uuid: payment.id,
      product_code: this.esewaProductCode,
      product_service_charge: "0.00",
      product_delivery_charge: deliveryAmount,
      success_url: `${this.apiPublicUrl}/api/payments/esewa/success?paymentAttemptId=${payment.id}`,
      failure_url: `${this.apiPublicUrl}/api/payments/esewa/failure?paymentAttemptId=${payment.id}`,
      signed_field_names: signedFieldNames,
      signature,
    };

    await this.prisma.paymentAttempt.update({
      where: { id: payment.id },
      data: {
        providerReference: payment.id,
        checkoutUrl: this.esewaPaymentUrl,
        providerPayload: fields,
      },
    });

    return {
      provider: PaymentProvider.ESEWA,
      method: "FORM_POST" as const,
      formAction: this.esewaPaymentUrl,
      fields,
      expiresAt: new Date(Date.now() + 5 * 60_000),
    };
  }

  private async findStripePayment(session: Stripe.Checkout.Session) {
    const paymentAttemptId = session.metadata?.paymentAttemptId;
    const payment = await this.prisma.paymentAttempt.findFirst({
      where: {
        provider: PaymentProvider.STRIPE,
        OR: [
          { providerReference: session.id },
          ...(paymentAttemptId ? [{ id: paymentAttemptId }] : []),
        ],
      },
    });

    if (!payment) {
      throw new BadRequestException("Stripe payment attempt was not found");
    }

    return payment;
  }

  private assertProviderAmount(
    expected: { toString(): string },
    received: number | null,
    expectedCurrency: Currency,
    receivedCurrency: string | undefined,
  ) {
    if (
      received === null ||
      Number(expected) !== received ||
      expectedCurrency !== receivedCurrency
    ) {
      throw new BadRequestException(
        "Payment amount or currency does not match the booking",
      );
    }
  }

  private async confirmPayment(
    paymentId: string,
    webhookId: string,
    providerPaymentId: string | undefined,
    providerPayload: object,
  ) {
    await this.prisma.$transaction(async (transaction) => {
      const payment = await transaction.paymentAttempt.findUnique({
        where: { id: paymentId },
      });

      if (!payment) {
        throw new BadRequestException("Payment attempt was not found");
      }

      if (payment.status === PaymentStatus.SUCCEEDED) {
        await transaction.paymentWebhookEvent.update({
          where: { id: webhookId },
          data: { processedAt: new Date() },
        });
        return;
      }

      if (payment.status !== PaymentStatus.PENDING) {
        throw new ConflictException("Payment attempt is no longer pending");
      }

      const now = new Date();
      const booking = await transaction.booking.findUniqueOrThrow({
        where: { id: payment.bookingId },
      });
      await transaction.paymentAttempt.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCEEDED,
          providerPaymentId,
          providerPayload,
          paidAt: now,
        },
      });
      const confirmed = await transaction.booking.updateMany({
        where: {
          id: payment.bookingId,
          status: BookingStatus.PENDING_PAYMENT,
          paymentExpiresAt: { gt: now },
        },
        data: {
          status: BookingStatus.CONFIRMED,
          confirmedAt: now,
        },
      });

      if (confirmed.count !== 1) {
        throw new ConflictException(
          "Booking payment window expired before confirmation",
        );
      }

      if (Number(booking.securityDeposit) > 0) {
        await transaction.depositAccount.upsert({
          where: { bookingId: booking.id },
          create: {
            bookingId: booking.id,
            amount: booking.securityDeposit,
            currency: booking.currency,
          },
          update: {},
        });
      }

      await transaction.auditLog.create({
        data: {
          action: "BOOKING_PAYMENT_CONFIRMED",
          entityType: "Booking",
          entityId: payment.bookingId,
          metadata: {
            paymentAttemptId: payment.id,
            provider: payment.provider,
            amount: payment.amount.toString(),
            currency: payment.currency,
          },
        },
      });
      await transaction.paymentWebhookEvent.update({
        where: { id: webhookId },
        data: { processedAt: now },
      });
    });
  }

  private async expirePayment(paymentId: string, webhookId: string) {
    await this.prisma.$transaction(async (transaction) => {
      const payment = await transaction.paymentAttempt.findUnique({
        where: { id: paymentId },
      });

      if (payment?.status === PaymentStatus.PENDING) {
        await transaction.paymentAttempt.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.CANCELLED },
        });
        await transaction.booking.updateMany({
          where: {
            id: payment.bookingId,
            status: BookingStatus.PENDING_PAYMENT,
          },
          data: { status: BookingStatus.EXPIRED },
        });
      }

      await transaction.paymentWebhookEvent.update({
        where: { id: webhookId },
        data: { processedAt: new Date() },
      });
    });
  }

  private async claimWebhook(
    provider: PaymentProvider,
    externalEventId: string,
    eventType: string,
    rawBody: Buffer,
  ) {
    return this.prisma.paymentWebhookEvent.upsert({
      where: {
        provider_externalEventId: { provider, externalEventId },
      },
      create: {
        provider,
        externalEventId,
        eventType,
        payloadHash: createHash("sha256").update(rawBody).digest("hex"),
      },
      update: {},
    });
  }

  private markWebhookProcessed(id: string) {
    return this.prisma.paymentWebhookEvent.update({
      where: { id },
      data: { processedAt: new Date() },
    });
  }

  private async verifyEsewaStatus(
    transactionUuid: string,
    totalAmount: string,
  ) {
    const url = new URL(this.esewaStatusUrl);
    url.searchParams.set("product_code", this.esewaProductCode);
    url.searchParams.set("total_amount", totalAmount);
    url.searchParams.set("transaction_uuid", transactionUuid);
    const response = await fetch(url);

    if (!response.ok) {
      throw new BadRequestException(
        "eSewa payment verification is unavailable",
      );
    }

    return (await response.json()) as {
      product_code: string;
      transaction_uuid: string;
      total_amount: number;
      status: string;
      ref_id: string | null;
    };
  }

  private async finalizeRefund(
    refundId: string,
    paymentAttemptId: string,
    providerReference: string,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const completed = await transaction.refund.update({
        where: { id: refundId },
        data: {
          status: RefundStatus.SUCCEEDED,
          providerReference,
          failureReason: null,
          processedAt: new Date(),
        },
      });
      const payment = await transaction.paymentAttempt.findUniqueOrThrow({
        where: { id: paymentAttemptId },
      });
      const aggregate = await transaction.refund.aggregate({
        where: {
          paymentAttemptId,
          status: RefundStatus.SUCCEEDED,
        },
        _sum: { amount: true },
      });
      const refundedAmount = Number(aggregate._sum.amount ?? 0);
      await transaction.paymentAttempt.update({
        where: { id: paymentAttemptId },
        data: {
          status:
            refundedAmount >= Number(payment.amount)
              ? PaymentStatus.REFUNDED
              : PaymentStatus.PARTIALLY_REFUNDED,
          },
      });
      const depositAccount = await transaction.depositAccount.findUnique({
        where: { bookingId: completed.bookingId },
      });

      if (
        depositAccount &&
        (completed.reason === RefundReason.SECURITY_DEPOSIT_RETURN ||
          completed.reason === RefundReason.CUSTOMER_CANCELLATION ||
          completed.reason === RefundReason.COMPANY_CANCELLATION)
      ) {
        const depositRefund =
          completed.reason === RefundReason.SECURITY_DEPOSIT_RETURN
            ? Math.min(Number(completed.amount), Number(depositAccount.amount))
            : Number(depositAccount.amount);
        await transaction.depositAccount.update({
          where: { id: depositAccount.id },
          data: {
            status:
              depositRefund >= Number(depositAccount.amount)
                ? "REFUNDED"
                : "PARTIALLY_REFUNDED",
            refundedAmount: depositRefund,
          },
        });
      }
      return completed;
    });
  }
}

export function signEsewaFields(
  values: Record<string, string>,
  signedFieldNames: string,
  secret: string,
): string {
  const message = signedFieldNames
    .split(",")
    .map((field) => `${field}=${values[field]}`)
    .join(",");
  return createHmac("sha256", secret).update(message).digest("base64");
}

export function verifyEsewaSignedFields(
  values: Record<string, string | number>,
  signedFieldNames: string,
  signature: string,
  secret: string,
): boolean {
  const normalized = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, String(value)]),
  );
  const expected = Buffer.from(
    signEsewaFields(normalized, signedFieldNames, secret),
  );
  const provided = Buffer.from(signature);
  return (
    expected.length === provided.length &&
    timingSafeEqual(expected, provided)
  );
}

function decodeEsewaResponse(encodedData: string): EsewaResponse {
  try {
    const parsed = JSON.parse(
      Buffer.from(encodedData, "base64").toString("utf8"),
    ) as Partial<EsewaResponse>;
    const required = [
      "transaction_code",
      "status",
      "total_amount",
      "transaction_uuid",
      "product_code",
      "signed_field_names",
      "signature",
    ] as const;

    if (required.some((field) => parsed[field] === undefined)) {
      throw new Error("Missing eSewa response fields");
    }

    return parsed as EsewaResponse;
  } catch {
    throw new BadRequestException("Invalid eSewa response data");
  }
}

function formatAmount(value: { toString(): string } | number): string {
  return Number(value).toFixed(2);
}
