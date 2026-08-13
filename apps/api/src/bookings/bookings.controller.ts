import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { BookingsService } from "./bookings.service";
import { CreateBookingDto } from "./dto/create-booking.dto";

@Controller("bookings")
@Roles(UserRole.CUSTOMER)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  findOwn(@CurrentAuthContext() auth: CurrentAuth) {
    return this.bookingsService.findOwn(auth.userId);
  }

  @Get(":id")
  findOwnOne(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.findOwnOne(auth.userId, id);
  }

  @Post()
  create(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: CreateBookingDto,
  ) {
    return this.bookingsService.createFromHold(auth.userId, input);
  }
}
