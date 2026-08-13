import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  BookingStatus,
  DriverAssignmentStatus,
  DriverAvailability,
  NoShowRequestStatus,
  PaymentStatus,
  RefundReason,
  UserRole,
  UserStatus,
  VehicleAssignmentStatus,
  VehicleStatus,
} from "../generated/prisma/enums";
import { PaymentsService } from "../payments/payments.service";
import { PrismaService } from "../prisma/prisma.service";
import { AssignDriverDto } from "./dto/assign-driver.dto";
import { ContactAttemptDto } from "./dto/contact-attempt.dto";
import { CreateNoShowRequestDto } from "./dto/create-no-show-request.dto";
import { DriverLocationDto } from "./dto/driver-location.dto";
import { ReviewNoShowDto } from "./dto/review-no-show.dto";

const ACTIVE_DRIVER_STATUSES: DriverAssignmentStatus[] = [
  DriverAssignmentStatus.ASSIGNED,
  DriverAssignmentStatus.EN_ROUTE,
  DriverAssignmentStatus.ARRIVED,
  DriverAssignmentStatus.WAITING,
  DriverAssignmentStatus.TRIP_ACTIVE,
  DriverAssignmentStatus.CANCELLATION_REQUESTED,
];
const LOCATION_STATUSES: DriverAssignmentStatus[] = [
  DriverAssignmentStatus.EN_ROUTE,
  DriverAssignmentStatus.ARRIVED,
  DriverAssignmentStatus.WAITING,
  DriverAssignmentStatus.TRIP_ACTIVE,
];
const TRANSITIONS: Record<DriverAssignmentStatus, DriverAssignmentStatus[]> = {
  ASSIGNED: [DriverAssignmentStatus.EN_ROUTE],
  EN_ROUTE: [DriverAssignmentStatus.ARRIVED],
  ARRIVED: [DriverAssignmentStatus.WAITING, DriverAssignmentStatus.TRIP_ACTIVE],
  WAITING: [DriverAssignmentStatus.TRIP_ACTIVE, DriverAssignmentStatus.CANCELLATION_REQUESTED],
  TRIP_ACTIVE: [DriverAssignmentStatus.COMPLETED],
  COMPLETED: [],
  CANCELLATION_REQUESTED: [],
  CANCELLED: [],
};

