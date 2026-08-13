import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  Currency,
  RentalServiceType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { PricingService } from "./pricing.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("PricingService", () => {
  const actorId = "9ca156d9-66bf-43cf-a6c4-ef3b06b84384";
  const categoryId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
  const prisma = {
    vehicleCategory: {
      findUnique: jest.fn(),
    },
    vehicleCategoryRate: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    chauffeurPricing: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: PricingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        PricingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(PricingService);
  });

  it("rejects a weekly rate below the daily rate", async () => {
    await expect(
      service.upsertCategoryRate(
        actorId,
        categoryId,
        RentalServiceType.SELF_DRIVE,
        Currency.USD,
        {
          dailyRate: 50,
          weeklyRate: 40,
          monthlyRate: 500,
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects pricing for an unknown category", async () => {
    prisma.vehicleCategory.findUnique.mockResolvedValue(null);

    await expect(
      service.upsertCategoryRate(
        actorId,
        categoryId,
        RentalServiceType.SELF_DRIVE,
        Currency.NPR,
        {
          dailyRate: 6_000,
          weeklyRate: 36_000,
          monthlyRate: 120_000,
        },
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("creates an audited category rate", async () => {
    const input = {
      dailyRate: 6_000,
      weeklyRate: 36_000,
      monthlyRate: 120_000,
    };
    prisma.vehicleCategory.findUnique.mockResolvedValue({ id: categoryId });
    prisma.vehicleCategoryRate.findUnique.mockResolvedValue(null);
    prisma.vehicleCategoryRate.upsert.mockReturnValue({ operation: "rate" });
    prisma.auditLog.create.mockReturnValue({ operation: "audit" });
    prisma.$transaction.mockResolvedValue([{ id: "rate-id", ...input }, {}]);

    await expect(
      service.upsertCategoryRate(
        actorId,
        categoryId,
        RentalServiceType.SELF_DRIVE,
        Currency.NPR,
        input,
      ),
    ).resolves.toMatchObject(input);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("updates audited chauffeur pricing", async () => {
    const input = {
      dailyRate: 2_000,
      weeklyRate: 12_000,
      monthlyRate: 40_000,
      overnightAllowance: 2_000,
    };
    prisma.chauffeurPricing.findUnique.mockResolvedValue({
      id: "chauffeur-rate-id",
    });
    prisma.chauffeurPricing.upsert.mockReturnValue({
      operation: "chauffeur",
    });
    prisma.auditLog.create.mockReturnValue({ operation: "audit" });
    prisma.$transaction.mockResolvedValue([
      { id: "chauffeur-rate-id", ...input },
      {},
    ]);

    await expect(
      service.upsertChauffeurPricing(actorId, Currency.NPR, input),
    ).resolves.toMatchObject(input);
  });
});
