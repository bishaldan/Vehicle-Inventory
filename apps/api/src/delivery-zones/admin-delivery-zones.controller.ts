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
import { DeliveryZonesService } from "./delivery-zones.service";
import { CreateDeliveryZoneDto } from "./dto/create-delivery-zone.dto";
import { UpdateDeliveryZoneDto } from "./dto/update-delivery-zone.dto";
import { UpsertDeliveryZoneFeeDto } from "./dto/upsert-delivery-zone-fee.dto";

@Controller("admin/delivery-zones")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminDeliveryZonesController {
  constructor(private readonly deliveryZonesService: DeliveryZonesService) {}

  @Get()
  findAll() {
    return this.deliveryZonesService.findAll();
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateDeliveryZoneDto,
  ) {
    return this.deliveryZonesService.create(auth.userId, input);
  }

  @Patch(":id")
  @Roles(UserRole.ADMIN)
  update(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: UpdateDeliveryZoneDto,
  ) {
    return this.deliveryZonesService.update(auth.userId, id, input);
  }

  @Delete(":id")
  @Roles(UserRole.ADMIN)
  deactivate(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.deliveryZonesService.deactivate(auth.userId, id);
  }

  @Put(":id/fees/:currency")
  @Roles(UserRole.ADMIN)
  upsertFee(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("currency", new ParseEnumPipe(Currency)) currency: Currency,
    @Body() input: UpsertDeliveryZoneFeeDto,
  ) {
    return this.deliveryZonesService.upsertFee(
      auth.userId,
      id,
      currency,
      input,
    );
  }
}
