import { ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Currency } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { DeliveryZonesService } from "./delivery-zones.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("DeliveryZonesService", () => {
  const actorId = "9ca156d9-66bf-43cf-a6c4-ef3b06b84384";
  const zoneId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
  const zone = {
    id: zoneId,
    name: "Airport",
    slug: "airport",
    description: null,
    coverage: "Tribhuvan International Airport",
    requiresManualApproval: false,
    displayOrder: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const prisma = {
    deliveryZone: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    deliveryZoneFee: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  let service: DeliveryZonesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        DeliveryZonesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(DeliveryZonesService);
  });

  it("returns only active zones publicly with fees", async () => {
    prisma.deliveryZone.findMany.mockResolvedValue([zone]);

    await expect(service.findPublic()).resolves.toEqual([zone]);
    expect(prisma.deliveryZone.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      include: { fees: { orderBy: { currency: "asc" } } },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  });

  it("rejects a duplicate zone slug", async () => {
    prisma.deliveryZone.findUnique.mockResolvedValue(zone);

    await expect(
      service.create(actorId, {
        name: "Airport",
        slug: "airport",
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rejects a fee for an unknown zone", async () => {
    prisma.deliveryZone.findUnique.mockResolvedValue(null);

    await expect(
      service.upsertFee(actorId, zoneId, Currency.NPR, { amount: 1_000 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("creates an audited zone fee", async () => {
    prisma.deliveryZone.findUnique.mockResolvedValue(zone);
    prisma.deliveryZoneFee.findUnique.mockResolvedValue(null);
    prisma.deliveryZoneFee.upsert.mockReturnValue({ operation: "fee" });
    prisma.auditLog.create.mockReturnValue({ operation: "audit" });
    prisma.$transaction.mockResolvedValue([{ amount: 1_000 }, {}]);

    await expect(
      service.upsertFee(actorId, zoneId, Currency.NPR, { amount: 1_000 }),
    ).resolves.toMatchObject({ amount: 1_000 });
  });
});
