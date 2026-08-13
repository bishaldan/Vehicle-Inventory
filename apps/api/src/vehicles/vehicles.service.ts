import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { VehicleStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CreateVehicleDto } from "./dto/create-vehicle.dto";
import { ListVehiclesQueryDto } from "./dto/list-vehicles-query.dto";
import { UpdateVehicleDto } from "./dto/update-vehicle.dto";

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(query: ListVehiclesQueryDto) {
    const search = query.search?.trim();
    const where: Prisma.VehicleWhereInput = {
      categoryId: query.categoryId,
      status: query.status,
      ...(search
        ? {
            OR: [
              {
                registrationNumber: {
                  contains: search,
                  mode: "insensitive",
                },
              },
              { make: { contains: search, mode: "insensitive" } },
              { model: { contains: search, mode: "insensitive" } },
              { vin: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    return this.prisma.vehicle.findMany({
      where,
      include: { category: true },
      orderBy: [{ createdAt: "desc" }],
    });
  }

  async findOne(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: { category: true },
    });

    if (!vehicle) {
      throw new NotFoundException("Vehicle not found");
    }

    return vehicle;
  }

  async create(input: CreateVehicleDto) {
    await this.assertCategoryExists(input.categoryId);
    const registrationNumber = normalizeIdentifier(input.registrationNumber);
    const vin = input.vin ? normalizeIdentifier(input.vin) : undefined;
    await this.assertIdentifiersAvailable(registrationNumber, vin);

    return this.prisma.vehicle.create({
      data: {
        ...input,
        registrationNumber,
        vin,
        make: input.make.trim(),
        model: input.model.trim(),
        color: input.color.trim(),
        notes: input.notes?.trim(),
      },
      include: { category: true },
    });
  }

  async update(id: string, input: UpdateVehicleDto) {
    await this.findOne(id);

    if (input.categoryId) {
      await this.assertCategoryExists(input.categoryId);
    }

    const registrationNumber = input.registrationNumber
      ? normalizeIdentifier(input.registrationNumber)
      : undefined;
    const vin = input.vin ? normalizeIdentifier(input.vin) : undefined;

    if (registrationNumber || vin) {
      await this.assertIdentifiersAvailable(registrationNumber, vin, id);
    }

    return this.prisma.vehicle.update({
      where: { id },
      data: {
        ...input,
        registrationNumber,
        vin,
        make: input.make?.trim(),
        model: input.model?.trim(),
        color: input.color?.trim(),
        notes: input.notes?.trim(),
      },
      include: { category: true },
    });
  }

  async deactivate(id: string) {
    await this.findOne(id);

    return this.prisma.vehicle.update({
      where: { id },
      data: { status: VehicleStatus.INACTIVE },
      include: { category: true },
    });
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

  private async assertIdentifiersAvailable(
    registrationNumber?: string,
    vin?: string,
    currentId?: string,
  ) {
    const identifiers: Prisma.VehicleWhereInput[] = [];

    if (registrationNumber) {
      identifiers.push({ registrationNumber });
    }

    if (vin) {
      identifiers.push({ vin });
    }

    if (!identifiers.length) {
      return;
    }

    const existing = await this.prisma.vehicle.findFirst({
      where: {
        OR: identifiers,
        ...(currentId ? { id: { not: currentId } } : {}),
      },
      select: {
        registrationNumber: true,
        vin: true,
      },
    });

    if (!existing) {
      return;
    }

    if (existing.registrationNumber === registrationNumber) {
      throw new ConflictException("Vehicle registration number already exists");
    }

    throw new ConflictException("Vehicle VIN already exists");
  }
}

function normalizeIdentifier(value: string): string {
  return value.trim().toUpperCase();
}
