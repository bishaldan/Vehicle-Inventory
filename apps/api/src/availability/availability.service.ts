import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  BookingStatus,
  Currency,
  CustomerType,
  InsurancePackageType,
  InventoryHoldStatus,
  RentalServiceType,
  VehicleStatus,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CreateInventoryHoldDto } from "./dto/create-inventory-hold.dto";
import { SearchAvailabilityDto } from "./dto/search-availability.dto";
import {
  calculateTieredRental,
  rentalDays,
  roundMoney,
} from "./rental-price";

const BLOCKED_VEHICLE_STATUSES: VehicleStatus[] = [
  VehicleStatus.UNAVAILABLE,
  VehicleStatus.UNDER_MAINTENANCE,
  VehicleStatus.INACTIVE,
];
const RESERVING_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.PREPARING,
  BookingStatus.READY_FOR_PICKUP,
  BookingStatus.OUT_FOR_DELIVERY,
  BookingStatus.ACTIVE,
  BookingStatus.RETURN_INSPECTION,
  BookingStatus.CANCELLATION_REQUESTED,
  BookingStatus.NO_SHOW_REVIEW,
];

type DecimalValue = { toString(): string };
type TieredRate = {
  dailyRate: DecimalValue;
  weeklyRate: DecimalValue;
  monthlyRate: DecimalValue;
};

type PriceBreakdown = {
  rentalAmount: number;
  driverAmount: number;
  overnightAmount: number;
  deliveryAmount: number;
  protectionAmount: number;
  taxableSubtotal: number;
  taxAmount: number;
  securityDeposit: number;
  totalAmount: number;
  pricingSnapshot: {
    billingUnits: {
      months: number;
      weeks: number;
      days: number;
      totalDays: number;
    };
    categoryRate: Record<string, number>;
    chauffeurRate: Record<string, number> | null;
    taxPercentage: number;
    deliveryZone: { id: string; name: string } | null;
    insurancePackage: {
      id: string;
      code: string;
      name: string;
      packageType: InsurancePackageType;
    } | null;
  };
};

