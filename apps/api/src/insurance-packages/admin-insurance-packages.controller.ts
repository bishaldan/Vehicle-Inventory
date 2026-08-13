import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { Currency, UserRole } from "../generated/prisma/enums";
import { CreateInsurancePackageDto } from "./dto/create-insurance-package.dto";
import { UpdateInsurancePackageDto } from "./dto/update-insurance-package.dto";
import { UpsertInsurancePackageRateDto } from "./dto/upsert-insurance-package-rate.dto";
import { InsurancePackagesService } from "./insurance-packages.service";

@Controller("admin/insurance-packages")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminInsurancePackagesController {
  constructor(
    private readonly insurancePackagesService: InsurancePackagesService,
  ) {}

  @Get()
  findAll() {
    return this.insurancePackagesService.findAll();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateInsurancePackageDto,
  ) {
    return this.insurancePackagesService.create(auth.userId, input);
  }

  @Patch(":id")
  @Roles(UserRole.ADMIN)
  update(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: UpdateInsurancePackageDto,
  ) {
    return this.insurancePackagesService.update(auth.userId, id, input);
  }

  @Delete(":id")
  @Roles(UserRole.ADMIN)
  deactivate(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.insurancePackagesService.deactivate(auth.userId, id);
  }

  @Put(":id/rates/:currency")
  @Roles(UserRole.ADMIN)
  upsertRate(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("currency", new ParseEnumPipe(Currency)) currency: Currency,
    @Body() input: UpsertInsurancePackageRateDto,
  ) {
    return this.insurancePackagesService.upsertRate(
      auth.userId,
      id,
      currency,
      input,
    );
  }
}
