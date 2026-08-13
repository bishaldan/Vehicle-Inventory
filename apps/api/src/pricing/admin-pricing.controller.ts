import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Put,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import {
  Currency,
  RentalServiceType,
  UserRole,
} from "../generated/prisma/enums";
import { UpsertCategoryRateDto } from "./dto/upsert-category-rate.dto";
import { UpsertCategoryDepositDto } from "./dto/upsert-category-deposit.dto";
import { UpsertChauffeurPricingDto } from "./dto/upsert-chauffeur-pricing.dto";
import { UpsertTaxConfigurationDto } from "./dto/upsert-tax-configuration.dto";
import { PricingService } from "./pricing.service";

@Controller("admin/pricing")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get("categories/:categoryId")
  findCategoryRates(
    @Param("categoryId", ParseUUIDPipe) categoryId: string,
  ) {
    return this.pricingService.findCategoryRates(categoryId);
  }

  @Put("categories/:categoryId/rates/:serviceType/:currency")
  @Roles(UserRole.ADMIN)
  upsertCategoryRate(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("categoryId", ParseUUIDPipe) categoryId: string,
    @Param("serviceType", new ParseEnumPipe(RentalServiceType))
    serviceType: RentalServiceType,
    @Param("currency", new ParseEnumPipe(Currency)) currency: Currency,
    @Body() input: UpsertCategoryRateDto,
  ) {
    return this.pricingService.upsertCategoryRate(
      auth.userId,
      categoryId,
      serviceType,
      currency,
      input,
    );
  }

  @Get("categories/:categoryId/deposits")
  findCategoryDeposits(
    @Param("categoryId", ParseUUIDPipe) categoryId: string,
  ) {
    return this.pricingService.findCategoryDeposits(categoryId);
  }

  @Put("categories/:categoryId/deposits/:currency")
  @Roles(UserRole.ADMIN)
  upsertCategoryDeposit(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("categoryId", ParseUUIDPipe) categoryId: string,
    @Param("currency", new ParseEnumPipe(Currency)) currency: Currency,
    @Body() input: UpsertCategoryDepositDto,
  ) {
    return this.pricingService.upsertCategoryDeposit(
      auth.userId,
      categoryId,
      currency,
      input,
    );
  }

  @Get("chauffeur")
  findChauffeurPricing() {
    return this.pricingService.findChauffeurPricing();
  }

  @Put("chauffeur/:currency")
  @Roles(UserRole.ADMIN)
  upsertChauffeurPricing(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("currency", new ParseEnumPipe(Currency)) currency: Currency,
    @Body() input: UpsertChauffeurPricingDto,
  ) {
    return this.pricingService.upsertChauffeurPricing(
      auth.userId,
      currency,
      input,
    );
  }

  @Get("tax")
  findTaxConfiguration() {
    return this.pricingService.findTaxConfiguration();
  }

  @Put("tax")
  @Roles(UserRole.ADMIN)
  upsertTaxConfiguration(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: UpsertTaxConfigurationDto,
  ) {
    return this.pricingService.upsertTaxConfiguration(auth.userId, input);
  }
}
