import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Currency } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CreateDeliveryZoneDto } from "./dto/create-delivery-zone.dto";
import { UpdateDeliveryZoneDto } from "./dto/update-delivery-zone.dto";
import { UpsertDeliveryZoneFeeDto } from "./dto/upsert-delivery-zone-fee.dto";

@Injectable()
export class DeliveryZonesService {
  constructor(private readonly prisma: PrismaService) {}

  findPublic() {
    return this.prisma.deliveryZone.findMany({
      where: { isActive: true },
      include: {
        fees: {
          orderBy: { currency: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  }

  findAll() {
    return this.prisma.deliveryZone.findMany({
      include: {
        fees: {
          orderBy: { currency: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  }

  async create(actorId: string, input: CreateDeliveryZoneDto) {
    const slug = input.slug ?? toSlug(input.name);
    await this.assertSlugAvailable(slug);
    const id = randomUUID();
    const data = {
      id,
      name: input.name.trim(),
      slug,
      description: input.description?.trim(),
      coverage: input.coverage?.trim(),
      requiresManualApproval: input.requiresManualApproval,
      displayOrder: input.displayOrder,
      isActive: input.isActive,
    };
    const [zone] = await this.prisma.$transaction([
      this.prisma.deliveryZone.create({ data }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "DELIVERY_ZONE_CREATED",
          entityType: "DeliveryZone",
          entityId: id,
          metadata: {
            name: data.name,
            slug,
          },
        },
      }),
    ]);

    return zone;
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateDeliveryZoneDto,
  ) {
    const current = await this.findOneOrThrow(id);
    const slug = input.slug ?? (input.name ? toSlug(input.name) : undefined);

    if (slug) {
      await this.assertSlugAvailable(slug, id);
    }

    const [zone] = await this.prisma.$transaction([
      this.prisma.deliveryZone.update({
        where: { id },
        data: {
          ...input,
          name: input.name?.trim(),
          slug,
          description: input.description?.trim(),
          coverage: input.coverage?.trim(),
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "DELIVERY_ZONE_UPDATED",
          entityType: "DeliveryZone",
          entityId: id,
          metadata: {
            previousSlug: current.slug,
            nextSlug: slug ?? current.slug,
          },
        },
      }),
    ]);

    return zone;
  }

  async deactivate(actorId: string, id: string) {
    await this.findOneOrThrow(id);
    const [zone] = await this.prisma.$transaction([
      this.prisma.deliveryZone.update({
        where: { id },
        data: { isActive: false },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "DELIVERY_ZONE_DEACTIVATED",
          entityType: "DeliveryZone",
          entityId: id,
        },
      }),
    ]);

    return zone;
  }

  async upsertFee(
    actorId: string,
    zoneId: string,
    currency: Currency,
    input: UpsertDeliveryZoneFeeDto,
  ) {
    await this.findOneOrThrow(zoneId);
    const existing = await this.prisma.deliveryZoneFee.findUnique({
      where: {
        zoneId_currency: {
          zoneId,
          currency,
        },
      },
    });
    const id = existing?.id ?? randomUUID();
    const [fee] = await this.prisma.$transaction([
      this.prisma.deliveryZoneFee.upsert({
        where: {
          zoneId_currency: {
            zoneId,
            currency,
          },
        },
        create: {
          id,
          zoneId,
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
            ? "DELIVERY_ZONE_FEE_UPDATED"
            : "DELIVERY_ZONE_FEE_CREATED",
          entityType: "DeliveryZoneFee",
          entityId: id,
          metadata: {
            zoneId,
            currency,
            amount: input.amount,
          },
        },
      }),
    ]);

    return fee;
  }

  private async findOneOrThrow(id: string) {
    const zone = await this.prisma.deliveryZone.findUnique({ where: { id } });

    if (!zone) {
      throw new NotFoundException("Delivery zone not found");
    }

    return zone;
  }

  private async assertSlugAvailable(slug: string, currentId?: string) {
    const existing = await this.prisma.deliveryZone.findUnique({
      where: { slug },
    });

    if (existing && existing.id !== currentId) {
      throw new ConflictException("Delivery zone slug already exists");
    }
  }
}

function toSlug(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
