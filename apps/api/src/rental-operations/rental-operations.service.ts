import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AgreementStatus,
  BookingStatus,
  DepositDeductionStatus,
  DepositStatus,
  FuelType,
  InspectionType,
  PaymentStatus,
  RefundReason,
  VehicleAssignmentStatus,
  VehicleStatus,
} from "../generated/prisma/enums";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { AssignVehicleDto } from "./dto/assign-vehicle.dto";
import { CreateInspectionDto } from "./dto/create-inspection.dto";
import { ProposeDepositDeductionDto } from "./dto/propose-deposit-deduction.dto";
import { ReviewDepositDeductionDto } from "./dto/review-deposit-deduction.dto";
import { SignAgreementDto } from "./dto/sign-agreement.dto";
import { UpsertAgreementDto } from "./dto/upsert-agreement.dto";

const RESERVING_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.PREPARING,
  BookingStatus.READY_FOR_PICKUP,
  BookingStatus.OUT_FOR_DELIVERY,
  BookingStatus.ACTIVE,
  BookingStatus.RETURN_INSPECTION,
  BookingStatus.CANCELLATION_REQUESTED,
  BookingStatus.NO_SHOW_REVIEW,
];

@Injectable()
export class RentalOperationsService {
  private readonly preparationBufferHours: number;
  private readonly lateGraceMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.preparationBufferHours = config.get<number>(
      "PREPARATION_BUFFER_HOURS",
      3,
    );
    this.lateGraceMinutes = config.get<number>(
      "LATE_RETURN_GRACE_MINUTES",
      60,
    );
  }

  async findAvailableVehicles(bookingId: string) {
    const booking = await this.findBooking(bookingId);
    const { start, end } = this.bufferedWindow(
      booking.pickupAt,
      booking.returnAt,
    );

    return this.prisma.vehicle.findMany({
      where: {
        categoryId: booking.categoryId,
        status: {
          in: [VehicleStatus.AVAILABLE, VehicleStatus.RESERVED],
        },
        assignments: {
          none: {
            status: VehicleAssignmentStatus.ACTIVE,
            bookingId: { not: bookingId },
            booking: {
              status: { in: RESERVING_STATUSES },
              pickupAt: { lt: end },
              returnAt: { gt: start },
            },
          },
        },
      },
      orderBy: [{ make: "asc" }, { model: "asc" }],
    });
  }

  async assignVehicle(
    actorId: string,
    bookingId: string,
    input: AssignVehicleDto,
  ) {
    const booking = await this.findBooking(bookingId);

    if (
      !([
        BookingStatus.CONFIRMED,
        BookingStatus.PREPARING,
        BookingStatus.READY_FOR_PICKUP,
      ] as BookingStatus[]).includes(booking.status)
    ) {
      throw new ConflictException(
        "Vehicle cannot be assigned in the current booking status",
      );
    }

    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: input.vehicleId },
    });

    if (!vehicle || vehicle.categoryId !== booking.categoryId) {
      throw new BadRequestException(
        "Vehicle does not belong to the booked category",
      );
    }

    if (
      !([
        VehicleStatus.AVAILABLE,
        VehicleStatus.RESERVED,
      ] as VehicleStatus[]).includes(
        vehicle.status,
      )
    ) {
      throw new ConflictException(
        "Vehicle is not operationally available",
      );
    }

    const { start, end } = this.bufferedWindow(
      booking.pickupAt,
      booking.returnAt,
    );
    const conflict = await this.prisma.vehicleAssignment.findFirst({
      where: {
        vehicleId: vehicle.id,
        bookingId: { not: bookingId },
        status: VehicleAssignmentStatus.ACTIVE,
        booking: {
          status: { in: RESERVING_STATUSES },
          pickupAt: { lt: end },
          returnAt: { gt: start },
        },
      },
    });

    if (conflict) {
      throw new ConflictException(
        "Vehicle is assigned to an overlapping booking",
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const previous = await transaction.vehicleAssignment.findFirst({
        where: {
          bookingId,
          status: VehicleAssignmentStatus.ACTIVE,
        },
      });

      if (previous) {
        await transaction.vehicleAssignment.update({
          where: { id: previous.id },
          data: {
            status: VehicleAssignmentStatus.RELEASED,
            releasedAt: new Date(),
          },
        });
        if (previous.vehicleId !== vehicle.id) {
          await transaction.vehicle.update({
            where: { id: previous.vehicleId },
            data: { status: VehicleStatus.AVAILABLE },
          });
        }
      }

      const assignment = await transaction.vehicleAssignment.create({
        data: {
          bookingId,
          vehicleId: vehicle.id,
          assignedById: actorId,
          reason: input.reason?.trim(),
        },
      });
      await transaction.vehicle.update({
        where: { id: vehicle.id },
        data: { status: VehicleStatus.ASSIGNED },
      });
      await transaction.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.PREPARING },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "VEHICLE_ASSIGNED",
          entityType: "Booking",
          entityId: bookingId,
          metadata: {
            vehicleId: vehicle.id,
            previousVehicleId: previous?.vehicleId,
          },
        },
      });
      return assignment;
    });
  }

  async upsertAgreement(
    bookingId: string,
    input: UpsertAgreementDto,
  ) {
    const booking = await this.findBooking(bookingId);

    if (
      !([
        BookingStatus.CONFIRMED,
        BookingStatus.PREPARING,
        BookingStatus.READY_FOR_PICKUP,
      ] as BookingStatus[]).includes(booking.status)
    ) {
      throw new ConflictException(
        "Agreement cannot be prepared in the current status",
      );
    }

    const existing = await this.prisma.rentalAgreement.findUnique({
      where: { bookingId },
    });

    if (existing?.status === AgreementStatus.SIGNED) {
      throw new ConflictException("A signed agreement cannot be replaced");
    }

    return this.prisma.rentalAgreement.upsert({
      where: { bookingId },
      create: {
        bookingId,
        termsVersion: input.termsVersion.trim(),
        termsSnapshot: input.termsSnapshot,
      },
      update: {
        termsVersion: input.termsVersion.trim(),
        termsSnapshot: input.termsSnapshot,
      },
    });
  }

  async findCustomerAgreement(userId: string, bookingId: string) {
    const agreement = await this.prisma.rentalAgreement.findFirst({
      where: { bookingId, booking: { userId } },
    });

    if (!agreement) {
      throw new NotFoundException("Rental agreement not found");
    }
    return agreement;
  }

  async signAgreement(
    userId: string,
    bookingId: string,
    input: SignAgreementDto,
    ipAddress: string,
  ) {
    const agreement = await this.prisma.rentalAgreement.findFirst({
      where: { bookingId, booking: { userId } },
    });

    if (!agreement) {
      throw new NotFoundException("Rental agreement not found");
    }

    if (agreement.status === AgreementStatus.SIGNED) {
      throw new ConflictException("Rental agreement is already signed");
    }

    const [signed] = await this.prisma.$transaction([
      this.prisma.rentalAgreement.update({
        where: { id: agreement.id },
        data: {
          status: AgreementStatus.SIGNED,
          customerSignatureName: input.signatureName.trim(),
          signatureData: input.signatureData,
          signedAt: new Date(),
          signedIpAddress: ipAddress,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: userId,
          action: "RENTAL_AGREEMENT_SIGNED",
          entityType: "Booking",
          entityId: bookingId,
          ipAddress,
          metadata: { termsVersion: agreement.termsVersion },
        },
      }),
    ]);
    return signed;
  }

  async createInspection(
    actorId: string,
    bookingId: string,
    inspectionType: InspectionType,
    input: CreateInspectionDto,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        vehicleAssignments: {
          where: { status: VehicleAssignmentStatus.ACTIVE },
        },
        inspections: true,
      },
    });

    if (!booking) {
      throw new NotFoundException("Booking not found");
    }

    const assignment = booking.vehicleAssignments[0];
    if (!assignment) {
      throw new ConflictException("Assign a vehicle before inspection");
    }
    const vehicle = await this.prisma.vehicle.findUniqueOrThrow({
      where: { id: assignment.vehicleId },
    });

    if (
      inspectionType === InspectionType.CHECKOUT &&
      !([
        BookingStatus.PREPARING,
        BookingStatus.READY_FOR_PICKUP,
      ] as BookingStatus[]).includes(booking.status)
    ) {
      throw new ConflictException("Checkout inspection is not available");
    }

    if (
      inspectionType === InspectionType.RETURN &&
      booking.status !== BookingStatus.ACTIVE
    ) {
      throw new ConflictException("Return inspection requires an active rental");
    }

    this.validateEnergyReadings(vehicle.fuelType, inspectionType, input);

    if (inspectionType === InspectionType.RETURN) {
      const checkout = booking.inspections.find(
        (inspection) =>
          inspection.inspectionType === InspectionType.CHECKOUT,
      );
      if (checkout && input.odometerKm < Number(checkout.odometerKm)) {
        throw new BadRequestException(
          "Return odometer cannot be below checkout odometer",
        );
      }
    }

    return this.prisma.$transaction(async (transaction) => {
      const inspection = await transaction.vehicleInspection.create({
        data: {
          bookingId,
          vehicleId: vehicle.id,
          completedById: actorId,
          inspectionType,
          odometerKm: input.odometerKm,
          fuelPercentage: input.fuelPercentage,
          batteryPercentage: input.batteryPercentage,
          conditionNotes: input.conditionNotes?.trim(),
          energyExceptionReason: input.energyExceptionReason?.trim(),
          evidence: input.evidence,
        },
      });
      await transaction.vehicle.update({
        where: { id: vehicle.id },
        data: {
          odometerKm: input.odometerKm,
          ...(inspectionType === InspectionType.RETURN
            ? { status: VehicleStatus.RETURN_INSPECTION }
            : {}),
        },
      });
      if (inspectionType === InspectionType.RETURN) {
        await transaction.booking.update({
          where: { id: bookingId },
          data: { status: BookingStatus.RETURN_INSPECTION },
        });
      }
      return inspection;
    });
  }

  async completeCheckout(actorId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        agreement: true,
        inspections: true,
        vehicleAssignments: {
          where: { status: VehicleAssignmentStatus.ACTIVE },
        },
      },
    });

    if (!booking) throw new NotFoundException("Booking not found");
    const assignment = booking.vehicleAssignments[0];

    if (
      !assignment ||
      booking.agreement?.status !== AgreementStatus.SIGNED ||
      !booking.inspections.some(
        (inspection) =>
          inspection.inspectionType === InspectionType.CHECKOUT,
      )
    ) {
      throw new ConflictException(
        "Vehicle assignment, signed agreement, and checkout inspection are required",
      );
    }

    const [, updated] = await this.prisma.$transaction([
      this.prisma.vehicle.update({
        where: { id: assignment.vehicleId },
        data: { status: VehicleStatus.RENTED },
      }),
      this.prisma.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.ACTIVE },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "RENTAL_CHECKOUT_COMPLETED",
          entityType: "Booking",
          entityId: bookingId,
          metadata: { vehicleId: assignment.vehicleId },
        },
      }),
    ]);
    return updated;
  }

  async completeReturn(actorId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        inspections: true,
        vehicleAssignments: {
          where: { status: VehicleAssignmentStatus.ACTIVE },
        },
      },
    });

    if (!booking) throw new NotFoundException("Booking not found");
    const assignment = booking.vehicleAssignments[0];
    const returnInspection = booking.inspections.find(
      (inspection) =>
        inspection.inspectionType === InspectionType.RETURN,
    );

    if (
      booking.status !== BookingStatus.RETURN_INSPECTION ||
      !assignment ||
      !returnInspection
    ) {
      throw new ConflictException(
        "A return inspection and active vehicle assignment are required",
      );
    }

    const lateMs =
      returnInspection.completedAt.getTime() - booking.returnAt.getTime();
    const graceMs = this.lateGraceMinutes * 60_000;
    const chargedDays =
      lateMs > graceMs
        ? Math.ceil((lateMs - graceMs) / 86_400_000)
        : 0;
    const dailyRate = extractCategoryDailyRate(booking.pricingSnapshot);
    const lateAmount = roundMoney(chargedDays * dailyRate);

    return this.prisma.$transaction(async (transaction) => {
      if (chargedDays > 0) {
        await transaction.lateCharge.create({
          data: {
            bookingId,
            lateHours: lateMs / 3_600_000,
            chargedDays,
            amount: lateAmount,
            currency: booking.currency,
          },
        });
      }
      await transaction.vehicleAssignment.update({
        where: { id: assignment.id },
        data: {
          status: VehicleAssignmentStatus.RELEASED,
          releasedAt: new Date(),
        },
      });
      await transaction.vehicle.update({
        where: { id: assignment.vehicleId },
        data: { status: VehicleStatus.AVAILABLE },
      });
      const completed = await transaction.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.COMPLETED },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "RENTAL_RETURN_COMPLETED",
          entityType: "Booking",
          entityId: bookingId,
          metadata: { chargedDays, lateAmount },
        },
      });
      return completed;
    });
  }

  async proposeDepositDeduction(
    actorId: string,
    bookingId: string,
    input: ProposeDepositDeductionDto,
  ) {
    const account = await this.prisma.depositAccount.findUnique({
      where: { bookingId },
      include: {
        deductions: {
          where: { status: DepositDeductionStatus.PENDING },
        },
        booking: true,
      },
    });

    if (!account) {
      throw new NotFoundException("Security deposit account not found");
    }

    if (account.booking.status !== BookingStatus.COMPLETED) {
      throw new ConflictException(
        "Deposit can be settled after rental completion",
      );
    }

    if (
      account.status !== DepositStatus.HELD ||
      account.deductions.length > 0
    ) {
      throw new ConflictException(
        "Security deposit already has a pending or completed decision",
      );
    }

    if (input.amount > Number(account.amount)) {
      throw new BadRequestException(
        "Deduction cannot exceed the held security deposit",
      );
    }

    const [deduction] = await this.prisma.$transaction([
      this.prisma.depositDeduction.create({
        data: {
          depositAccountId: account.id,
          proposedById: actorId,
          amount: input.amount,
          reason: input.reason.trim(),
          evidence: input.evidence ?? [],
        },
      }),
      this.prisma.depositAccount.update({
        where: { id: account.id },
        data: { status: DepositStatus.DEDUCTION_PROPOSED },
      }),
    ]);
    return deduction;
  }

  async reviewDepositDeduction(
    actorId: string,
    id: string,
    input: ReviewDepositDeductionDto,
  ) {
    const deduction = await this.prisma.depositDeduction.findUnique({
      where: { id },
      include: {
        depositAccount: {
          include: {
            booking: {
              include: {
                payments: {
                  where: {
                    status: {
                      in: [
                        PaymentStatus.SUCCEEDED,
                        PaymentStatus.PARTIALLY_REFUNDED,
                      ],
                    },
                  },
                  orderBy: { paidAt: "asc" },
                },
              },
            },
          },
        },
      },
    });

    if (!deduction) {
      throw new NotFoundException("Deposit deduction not found");
    }

    if (deduction.status !== DepositDeductionStatus.PENDING) {
      throw new ConflictException("Deposit deduction was already reviewed");
    }

    if (!input.approved) {
      const [reviewed] = await this.prisma.$transaction([
        this.prisma.depositDeduction.update({
          where: { id },
          data: {
            status: DepositDeductionStatus.REJECTED,
            reviewedById: actorId,
            reviewNotes: input.reviewNotes?.trim(),
            reviewedAt: new Date(),
          },
        }),
        this.prisma.depositAccount.update({
          where: { id: deduction.depositAccountId },
          data: { status: DepositStatus.HELD },
        }),
      ]);
      return { deduction: reviewed, refund: null };
    }

    const account = deduction.depositAccount;
    const payment = account.booking.payments[0];
    if (!payment) {
      throw new ConflictException(
        "Original successful payment was not found",
      );
    }
    const refundAmount =
      Number(account.amount) - Number(deduction.amount);
    const result = await this.prisma.$transaction(
      async (transaction) => {
        const reviewed = await transaction.depositDeduction.update({
          where: { id },
          data: {
            status: DepositDeductionStatus.APPROVED,
            reviewedById: actorId,
            reviewNotes: input.reviewNotes?.trim(),
            reviewedAt: new Date(),
          },
        });
        const refund =
          refundAmount > 0
            ? await transaction.refund.create({
                data: {
                  bookingId: account.bookingId,
                  paymentAttemptId: payment.id,
                  processedById: actorId,
                  reason: RefundReason.SECURITY_DEPOSIT_RETURN,
                  amount: refundAmount,
                  currency: account.currency,
                },
              })
            : null;
        await transaction.depositAccount.update({
          where: { id: account.id },
          data: {
            status:
              refundAmount > 0
                ? DepositStatus.REFUND_PENDING
                : DepositStatus.REFUNDED,
            refundedAmount: refundAmount > 0 ? 0 : 0,
          },
        });
        return { deduction: reviewed, refund };
      },
    );

    if (!result.refund) return result;
    const refund = await this.payments.processRefund(result.refund.id);
    if (refund.status === "SUCCEEDED") {
      await this.prisma.depositAccount.update({
        where: { id: account.id },
        data: {
          status:
            refundAmount === Number(account.amount)
              ? DepositStatus.REFUNDED
              : DepositStatus.PARTIALLY_REFUNDED,
          refundedAmount: refundAmount,
        },
      });
    }
    return { deduction: result.deduction, refund };
  }

  private async findBooking(id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    if (!booking) throw new NotFoundException("Booking not found");
    return booking;
  }

  private bufferedWindow(pickupAt: Date, returnAt: Date) {
    const buffer = this.preparationBufferHours * 3_600_000;
    return {
      start: new Date(pickupAt.getTime() - buffer),
      end: new Date(returnAt.getTime() + buffer),
    };
  }

  private validateEnergyReadings(
    fuelType: FuelType,
    inspectionType: InspectionType,
    input: CreateInspectionDto,
  ) {
    if (fuelType === FuelType.ELECTRIC) {
      if (input.batteryPercentage === undefined) {
        throw new BadRequestException(
          "Battery percentage is required for an electric vehicle",
        );
      }
      if (
        inspectionType === InspectionType.CHECKOUT &&
        input.batteryPercentage < 80 &&
        !input.energyExceptionReason?.trim()
      ) {
        throw new BadRequestException(
          "An explanation is required when EV checkout charge is below 80%",
        );
      }
    } else if (input.fuelPercentage === undefined) {
      throw new BadRequestException(
        "Fuel percentage is required for this vehicle",
      );
    }
  }
}

function extractCategoryDailyRate(snapshot: unknown): number {
  if (
    typeof snapshot === "object" &&
    snapshot !== null &&
    "categoryRate" in snapshot
  ) {
    const categoryRate = snapshot.categoryRate;
    if (
      typeof categoryRate === "object" &&
      categoryRate !== null &&
      "dailyRate" in categoryRate
    ) {
      const rate = Number(categoryRate.dailyRate);
      if (Number.isFinite(rate) && rate >= 0) return rate;
    }
  }
  throw new ConflictException(
    "Booking price snapshot does not contain a daily rate",
  );
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
