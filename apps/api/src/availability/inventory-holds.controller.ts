import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { AvailabilityService } from "./availability.service";
import { CreateInventoryHoldDto } from "./dto/create-inventory-hold.dto";

@Controller("inventory-holds")
@Roles(UserRole.CUSTOMER)
export class InventoryHoldsController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Get()
  findOwn(@CurrentAuthContext() auth: CurrentAuth) {
    return this.availabilityService.findOwnHolds(auth.userId);
  }

  @Post()
  create(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateInventoryHoldDto,
  ) {
    return this.availabilityService.createHold(auth.userId, input);
  }

  @Delete(":id")
  release(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.availabilityService.releaseHold(auth.userId, id);
  }
}
