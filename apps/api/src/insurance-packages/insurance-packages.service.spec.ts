import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  Currency,
  InsurancePackageType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { InsurancePackagesService } from "./insurance-packages.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("InsurancePackagesService", () => {
  const actorId = "9ca156d9-66bf-43cf-a6c4-ef3b06b84384";
  const packageId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
  const basicPackage = {
    id: packageId,
    code: "BASIC",
    name: "Basic insurance",
    packageType: InsurancePackageType.BASIC_INCLUDED,
    description: null,
    coverageSummary: null,
    exclusions: null,
    displayOrder: 0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const prisma = {
    insurancePackage: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    insurancePackageRate: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      count: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: InsurancePackagesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        InsurancePackagesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(InsurancePackagesService);
  });

  it("returns active packages and their rates publicly", async () => {
    prisma.insurancePackage.findMany.mockResolvedValue([basicPackage]);

    await expect(service.findPublic()).resolves.toEqual([basicPackage]);
    expect(prisma.insurancePackage.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      include: { rates: { orderBy: { currency: "asc" } } },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  });

  it("rejects pricing on basic included insurance", async () => {
    prisma.insurancePackage.findUnique.mockResolvedValue(basicPackage);

    await expect(
      service.upsertRate(actorId, packageId, Currency.NPR, {
        dailyRate: 500,
        weeklyRate: 3_000,
        monthlyRate: 10_000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects a duplicate package code", async () => {
    prisma.insurancePackage.findUnique.mockResolvedValue(basicPackage);

    await expect(
      service.create(actorId, {
        code: "BASIC",
        name: "Basic insurance",
        packageType: InsurancePackageType.BASIC_INCLUDED,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rejects a rate for an unknown package", async () => {
    prisma.insurancePackage.findUnique.mockResolvedValue(null);

    await expect(
      service.upsertRate(actorId, packageId, Currency.USD, {
        dailyRate: 5,
        weeklyRate: 30,
        monthlyRate: 100,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
