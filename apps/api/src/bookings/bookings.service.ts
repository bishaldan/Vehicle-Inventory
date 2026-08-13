import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes, randomUUID } from "node:crypto";
import { CustomersService } from "../customers/customers.service";
import {
  BookingStatus,
  Currency,
  InventoryHoldStatus,
  PaymentProvider,
  PaymentStatus,
  VehicleAssignmentStatus,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { PaymentsService } from "../payments/payments.service";
import { CreateBookingDto } from "./dto/create-booking.dto";

@Injectable()
export class BookingsService {
  private readonly stripeTtlMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.stripeTtlMinutes = config.get<number>(
      "STRIPE_CHECKOUT_TTL_MINUTES",
      30,
    );
  }

  findOwn(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: bookingInclude,
      orderBy: { createdAt: "desc" },
    });
  }

  async findOwnOne(userId: string, id: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id, userId },
      include: bookingInclude,
    });

    if (!booking) {
      throw new NotFoundException("Booking not found");
    }

    return booking;
  }

  findAll() {
    return this.prisma.booking.findMany({
      include: {
        ...bookingInclude,
        user: {
          select: {
            id: true,
            email: true,
            customerProfile: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findOne(id: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        ...bookingInclude,
        user: {
          select: {
            id: true,
            email: true,
            customerProfile: true,
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException("Booking not found");
    }

    return booking;
  }

  async createFromHold(userId: string, input: CreateBookingDto) {
    const hold = await this.prisma.inventoryHold.findFirst({
      where: { id: input.holdId, userId },
    });

    if (!hold) {
      throw new NotFoundException("Inventory hold not found");
    }

    if (
      hold.status !== InventoryHoldStatus.ACTIVE ||
      hold.expiresAt <= new Date()
    ) {
      throw new ConflictException("The inventory hold has expired");
    }

    if (
      (hold.currency === Currency.USD &&
        input.paymentProvider !== PaymentProvider.STRIPE) ||
      (hold.currency === Currency.NPR &&
        input.paymentProvider !== PaymentProvider.ESEWA)
    ) {
      throw new BadRequestException(
        hold.currency === Currency.USD
          ? "USD bookings must use Stripe"
          : "NPR bookings must use eSewa",
      );
    }

    await this.customers.assertRentalEligibility(
      userId,
      hold.serviceType,
    );

    const now = new Date();
    const providerTtlMinutes =
      input.paymentProvider === PaymentProvider.STRIPE
        ? this.stripeTtlMinutes
        : 5;
    const paymentExpiresAt = new Date(
      now.getTime() + (providerTtlMinutes + 5) * 60_000,
    );
    const bookingId = randomUUID();
    const paymentId = randomUUID();
    const reference = createBookingReference(now);

    const { booking, payment } = await this.prisma.$transaction(
      async (transaction) => {
        const converted = await transaction.inventoryHold.updateMany({
          where: {
            id: hold.id,
            userId,
            status: InventoryHoldStatus.ACTIVE,
            expiresAt: { gt: now },
          },
          data: { status: InventoryHoldStatus.CONVERTED },
        });

        if (converted.count !== 1) {
          throw new ConflictException("The inventory hold is no longer active");
        }

        const booking = await transaction.booking.create({
          data: {
            id: bookingId,
            reference,
            userId,
            holdId: hold.id,
            categoryId: hold.categoryId,
            deliveryZoneId: hold.deliveryZoneId,
            insurancePackageId: hold.insurancePackageId,
            serviceType: hold.serviceType,
            currency: hold.currency,
            pickupAt: hold.pickupAt,
            returnAt: hold.returnAt,
            driverOvernightStays: hold.driverOvernightStays,
            rentalAmount: hold.rentalAmount,
            driverAmount: hold.driverAmount,
            overnightAmount: hold.overnightAmount,
            deliveryAmount: hold.deliveryAmount,
            protectionAmount: hold.protectionAmount,
            taxableSubtotal: hold.taxableSubtotal,
            taxAmount: hold.taxAmount,
            securityDeposit: hold.securityDeposit,
            totalAmount: hold.totalAmount,
            pricingSnapshot: hold.pricingSnapshot ?? {},
            paymentExpiresAt,
          },
          include: {
            user: { select: { email: true } },
            category: true,
          },
        });
        const payment = await transaction.paymentAttempt.create({
          data: {
            id: paymentId,
            bookingId,
            provider: input.paymentProvider,
            amount: hold.totalAmount,
            currency: hold.currency,
          },
        });
        await transaction.auditLog.create({
          data: {
            actorId: userId,
            action: "BOOKING_PAYMENT_STARTED",
            entityType: "Booking",
            entityId: bookingId,
            metadata: {
              reference,
              holdId: hold.id,
              paymentProvider: input.paymentProvider,
              paymentAttemptId: paymentId,
            },
          },
        });

        return { booking, payment };
      },
      { isolationLevel: "Serializable" },
    );

    try {
      const checkoutBooking = await this.prisma.booking.findUniqueOrThrow({
        where: { id: booking.id },
        include: {
          user: { select: { email: true } },
          category: true,
        },
      });
      const checkout = await this.payments.createCheckout(
        checkoutBooking,
        payment,
      );
      return {
        booking: await this.findOwnOne(userId, booking.id),
        checkout,
      };
    } catch (error) {
      const failureReason =
        error instanceof Error ? error.message : "Payment setup failed";
      await this.prisma.$transaction([
        this.prisma.paymentAttempt.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.FAILED,
            failureReason,
          },
        }),
        this.prisma.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.PAYMENT_FAILED },
        }),
        this.prisma.inventoryHold.update({
          where: { id: hold.id },
          data: {
            status: InventoryHoldStatus.RELEASED,
            releasedAt: new Date(),
          },
        }),
      ]);

      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
      throw new ServiceUnavailableException(
        "The payment provider could not start checkout",
      );
    }
  }
}

const bookingInclude = {
  category: true,
  deliveryZone: true,
  insurancePackage: true,
  payments: {
    orderBy: { createdAt: "desc" as const },
  },
  agreement: true,
  vehicleAssignments: {
    where: { status: VehicleAssignmentStatus.ACTIVE },
    include: { vehicle: true },
  },
  driverAssignments: {
    orderBy: { assignedAt: "desc" as const },
    include: {
      driver: { select: { id: true, email: true } },
    },
  },
  inspections: {
    orderBy: { completedAt: "asc" as const },
  },
};

function createBookingReference(date: Date): string {
  const day = date.toISOString().slice(0, 10).replace(/-/g, "");
  return `UJR-${day}-${randomBytes(4).toString("hex").toUpperCase()}`;
}
