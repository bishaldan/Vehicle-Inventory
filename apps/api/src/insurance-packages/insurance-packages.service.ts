import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  Currency,
  InsurancePackageType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CreateInsurancePackageDto } from "./dto/create-insurance-package.dto";
import { UpdateInsurancePackageDto } from "./dto/update-insurance-package.dto";
import { UpsertInsurancePackageRateDto } from "./dto/upsert-insurance-package-rate.dto";

@Injectable()
export class InsurancePackagesService {
  constructor(private readonly prisma: PrismaService) {}

  findPublic() {
    return this.prisma.insurancePackage.findMany({
      where: { isActive: true },
      include: {
        rates: {
          orderBy: { currency: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  }

  findAll() {
    return this.prisma.insurancePackage.findMany({
      include: {
        rates: {
          orderBy: { currency: "asc" },
        },
      },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    });
  }

  async create(actorId: string, input: CreateInsurancePackageDto) {
    const code = input.code.trim().toUpperCase();
    await this.assertCodeAvailable(code);
    const id = randomUUID();
    const data = {
      id,
      code,
      name: input.name.trim(),
      packageType: input.packageType,
      description: input.description?.trim(),
      coverageSummary: input.coverageSummary?.trim(),
      exclusions: input.exclusions?.trim(),
      displayOrder: input.displayOrder,
      isActive: input.isActive,
    };
    const [insurancePackage] = await this.prisma.$transaction([
      this.prisma.insurancePackage.create({ data }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INSURANCE_PACKAGE_CREATED",
          entityType: "InsurancePackage",
          entityId: id,
          metadata: {
            code,
            packageType: input.packageType,
          },
        },
      }),
    ]);

    return insurancePackage;
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateInsurancePackageDto,
  ) {
    const current = await this.findOneOrThrow(id);
    const code = input.code?.trim().toUpperCase();

    if (code) {
      await this.assertCodeAvailable(code, id);
    }

    const nextType = input.packageType ?? current.packageType;

    if (
      nextType === InsurancePackageType.BASIC_INCLUDED &&
      current.packageType === InsurancePackageType.OPTIONAL_PROTECTION
    ) {
      const rateCount = await this.prisma.insurancePackageRate.count({
        where: { packageId: id },
      });

      if (rateCount > 0) {
        throw new ConflictException(
          "Remove paid rates before marking a package as included",
        );
      }
    }

    const [insurancePackage] = await this.prisma.$transaction([
      this.prisma.insurancePackage.update({
        where: { id },
        data: {
          ...input,
          code,
          name: input.name?.trim(),
          description: input.description?.trim(),
          coverageSummary: input.coverageSummary?.trim(),
          exclusions: input.exclusions?.trim(),
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INSURANCE_PACKAGE_UPDATED",
          entityType: "InsurancePackage",
          entityId: id,
          metadata: {
            previousType: current.packageType,
            nextType,
          },
        },
      }),
    ]);

    return insurancePackage;
  }

  async deactivate(actorId: string, id: string) {
    await this.findOneOrThrow(id);
    const [insurancePackage] = await this.prisma.$transaction([
      this.prisma.insurancePackage.update({
        where: { id },
        data: { isActive: false },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: "INSURANCE_PACKAGE_DEACTIVATED",
          entityType: "InsurancePackage",
          entityId: id,
        },
      }),
    ]);

    return insurancePackage;
  }

  async upsertRate(
    actorId: string,
    packageId: string,
    currency: Currency,
    input: UpsertInsurancePackageRateDto,
  ) {
    validateRateProgression(input);
    const insurancePackage = await this.findOneOrThrow(packageId);

    if (
      insurancePackage.packageType === InsurancePackageType.BASIC_INCLUDED
    ) {
      throw new BadRequestException(
        "Basic included insurance cannot have an additional price",
      );
    }

    const existing = await this.prisma.insurancePackageRate.findUnique({
      where: {
        packageId_currency: {
          packageId,
          currency,
        },
      },
    });
    const id = existing?.id ?? randomUUID();
    const [rate] = await this.prisma.$transaction([
      this.prisma.insurancePackageRate.upsert({
        where: {
          packageId_currency: {
            packageId,
            currency,
          },
        },
        create: {
          id,
          packageId,
          currency,
          ...input,
        },
        update: input,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: existing
            ? "INSURANCE_PACKAGE_RATE_UPDATED"
            : "INSURANCE_PACKAGE_RATE_CREATED",
          entityType: "InsurancePackageRate",
          entityId: id,
          metadata: {
            packageId,
            currency,
            ...input,
          },
        },
      }),
    ]);

    return rate;
  }

  private async findOneOrThrow(id: string) {
    const insurancePackage = await this.prisma.insurancePackage.findUnique({
      where: { id },
    });

    if (!insurancePackage) {
      throw new NotFoundException("Insurance package not found");
    }

    return insurancePackage;
  }

  private async assertCodeAvailable(code: string, currentId?: string) {
    const existing = await this.prisma.insurancePackage.findUnique({
      where: { code },
    });

    if (existing && existing.id !== currentId) {
      throw new ConflictException("Insurance package code already exists");
    }
  }
}

function validateRateProgression(input: UpsertInsurancePackageRateDto) {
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
