import { ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import { VehicleCategoriesService } from "./vehicle-categories.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("VehicleCategoriesService", () => {
  const category = {
    id: "9ca156d9-66bf-43cf-a6c4-ef3b06b84384",
    name: "Adventure SUV",
    slug: "adventure-suv",
    description: null,
    passengerCapacity: 5,
    luggageCapacity: 3,
    displayOrder: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const vehicleCategory = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  let service: VehicleCategoriesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        VehicleCategoriesService,
        {
          provide: PrismaService,
          useValue: { vehicleCategory },
        },
      ],
    }).compile();

    service = moduleRef.get(VehicleCategoriesService);
  });

  it("returns only active categories to the public", async () => {
    vehicleCategory.findMany.mockResolvedValue([category]);

    await expect(service.findPublic()).resolves.toEqual([category]);
    expect(vehicleCategory.findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      include: {
        rates: {
          orderBy: [{ serviceType: "asc" }, { currency: "asc" }],
        },
        deposits: {
          orderBy: { currency: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  });

  it("creates a normalized slug from the name", async () => {
    vehicleCategory.findUnique.mockResolvedValue(null);
    vehicleCategory.create.mockResolvedValue(category);

    await service.create({
      name: " Adventure SUV ",
      passengerCapacity: 5,
    });

    expect(vehicleCategory.create).toHaveBeenCalledWith({
      data: {
        name: "Adventure SUV",
        slug: "adventure-suv",
        description: undefined,
        passengerCapacity: 5,
        luggageCapacity: undefined,
        displayOrder: undefined,
        isActive: undefined,
      },
    });
  });

  it("rejects a duplicate slug", async () => {
    vehicleCategory.findUnique.mockResolvedValue(category);

    await expect(
      service.create({
        name: "Adventure SUV",
        passengerCapacity: 5,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("does not update a missing category", async () => {
    vehicleCategory.findUnique.mockResolvedValue(null);

    await expect(
      service.update("0fe9db61-e9ee-474c-9327-ff3a2e82d193", {
        name: "Premium SUV",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("soft-deactivates an existing category", async () => {
    vehicleCategory.findUnique.mockResolvedValue(category);
    vehicleCategory.update.mockResolvedValue({
      ...category,
      isActive: false,
    });

    await expect(service.deactivate(category.id)).resolves.toMatchObject({
      isActive: false,
    });
    expect(vehicleCategory.update).toHaveBeenCalledWith({
      where: { id: category.id },
      data: { isActive: false },
    });
  });
});
