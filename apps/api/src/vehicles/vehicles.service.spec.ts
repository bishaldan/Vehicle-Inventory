import { ConflictException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  FuelType,
  Transmission,
  VehicleStatus,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { VehiclesService } from "./vehicles.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("VehiclesService", () => {
  const categoryId = "9ca156d9-66bf-43cf-a6c4-ef3b06b84384";
  const vehicleId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
  const category = {
    id: categoryId,
    name: "Adventure SUV",
    slug: "adventure-suv",
  };
  const vehicle = {
    id: vehicleId,
    categoryId,
    registrationNumber: "BA 2 CHA 1234",
    vin: "1HGCM82633A004352",
    make: "Toyota",
    model: "RAV4",
    manufactureYear: 2025,
    color: "White",
    fuelType: FuelType.HYBRID,
    transmission: Transmission.AUTOMATIC,
    seatCapacity: 5,
    luggageCapacity: 3,
    odometerKm: 1000,
    batteryCapacityKwh: null,
    status: VehicleStatus.AVAILABLE,
    notes: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    category,
  };
  const prisma = {
    vehicleCategory: {
      findUnique: jest.fn(),
    },
    vehicle: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  let service: VehiclesService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        VehiclesService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = moduleRef.get(VehiclesService);
  });

  it("filters the inventory by category, status, and search", async () => {
    prisma.vehicle.findMany.mockResolvedValue([vehicle]);

    await service.findAll({
      categoryId,
      status: VehicleStatus.AVAILABLE,
      search: " toyota ",
    });

    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          categoryId,
          status: VehicleStatus.AVAILABLE,
          OR: expect.any(Array),
        }),
        include: { category: true },
      }),
    );
  });

  it("normalizes registration and VIN when creating a vehicle", async () => {
    prisma.vehicleCategory.findUnique.mockResolvedValue({ id: categoryId });
    prisma.vehicle.findFirst.mockResolvedValue(null);
    prisma.vehicle.create.mockResolvedValue(vehicle);

    await service.create({
      categoryId,
      registrationNumber: " ba 2 cha 1234 ",
      vin: "1hgcm82633a004352",
      make: " Toyota ",
      model: " RAV4 ",
      manufactureYear: 2025,
      color: " White ",
      fuelType: FuelType.HYBRID,
      transmission: Transmission.AUTOMATIC,
      seatCapacity: 5,
    });

    expect(prisma.vehicle.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          registrationNumber: "BA 2 CHA 1234",
          vin: "1HGCM82633A004352",
          make: "Toyota",
          model: "RAV4",
          color: "White",
        }),
      }),
    );
  });

  it("rejects an unknown category", async () => {
    prisma.vehicleCategory.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        categoryId,
        registrationNumber: "BA 2 CHA 1234",
        make: "Toyota",
        model: "RAV4",
        manufactureYear: 2025,
        color: "White",
        fuelType: FuelType.HYBRID,
        transmission: Transmission.AUTOMATIC,
        seatCapacity: 5,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("rejects a duplicate registration number", async () => {
    prisma.vehicleCategory.findUnique.mockResolvedValue({ id: categoryId });
    prisma.vehicle.findFirst.mockResolvedValue(vehicle);

    await expect(
      service.create({
        categoryId,
        registrationNumber: "ba 2 cha 1234",
        make: "Toyota",
        model: "RAV4",
        manufactureYear: 2025,
        color: "White",
        fuelType: FuelType.HYBRID,
        transmission: Transmission.AUTOMATIC,
        seatCapacity: 5,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("soft-deactivates an existing vehicle", async () => {
    prisma.vehicle.findUnique.mockResolvedValue(vehicle);
    prisma.vehicle.update.mockResolvedValue({
      ...vehicle,
      status: VehicleStatus.INACTIVE,
    });

    await expect(service.deactivate(vehicleId)).resolves.toMatchObject({
      status: VehicleStatus.INACTIVE,
    });
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: vehicleId },
      data: { status: VehicleStatus.INACTIVE },
      include: { category: true },
    });
  });
});
