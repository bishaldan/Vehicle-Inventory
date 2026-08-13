import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BookingStatus,
  CancellationRequestStatus,
  PaymentStatus,
  RefundReason,
  RefundStatus,
} from "../generated/prisma/enums";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { CompleteManualRefundDto } from "./dto/complete-manual-refund.dto";
import { RequestCancellationDto } from "./dto/request-cancellation.dto";
import { ReviewCancellationDto } from "./dto/review-cancellation.dto";
import { UpsertCancellationPolicyDto } from "./dto/upsert-cancellation-policy.dto";
import { cancellationRefund } from "./refund-calculator";

const POLICY_CODE = "STANDARD_CANCELLATION";
const CUSTOMER_CANCELLABLE_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.PREPARING,
  BookingStatus.READY_FOR_PICKUP,
  BookingStatus.OUT_FOR_DELIVERY,
];

@Injectable()
export class CancellationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  findPolicy() {
    return this.prisma.cancellationPolicy.upsert({
      where: { code: POLICY_CODE },
      create: { code: POLICY_CODE },
      update: {},
    });
  }

  async updatePolicy(
    actorId: string,
    input: UpsertCancellationPolicyDto,
  ) {
    if (
      input.partialRefundMinimumHours >= input.fullRefundMinimumHours
    ) {
      throw new BadRequestException(
        "Partial-refund threshold must be below the full-refund threshold",
      );
    }

    const [policy] = await this.prisma.$transaction([
      this.prisma.cancellationPolicy.upsert({
        where: { code: POLICY_CODE },
        create: { code: POLICY_CODE, ...input },
        update: input,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "CANCELLATION_POLICY_UPDATED",
          entityType: "CancellationPolicy",
          entityId: POLICY_CODE,
          metadata: {
            fullRefundMinimumHours: input.fullRefundMinimumHours,
            partialRefundMinimumHours:
              input.partialRefundMinimumHours,
            partialRefundPercentage: input.partialRefundPercentage,
          },
        },
      }),
    ]);
    return policy;
  }

  async request(
    userId: string,
    bookingId: string,
    input: RequestCancellationDto,
  ) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId },
      include: {
        payments: {
          where: { status: PaymentStatus.SUCCEEDED },
          orderBy: { paidAt: "desc" },
        },
        cancellationRequests: {
          where: { status: CancellationRequestStatus.PENDING },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException("Booking not found");
    }

    if (!CUSTOMER_CANCELLABLE_STATUSES.includes(booking.status)) {
      throw new ConflictException(
        "This booking cannot be cancelled by the customer",
      );
    }

    if (booking.cancellationRequests.length > 0) {
      throw new ConflictException(
        "A cancellation request is already pending",
      );
    }

    const payment = booking.payments[0];
    if (!payment) {
      throw new ConflictException(
        "A successful payment was not found for this booking",
      );
    }

    const hoursBeforePickup =
      (booking.pickupAt.getTime() - Date.now()) / 3_600_000;

    if (hoursBeforePickup <= 0) {
      throw new ConflictException("Pickup time has already passed");
    }

    const policy = await this.findPolicy();
    const refund = cancellationRefund({
      hoursBeforePickup,
      fullRefundMinimumHours: policy.fullRefundMinimumHours,
      partialRefundMinimumHours: policy.partialRefundMinimumHours,
      partialRefundPercentage: Number(policy.partialRefundPercentage),
      taxableSubtotal: Number(booking.taxableSubtotal),
      taxAmount: Number(booking.taxAmount),
      securityDeposit: Number(booking.securityDeposit),
      paidAmount: Number(payment.amount),
    });

    const [request] = await this.prisma.$transaction([
      this.prisma.cancellationRequest.create({
        data: {
          bookingId,
          requestedById: userId,
          reason: input.reason.trim(),
          hoursBeforePickup,
          rentalRefundPercentage: refund.rentalRefundPercentage,
          calculatedRefundAmount: refund.amount,
        },
      }),
      this.prisma.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.CANCELLATION_REQUESTED },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: "BOOKING_CANCELLATION_REQUESTED",
          entityType: "Booking",
          entityId: bookingId,
          metadata: {
            hoursBeforePickup,
            rentalRefundPercentage: refund.rentalRefundPercentage,
            calculatedRefundAmount: refund.amount,
          },
        },
      }),
    ]);

    return request;
  }

  findOwn(userId: string, bookingId: string) {
    return this.prisma.cancellationRequest.findMany({
      where: { bookingId, booking: { userId } },
      include: { refund: true },
      orderBy: { createdAt: "desc" },
    });
  }

  findAll() {
    return this.prisma.cancellationRequest.findMany({
      include: {
        booking: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                customerProfile: true,
              },
            },
          },
        },
        requestedBy: { select: { id: true, email: true } },
        reviewedBy: { select: { id: true, email: true } },
        refund: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async review(
    actorId: string,
    id: string,
    input: ReviewCancellationDto,
  ) {
    const request = await this.prisma.cancellationRequest.findUnique({
      where: { id },
      include: {
        booking: {
          include: {
            payments: {
              where: { status: PaymentStatus.SUCCEEDED },
              orderBy: { paidAt: "desc" },
            },
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException("Cancellation request not found");
    }

    if (request.status !== CancellationRequestStatus.PENDING) {
      throw new ConflictException(
        "Cancellation request has already been reviewed",
      );
    }

    if (!input.approved) {
      const [reviewed] = await this.prisma.$transaction([
        this.prisma.cancellationRequest.update({
          where: { id },
          data: {
            status: CancellationRequestStatus.REJECTED,
            reviewedById: actorId,
            reviewNotes: input.reviewNotes?.trim(),
            reviewedAt: new Date(),
          },
        }),
        this.prisma.booking.update({
          where: { id: request.bookingId },
          data: { status: BookingStatus.CONFIRMED },
        }),
        this.prisma.auditLog.create({
          data: {
            actorId,
            action: "BOOKING_CANCELLATION_REJECTED",
            entityType: "Booking",
            entityId: request.bookingId,
            metadata: { cancellationRequestId: id },
          },
        }),
      ]);
      return { cancellation: reviewed, refund: null };
    }

    const payment = request.booking.payments[0];
    if (!payment) {
      throw new ConflictException(
        "A successful payment was not found for this booking",
      );
    }
    const refundAmount =
      input.approvedRefundAmount ??
      Number(request.calculatedRefundAmount);

    if (refundAmount > Number(payment.amount)) {
      throw new BadRequestException(
        "Refund cannot exceed the successful payment",
      );
    }

    const now = new Date();
    const result = await this.prisma.$transaction(
      async (transaction) => {
        const cancellation = await transaction.cancellationRequest.update({
          where: { id },
          data: {
            status: CancellationRequestStatus.APPROVED,
            reviewedById: actorId,
            approvedRefundAmount: refundAmount,
            reviewNotes: input.reviewNotes?.trim(),
            reviewedAt: now,
          },
        });
        await transaction.booking.update({
          where: { id: request.bookingId },
          data: {
            status: BookingStatus.CANCELLED,
            cancelledAt: now,
            cancellationReason: request.reason,
          },
        });
        const refund =
          refundAmount > 0
            ? await transaction.refund.create({
                data: {
                  bookingId: request.bookingId,
                  paymentAttemptId: payment.id,
                  cancellationRequestId: id,
                  processedById: actorId,
                  reason: RefundReason.CUSTOMER_CANCELLATION,
                  amount: refundAmount,
                  currency: payment.currency,
                },
              })
            : null;
        await transaction.auditLog.create({
          data: {
            actorId,
            action: "BOOKING_CANCELLATION_APPROVED",
            entityType: "Booking",
            entityId: request.bookingId,
            metadata: {
              cancellationRequestId: id,
              refundAmount,
              currency: payment.currency,
            },
          },
        });
        return { cancellation, refund };
      },
    );

    if (result.refund) {
      return {
        cancellation: result.cancellation,
        refund: await this.payments.processRefund(result.refund.id),
      };
    }

    return result;
  }

  findRefunds() {
    return this.prisma.refund.findMany({
      include: {
        booking: true,
        paymentAttempt: true,
        cancellationRequest: true,
      },
      orderBy: { createdAt: "asc" },
    });
  }

  processRefund(id: string) {
    return this.payments.processRefund(id);
  }

  completeManualRefund(
    actorId: string,
    id: string,
    input: CompleteManualRefundDto,
  ) {
    return this.payments.completeManualRefund(
      actorId,
      id,
      input.providerReference.trim(),
    );
  }
}
