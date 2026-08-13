import { Controller, Get, Param, ParseUUIDPipe } from "@nestjs/common";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { BookingsService } from "./bookings.service";

@Controller("admin/bookings")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminBookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get()
  findAll() {
    return this.bookingsService.findAll();
  }

  @Get(":id")
  findOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.bookingsService.findOne(id);
  }
}