@Injectable()
export class DriversService {
  private readonly noShowWaitHours: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.noShowWaitHours = config.get<number>("NO_SHOW_WAIT_HOURS", 3);
  }

  findOwnAssignments(driverId: string) {
    return this.prisma.driverAssignment.findMany({
      where: { driverId },
      include: {
        booking: {
          include: {
            user: { select: { email: true, customerProfile: true } },
            category: true,
            deliveryZone: true,
            vehicleAssignments: {
              where: { status: VehicleAssignmentStatus.ACTIVE },
              include: { vehicle: true },
            },
          },
        },
      },
      orderBy: { assignedAt: "desc" },
    });
  }

  async findAvailableDrivers(bookingId: string) {
    const booking = await this.findBooking(bookingId);
    return this.prisma.user.findMany({
      where: {
        role: UserRole.DRIVER,
        status: UserStatus.ACTIVE,
        OR: [
          { driverProfile: null },
          { driverProfile: { availability: DriverAvailability.AVAILABLE } },
        ],
        driverAssignments: {
          none: {
            status: { in: ACTIVE_DRIVER_STATUSES },
            booking: {
              pickupAt: { lt: booking.returnAt },
              returnAt: { gt: booking.pickupAt },
            },
          },
        },
      },
      select: { id: true, email: true, driverProfile: true },
      orderBy: { email: "asc" },
    });
  }

  async assignDriver(actorId: string, bookingId: string, input: AssignDriverDto) {
    const booking = await this.findBooking(bookingId);
    if (![BookingStatus.CONFIRMED, BookingStatus.PREPARING, BookingStatus.READY_FOR_PICKUP].includes(booking.status as never)) {
      throw new ConflictException("Driver cannot be assigned in the current booking status");
    }
    const driver = await this.prisma.user.findFirst({
      where: { id: input.driverId, role: UserRole.DRIVER, status: UserStatus.ACTIVE },
      include: { driverProfile: true },
    });
    if (!driver || driver.driverProfile?.availability === DriverAvailability.OFF_DUTY) {
      throw new BadRequestException("Driver is not available");
    }
    const conflict = await this.prisma.driverAssignment.findFirst({
      where: {
        driverId: driver.id,
        status: { in: ACTIVE_DRIVER_STATUSES },
        booking: {
          pickupAt: { lt: booking.returnAt },
          returnAt: { gt: booking.pickupAt },
        },
      },
    });
    if (conflict) throw new ConflictException("Driver has an overlapping assignment");

    return this.prisma.$transaction(async (transaction) => {
      const assignment = await transaction.driverAssignment.create({
        data: {
          bookingId,
          driverId: driver.id,
          assignedById: actorId,
          assignmentType: input.assignmentType,
          notes: input.notes?.trim(),
        },
      });
      await transaction.driverProfile.upsert({
        where: { userId: driver.id },
        create: { userId: driver.id, availability: DriverAvailability.ON_ASSIGNMENT },
        update: { availability: DriverAvailability.ON_ASSIGNMENT },
      });
      await transaction.notificationOutbox.create({
        data: {
          userId: driver.id,
          bookingId,
          recipient: driver.email,
          template: "DRIVER_ASSIGNMENT",
          subject: `New assignment for booking ${booking.reference}`,
          textBody: `You have been assigned to booking ${booking.reference}. Open the driver dashboard for pickup and trip details.`,
        },
      });
      return assignment;
    });
  }

  async updateStatus(driverId: string, id: string, next: DriverAssignmentStatus) {
    const assignment = await this.findOwnedAssignment(driverId, id);
    if (!TRANSITIONS[assignment.status].includes(next)) {
      throw new ConflictException(`Cannot move assignment from ${assignment.status} to ${next}`);
    }
    const now = new Date();
    const timestamps = {
      ...(next === DriverAssignmentStatus.EN_ROUTE ? { enRouteAt: now } : {}),
      ...(next === DriverAssignmentStatus.ARRIVED ? { arrivedAt: now } : {}),
      ...(next === DriverAssignmentStatus.WAITING ? { waitStartedAt: now } : {}),
      ...(next === DriverAssignmentStatus.TRIP_ACTIVE ? { tripStartedAt: now } : {}),
      ...(next === DriverAssignmentStatus.COMPLETED ? { completedAt: now } : {}),
    };
    const updated = await this.prisma.driverAssignment.update({
      where: { id },
      data: { status: next, ...timestamps },
    });
    if (next === DriverAssignmentStatus.COMPLETED) {
      await this.prisma.driverProfile.update({
        where: { userId: driverId },
        data: { availability: DriverAvailability.AVAILABLE },
      });
    }
    if (next === DriverAssignmentStatus.ARRIVED) {
      const booking = await this.prisma.booking.findUniqueOrThrow({
        where: { id: assignment.bookingId },
        include: { user: true },
      });
      await this.prisma.notificationOutbox.create({
        data: {
          userId: booking.userId,
          bookingId: booking.id,
          recipient: booking.user.email,
          template: "DRIVER_ARRIVED",
          subject: `Your driver has arrived — ${booking.reference}`,
          textBody: `Your driver has arrived for booking ${booking.reference}.`,
        },
      });
    }
    return updated;
  }

  async recordLocation(driverId: string, id: string, input: DriverLocationDto) {
    const assignment = await this.findOwnedAssignment(driverId, id);
    if (!LOCATION_STATUSES.includes(assignment.status)) {
      throw new ConflictException("Live location is disabled outside an active assignment");
    }
    const recordedAt = new Date(input.recordedAt);
    if (recordedAt.getTime() > Date.now() + 60_000) {
      throw new BadRequestException("Location time cannot be in the future");
    }
    const [location] = await this.prisma.$transaction([
      this.prisma.driverLocation.create({
        data: {
          driverAssignmentId: id,
          latitude: input.latitude,
          longitude: input.longitude,
          accuracyMetres: input.accuracyMetres,
          recordedAt,
        },
      }),
      this.prisma.driverProfile.update({
        where: { userId: driverId },
        data: { lastSeenAt: new Date() },
      }),
    ]);
    return location;
  }

  async recordContact(driverId: string, id: string, input: ContactAttemptDto) {
    await this.findOwnedAssignment(driverId, id);
    return this.prisma.driverContactAttempt.create({
      data: {
        driverAssignmentId: id,
        driverId,
        channel: input.channel,
        outcome: input.outcome.trim(),
        notes: input.notes?.trim(),
      },
    });
  }

  async requestNoShow(driverId: string, id: string, input: CreateNoShowRequestDto) {
    const assignment = await this.findOwnedAssignment(driverId, id);
    if (assignment.status !== DriverAssignmentStatus.WAITING || !assignment.waitStartedAt) {
      throw new ConflictException("The assignment is not in the waiting state");
    }
    const waitedHours = (Date.now() - assignment.waitStartedAt.getTime()) / 3_600_000;
    if (waitedHours < this.noShowWaitHours) {
      throw new ConflictException(`Driver must wait ${this.noShowWaitHours} hours before requesting no-show cancellation`);
    }
    return this.prisma.$transaction(async (transaction) => {
      const request = await transaction.noShowRequest.create({
        data: {
          bookingId: assignment.bookingId,
          driverAssignmentId: id,
          submittedById: driverId,
          notes: input.notes.trim(),
          evidence: input.evidence ?? [],
          waitStartedAt: assignment.waitStartedAt!,
        },
      });
      await transaction.driverAssignment.update({
        where: { id },
        data: { status: DriverAssignmentStatus.CANCELLATION_REQUESTED },
      });
      await transaction.booking.update({
        where: { id: assignment.bookingId },
        data: { status: BookingStatus.NO_SHOW_REVIEW },
      });
      return request;
    });
  }

  findNoShowRequests() {
    return this.prisma.noShowRequest.findMany({
      include: {
        booking: { include: { user: true, depositAccount: true } },
        driverAssignment: { include: { driver: true, contactAttempts: true } },
      },
      orderBy: { submittedAt: "asc" },
    });
  }

  async reviewNoShow(actorId: string, id: string, input: ReviewNoShowDto) {
    const request = await this.prisma.noShowRequest.findUnique({
      where: { id },
      include: {
        booking: {
          include: {
            user: true,
            depositAccount: true,
            payments: {
              where: { status: { in: [PaymentStatus.SUCCEEDED, PaymentStatus.PARTIALLY_REFUNDED] } },
              orderBy: { paidAt: "asc" },
            },
            vehicleAssignments: { where: { status: VehicleAssignmentStatus.ACTIVE } },
          },
        },
        driverAssignment: true,
      },
    });
    if (!request) throw new NotFoundException("No-show request not found");
    if (request.status !== NoShowRequestStatus.PENDING) throw new ConflictException("No-show request was already reviewed");
    const now = new Date();

    if (!input.approved) {
      const [reviewed] = await this.prisma.$transaction([
        this.prisma.noShowRequest.update({
          where: { id },
          data: { status: NoShowRequestStatus.REJECTED, reviewedById: actorId, reviewedAt: now, reviewNotes: input.reviewNotes?.trim() },
        }),
        this.prisma.driverAssignment.update({
          where: { id: request.driverAssignmentId },
          data: { status: DriverAssignmentStatus.WAITING },
        }),
        this.prisma.booking.update({
          where: { id: request.bookingId },
          data: { status: BookingStatus.CONFIRMED },
        }),
      ]);
      return reviewed;
    }

    const payment = request.booking.payments[0];
    const deposit = request.booking.depositAccount;
    const result = await this.prisma.$transaction(async (transaction) => {
      const reviewed = await transaction.noShowRequest.update({
        where: { id },
        data: { status: NoShowRequestStatus.APPROVED, reviewedById: actorId, reviewedAt: now, reviewNotes: input.reviewNotes?.trim() },
      });
      await transaction.driverAssignment.update({
        where: { id: request.driverAssignmentId },
        data: { status: DriverAssignmentStatus.CANCELLED, cancelledAt: now },
      });
      await transaction.driverProfile.update({
        where: { userId: request.submittedById },
        data: { availability: DriverAvailability.AVAILABLE },
      });
      await transaction.booking.update({
        where: { id: request.bookingId },
        data: { status: BookingStatus.NO_SHOW, cancelledAt: now, cancellationReason: "Customer no-show" },
      });
      for (const assignment of request.booking.vehicleAssignments) {
        await transaction.vehicleAssignment.update({
          where: { id: assignment.id },
          data: { status: VehicleAssignmentStatus.RELEASED, releasedAt: now },
        });
        await transaction.vehicle.update({
          where: { id: assignment.vehicleId },
          data: { status: VehicleStatus.AVAILABLE },
        });
      }
      const refund = deposit && payment && Number(deposit.amount) > 0
        ? await transaction.refund.create({
            data: {
              bookingId: request.bookingId,
              paymentAttemptId: payment.id,
              processedById: actorId,
              reason: RefundReason.NO_SHOW,
              amount: deposit.amount,
              currency: deposit.currency,
            },
          })
        : null;
      await transaction.notificationOutbox.create({
        data: {
          userId: request.booking.userId,
          bookingId: request.bookingId,
          recipient: request.booking.user.email,
          template: "NO_SHOW_APPROVED",
          subject: `Booking ${request.booking.reference} marked as no-show`,
          textBody: `Booking ${request.booking.reference} was marked as a no-show. Any refundable security deposit will be processed separately.`,
        },
      });
      return { reviewed, refund };
    });
    return {
      request: result.reviewed,
      refund: result.refund ? await this.payments.processRefund(result.refund.id) : null,
    };
  }

  private async findOwnedAssignment(driverId: string, id: string) {
    const assignment = await this.prisma.driverAssignment.findFirst({ where: { id, driverId } });
    if (!assignment) throw new NotFoundException("Driver assignment not found");
    return assignment;
  }

  private async findBooking(id: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id } });
    if (!booking) throw new NotFoundException("Booking not found");
    return booking;
  }
}