@Injectable()
export class AvailabilityService {
  private readonly holdTtlMinutes: number;
  private readonly minimumLeadHours: number;
  private readonly preparationBufferHours: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.holdTtlMinutes = config.get<number>(
      "INVENTORY_HOLD_TTL_MINUTES",
      15,
    );
    this.minimumLeadHours = config.get<number>(
      "MINIMUM_BOOKING_LEAD_HOURS",
      3,
    );
    this.preparationBufferHours = config.get<number>(
      "PREPARATION_BUFFER_HOURS",
      3,
    );
  }

  async search(input: SearchAvailabilityDto) {
    const window = this.validateWindow(input);
    const categories = await this.prisma.vehicleCategory.findMany({
      where: {
        isActive: true,
        rates: {
          some: {
            serviceType: input.serviceType,
            currency: input.currency,
          },
        },
      },
      include: {
        rates: {
          where: {
            serviceType: input.serviceType,
            currency: input.currency,
          },
        },
        deposits: {
          where: { currency: input.currency },
        },
        vehicles: {
          where: {
            status: { notIn: BLOCKED_VEHICLE_STATUSES },
          },
          select: { id: true },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
    const now = new Date();
    const categoryIds = categories.map((category) => category.id);
    const [overlappingHolds, overlappingBookings] = categoryIds.length
      ? await Promise.all([
        this.prisma.inventoryHold.findMany({
          where: {
            categoryId: { in: categoryIds },
            status: InventoryHoldStatus.ACTIVE,
            expiresAt: { gt: now },
            pickupAt: { lt: window.bufferedReturnAt },
            returnAt: { gt: window.bufferedPickupAt },
          },
          select: { categoryId: true },
        }),
        this.prisma.booking.findMany({
          where: {
            categoryId: { in: categoryIds },
            pickupAt: { lt: window.bufferedReturnAt },
            returnAt: { gt: window.bufferedPickupAt },
            OR: [
              { status: { in: RESERVING_BOOKING_STATUSES } },
              {
                status: BookingStatus.PENDING_PAYMENT,
                paymentExpiresAt: { gt: now },
              },
            ],
          },
          select: { categoryId: true },
        }),
      ])
      : [[], []];
    const heldByCategory = new Map<string, number>();

    for (const hold of overlappingHolds) {
      heldByCategory.set(
        hold.categoryId,
        (heldByCategory.get(hold.categoryId) ?? 0) + 1,
      );
    }
    const bookedByCategory = new Map<string, number>();

    for (const booking of overlappingBookings) {
      bookedByCategory.set(
        booking.categoryId,
        (bookedByCategory.get(booking.categoryId) ?? 0) + 1,
      );
    }

    const extras = await this.loadExtras(input);

    return {
      pickupAt: window.pickupAt,
      returnAt: window.returnAt,
      preparationBufferHours: this.preparationBufferHours,
      results: categories
        .map((category) => {
          const fleetUnits = category.vehicles.length;
          const heldUnits = heldByCategory.get(category.id) ?? 0;
          const bookedUnits = bookedByCategory.get(category.id) ?? 0;
          const availableUnits = Math.max(
            0,
            fleetUnits - heldUnits - bookedUnits,
          );

          return {
            category: {
              id: category.id,
              name: category.name,
              slug: category.slug,
              description: category.description,
              passengerCapacity: category.passengerCapacity,
              luggageCapacity: category.luggageCapacity,
            },
            fleetUnits,
            heldUnits,
            bookedUnits,
            availableUnits,
            quote: this.buildPrice(
              category.rates[0],
              category.deposits[0]?.amount,
              input,
              window,
              extras,
            ),
          };
        })
        .filter((result) => result.availableUnits > 0),
    };
  }

  async createHold(userId: string, input: CreateInventoryHoldDto) {
    const window = this.validateWindow(input);
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new BadRequestException(
        "Complete the customer profile before holding inventory",
      );
    }

    const expectedCurrency =
      profile.customerType === CustomerType.NEPALI
        ? Currency.NPR
        : Currency.USD;

    if (input.currency !== expectedCurrency) {
      throw new BadRequestException(
        `${profile.customerType.toLowerCase()} customers must use ${expectedCurrency}`,
      );
    }

    const category = await this.prisma.vehicleCategory.findFirst({
      where: { id: input.categoryId, isActive: true },
      include: {
        rates: {
          where: {
            serviceType: input.serviceType,
            currency: input.currency,
          },
        },
        deposits: {
          where: { currency: input.currency },
        },
      },
    });

    if (!category || !category.rates[0]) {
      throw new NotFoundException(
        "Vehicle category or matching pricing was not found",
      );
    }

    if (
      input.serviceType === RentalServiceType.SELF_DRIVE &&
      !category.deposits[0]
    ) {
      throw new ConflictException(
        "A security deposit is not configured for this category and currency",
      );
    }

    const extras = await this.loadExtras(input);
    const quote = this.buildPrice(
      category.rates[0],
      category.deposits[0]?.amount,
      input,
      window,
      extras,
    );
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.holdTtlMinutes * 60_000);
    await this.prisma.inventoryHold.updateMany({
      where: {
        status: InventoryHoldStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: InventoryHoldStatus.EXPIRED },
    });

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (transaction) => {
            const fleetUnits = await transaction.vehicle.count({
              where: {
                categoryId: category.id,
                status: { notIn: BLOCKED_VEHICLE_STATUSES },
              },
            });
            const heldUnits = await transaction.inventoryHold.count({
              where: {
                categoryId: category.id,
                status: InventoryHoldStatus.ACTIVE,
                expiresAt: { gt: now },
                pickupAt: { lt: window.bufferedReturnAt },
                returnAt: { gt: window.bufferedPickupAt },
              },
            });
            const bookedUnits = await transaction.booking.count({
              where: {
                categoryId: category.id,
                pickupAt: { lt: window.bufferedReturnAt },
                returnAt: { gt: window.bufferedPickupAt },
                OR: [
                  { status: { in: RESERVING_BOOKING_STATUSES } },
                  {
                    status: BookingStatus.PENDING_PAYMENT,
                    paymentExpiresAt: { gt: now },
                  },
                ],
              },
            });

            if (fleetUnits - heldUnits - bookedUnits < 1) {
              throw new ConflictException(
                "This vehicle category is no longer available for those dates",
              );
            }

            return transaction.inventoryHold.create({
              data: {
                userId,
                categoryId: category.id,
                deliveryZoneId: input.deliveryZoneId,
                insurancePackageId: input.insurancePackageId,
                serviceType: input.serviceType,
                currency: input.currency,
                pickupAt: window.pickupAt,
                returnAt: window.returnAt,
                driverOvernightStays: input.driverOvernightStays ?? 0,
                expiresAt,
                ...quote,
              },
              include: {
                category: true,
                deliveryZone: true,
                insurancePackage: true,
              },
            });
          },
          { isolationLevel: "Serializable" },
        );
      } catch (error) {
        if (isSerializationConflict(error) && attempt < 3) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException(
      "Inventory changed while creating the hold; please try again",
    );
  }

  async findOwnHolds(userId: string) {
    const now = new Date();
    await this.prisma.inventoryHold.updateMany({
      where: {
        userId,
        status: InventoryHoldStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: InventoryHoldStatus.EXPIRED },
    });

    return this.prisma.inventoryHold.findMany({
      where: { userId },
      include: {
        category: true,
        deliveryZone: true,
        insurancePackage: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async releaseHold(userId: string, id: string) {
    const hold = await this.prisma.inventoryHold.findFirst({
      where: { id, userId },
    });

    if (!hold) {
      throw new NotFoundException("Inventory hold not found");
    }

    if (hold.status !== InventoryHoldStatus.ACTIVE) {
      throw new ConflictException("Only an active inventory hold can be released");
    }

    return this.prisma.inventoryHold.update({
      where: { id },
      data: {
        status:
          hold.expiresAt <= new Date()
            ? InventoryHoldStatus.EXPIRED
            : InventoryHoldStatus.RELEASED,
        releasedAt: new Date(),
      },
    });
  }

  private validateWindow(input: SearchAvailabilityDto) {
    const pickupAt = new Date(input.pickupAt);
    const returnAt = new Date(input.returnAt);
    const earliestPickup = new Date(
      Date.now() + this.minimumLeadHours * 60 * 60_000,
    );

    if (pickupAt < earliestPickup) {
      throw new BadRequestException(
        `Pickup must be at least ${this.minimumLeadHours} hours from now`,
      );
    }

    if (returnAt <= pickupAt) {
      throw new BadRequestException("Return must be after pickup");
    }

    if (
      input.serviceType === RentalServiceType.SELF_DRIVE &&
      (input.driverOvernightStays ?? 0) > 0
    ) {
      throw new BadRequestException(
        "Driver overnight stays only apply to chauffeur rentals",
      );
    }

    const bufferMs = this.preparationBufferHours * 60 * 60_000;
    return {
      pickupAt,
      returnAt,
      bufferedPickupAt: new Date(pickupAt.getTime() - bufferMs),
      bufferedReturnAt: new Date(returnAt.getTime() + bufferMs),
      totalDays: rentalDays(pickupAt, returnAt),
    };
  }

  private async loadExtras(input: SearchAvailabilityDto) {
    const [chauffeur, tax, deliveryZone, insurancePackage] =
      await Promise.all([
        input.serviceType === RentalServiceType.CHAUFFEUR
          ? this.prisma.chauffeurPricing.findUnique({
              where: { currency: input.currency },
            })
          : null,
        this.prisma.taxConfiguration.findFirst({
          where: { code: "RENTAL_TAX", isActive: true },
        }),
        input.deliveryZoneId
          ? this.prisma.deliveryZone.findFirst({
              where: { id: input.deliveryZoneId, isActive: true },
              include: {
                fees: { where: { currency: input.currency } },
              },
            })
          : null,
        input.insurancePackageId
          ? this.prisma.insurancePackage.findFirst({
              where: { id: input.insurancePackageId, isActive: true },
              include: {
                rates: { where: { currency: input.currency } },
              },
            })
          : null,
      ]);

    if (
      input.serviceType === RentalServiceType.CHAUFFEUR &&
      !chauffeur
    ) {
      throw new ConflictException(
        "Chauffeur pricing is not configured for this currency",
      );
    }

    if (input.deliveryZoneId && (!deliveryZone || !deliveryZone.fees[0])) {
      throw new NotFoundException(
        "Delivery zone or matching delivery fee was not found",
      );
    }

    if (input.insurancePackageId && !insurancePackage) {
      throw new NotFoundException("Insurance package was not found");
    }

    if (
      insurancePackage?.packageType ===
        InsurancePackageType.OPTIONAL_PROTECTION &&
      !insurancePackage.rates[0]
    ) {
      throw new ConflictException(
        "Protection pricing is not configured for this currency",
      );
    }

    return { chauffeur, tax, deliveryZone, insurancePackage };
  }

  private buildPrice(
    categoryRate: TieredRate,
    deposit: DecimalValue | undefined,
    input: SearchAvailabilityDto,
    window: { totalDays: number },
    extras: Awaited<ReturnType<AvailabilityService["loadExtras"]>>,
  ): PriceBreakdown {
    const categoryRates = numericRates(categoryRate);
    const rental = calculateTieredRental(window.totalDays, categoryRates);
    const chauffeurRates = extras.chauffeur
      ? numericRates(extras.chauffeur)
      : null;
    const driverAmount = chauffeurRates
      ? calculateTieredRental(window.totalDays, chauffeurRates).amount
      : 0;
    const overnightAmount = roundMoney(
      (input.driverOvernightStays ?? 0) *
        Number(extras.chauffeur?.overnightAllowance ?? 0),
    );
    const deliveryAmount = Number(extras.deliveryZone?.fees[0]?.amount ?? 0);
    const protectionRates = extras.insurancePackage?.rates[0]
      ? numericRates(extras.insurancePackage.rates[0])
      : null;
    const protectionAmount = protectionRates
      ? calculateTieredRental(window.totalDays, protectionRates).amount
      : 0;
    const taxableSubtotal = roundMoney(
      rental.amount +
        driverAmount +
        overnightAmount +
        deliveryAmount +
        protectionAmount,
    );
    const taxPercentage = Number(extras.tax?.percentage ?? 0);
    const taxAmount = roundMoney(
      taxableSubtotal * (taxPercentage / 100),
    );
    const securityDeposit =
      input.serviceType === RentalServiceType.SELF_DRIVE
        ? Number(deposit ?? 0)
        : 0;

    return {
      rentalAmount: rental.amount,
      driverAmount,
      overnightAmount,
      deliveryAmount,
      protectionAmount,
      taxableSubtotal,
      taxAmount,
      securityDeposit,
      totalAmount: roundMoney(
        taxableSubtotal + taxAmount + securityDeposit,
      ),
      pricingSnapshot: {
        billingUnits: rental.units,
        categoryRate: categoryRates,
        chauffeurRate: chauffeurRates,
        taxPercentage,
        deliveryZone: extras.deliveryZone
          ? {
              id: extras.deliveryZone.id,
              name: extras.deliveryZone.name,
            }
          : null,
        insurancePackage: extras.insurancePackage
          ? {
              id: extras.insurancePackage.id,
              code: extras.insurancePackage.code,
              name: extras.insurancePackage.name,
              packageType: extras.insurancePackage.packageType,
            }
          : null,
      },
    };
  }
}

function numericRates(rate: TieredRate) {
  return {
    dailyRate: Number(rate.dailyRate),
    weeklyRate: Number(rate.weeklyRate),
    monthlyRate: Number(rate.monthlyRate),
  };
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}
