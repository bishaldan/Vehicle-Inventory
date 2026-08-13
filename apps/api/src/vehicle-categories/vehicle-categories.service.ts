import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateVehicleCategoryDto } from "./dto/create-vehicle-category.dto";
import { UpdateVehicleCategoryDto } from "./dto/update-vehicle-category.dto";

function toSlug(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

@Injectable()
export class VehicleCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findPublic() {
    return this.prisma.vehicleCategory.findMany({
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
  }

  findAll() {
    return this.prisma.vehicleCategory.findMany({
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  }

  async create(input: CreateVehicleCategoryDto) {
    const slug = input.slug ?? toSlug(input.name);

    if (!slug) {
      throw new ConflictException("A valid category slug could not be created");
    }

    await this.assertSlugAvailable(slug);

    return this.prisma.vehicleCategory.create({
      data: {
        name: input.name.trim(),
        slug,
        description: input.description?.trim(),
        passengerCapacity: input.passengerCapacity,
        luggageCapacity: input.luggageCapacity,
        displayOrder: input.displayOrder,
        isActive: input.isActive,
      },
    });
  }

  async update(id: string, input: UpdateVehicleCategoryDto) {
    await this.findOneOrThrow(id);

    const slug = input.slug ?? (input.name ? toSlug(input.name) : undefined);

    if (slug) {
      await this.assertSlugAvailable(slug, id);
    }

    return this.prisma.vehicleCategory.update({
      where: { id },
      data: {
        ...input,
        name: input.name?.trim(),
        description: input.description?.trim(),
        slug,
      },
    });
  }

  async deactivate(id: string) {
    await this.findOneOrThrow(id);

    return this.prisma.vehicleCategory.update({
      where: { id },
      data: { isActive: false },
    });
  }

  private async findOneOrThrow(id: string) {
    const category = await this.prisma.vehicleCategory.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException("Vehicle category not found");
    }

    return category;
  }

  private async assertSlugAvailable(slug: string, currentId?: string) {
    const existing = await this.prisma.vehicleCategory.findUnique({
      where: { slug },
    });

    if (existing && existing.id !== currentId) {
      throw new ConflictException("Vehicle category slug already exists");
    }
  }
}
