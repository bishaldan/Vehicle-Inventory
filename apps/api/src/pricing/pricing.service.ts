import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  Currency,
  RentalServiceType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { UpsertCategoryRateDto } from "./dto/upsert-category-rate.dto";
import { UpsertCategoryDepositDto } from "./dto/upsert-category-deposit.dto";
import { UpsertChauffeurPricingDto } from "./dto/upsert-chauffeur-pricing.dto";
import { UpsertTaxConfigurationDto } from "./dto/upsert-tax-configuration.dto";

const RENTAL_TAX_CODE = "RENTAL_TAX";

type PriceInput = {
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
};

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async findCategoryRates(categoryId: string) {
    await this.assertCategoryExists(categoryId);

    return this.prisma.vehicleCategoryRate.findMany({
      where: { categoryId },
      orderBy: [{ serviceType: "asc" }, { currency: "asc" }],
    });
  }

  async upsertCategoryRate(
    actorId: string,
    categoryId: string,
    serviceType: RentalServiceType,
    currency: Currency,
    input: UpsertCategoryRateDto,
  ) {
    validateRateProgression(input);
    await this.assertCategoryExists(categoryId);
    const existing = await this.prisma.vehicleCategoryRate.findUnique({
      where: {
        categoryId_serviceType_currency: {
          categoryId,
          serviceType,
          currency,
        },
      },
    });
    const id = existing?.id ?? randomUUID();
    const [rate] = await this.prisma.$transaction([
      this.prisma.vehicleCategoryRate.upsert({
        where: {
          categoryId_serviceType_currency: {
            categoryId,
            serviceType,
            currency,
          },
        },
        create: {
          id,
          categoryId,
          serviceType,
          currency,
          ...input,
        },
        update: input,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: existing
            ? "VEHICLE_CATEGORY_RATE_UPDATED"
            : "VEHICLE_CATEGORY_RATE_CREATED",
          entityType: "VehicleCategoryRate",
          entityId: id,
          metadata: {
            categoryId,
            serviceType,
            currency,
            ...input,
          },
        },
      }),
    ]);

    return rate;
  }

  async findCategoryDeposits(categoryId: string) {
    await this.assertCategoryExists(categoryId);

    return this.prisma.vehicleCategoryDeposit.findMany({
      where: { categoryId },
      orderBy: { currency: "asc" },
    });
  }

  async upsertCategoryDeposit(
    actorId: string,
    categoryId: string,
    currency: Currency,
    input: UpsertCategoryDepositDto,
  ) {
    await this.assertCategoryExists(categoryId);
    const existing = await this.prisma.vehicleCategoryDeposit.findUnique({
      where: {
        categoryId_currency: {
          categoryId,
          currency,
        },
      },
    });
    const id = existing?.id ?? randomUUID();
    const [deposit] = await this.prisma.$transaction([
      this.prisma.vehicleCategoryDeposit.upsert({
        where: {
          categoryId_currency: {
            categoryId,
            currency,
          },
        },
        create: {
          id,
          categoryId,
          currency,
          amount: input.amount,
        },
        update: {
          amount: input.amount,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: existing
            ? "VEHICLE_CATEGORY_DEPOSIT_UPDATED"
            : "VEHICLE_CATEGORY_DEPOSIT_CREATED",
          entityType: "VehicleCategoryDeposit",
          entityId: id,
          metadata: {
            categoryId,
            currency,
            amount: input.amount,
          },
        },
      }),
    ]);

    return deposit;
  }

  findChauffeurPricing() {
    return this.prisma.chauffeurPricing.findMany({
      orderBy: { currency: "asc" },
    });
  }

  async upsertChauffeurPricing(
    actorId: string,
    currency: Currency,
    input: UpsertChauffeurPricingDto,
  ) {
    validateRateProgression(input);
    const existing = await this.prisma.chauffeurPricing.findUnique({
      where: { currency },
    });
    const id = existing?.id ?? randomUUID();
    const [pricing] = await this.prisma.$transaction([
      this.prisma.chauffeurPricing.upsert({
        where: { currency },
        create: {
          id,
          currency,
          ...input,
        },
        update: input,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: existing
            ? "CHAUFFEUR_PRICING_UPDATED"
            : "CHAUFFEUR_PRICING_CREATED",
          entityType: "ChauffeurPricing",
          entityId: id,
          metadata: {
            currency,
            ...input,
          },
        },
      }),
    ]);

    return pricing;
  }

  findPublicTax() {
    return this.prisma.taxConfiguration.findFirst({
      where: {
        code: RENTAL_TAX_CODE,
        isActive: true,
      },
    });
  }

  findTaxConfiguration() {
    return this.prisma.taxConfiguration.findUnique({
      where: { code: RENTAL_TAX_CODE },
    });
  }

  async upsertTaxConfiguration(
    actorId: string,
    input: UpsertTaxConfigurationDto,
  ) {
    const existing = await this.prisma.taxConfiguration.findUnique({
      where: { code: RENTAL_TAX_CODE },
    });
    const id = existing?.id ?? randomUUID();
    const data = {
      name: input.name.trim(),
      percentage: input.percentage,
      isActive: input.isActive ?? true,
    };
    const [tax] = await this.prisma.$transaction([
      this.prisma.taxConfiguration.upsert({
        where: { code: RENTAL_TAX_CODE },
        create: {
          id,
          code: RENTAL_TAX_CODE,
          ...data,
        },
        update: data,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: existing
            ? "TAX_CONFIGURATION_UPDATED"
            : "TAX_CONFIGURATION_CREATED",
          entityType: "TaxConfiguration",
          entityId: id,
          metadata: data,
        },
      }),
    ]);

    return tax;
  }

  private async assertCategoryExists(categoryId: string) {
    const category = await this.prisma.vehicleCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!category) {
      throw new NotFoundException("Vehicle category not found");
    }
  }
}

function validateRateProgression(input: PriceInput) {
  if (input.weeklyRate < input.dailyRate) {
    throw new BadRequestException(
      "Weekly rate cannot be lower than the daily rate",
    );
  }

  if (input.monthlyRate < input.weeklyRate) {
    throw new BadRequestException(
      "Monthly rate cannot be lower than the weekly rate",
    );
  }
}
