import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { AssignDriverDto } from "./dto/assign-driver.dto";
import { ReviewNoShowDto } from "./dto/review-no-show.dto";
import { DriversService } from "./drivers.service";

@Controller("admin")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminDriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get("bookings/:bookingId/available-drivers")
  available(@Param("bookingId", ParseUUIDPipe) bookingId: string) {
    return this.drivers.findAvailableDrivers(bookingId);
  }

  @Post("bookings/:bookingId/driver-assignment")
  assign(@CurrentAuthContext() auth: CurrentAuth, @Param("bookingId", ParseUUIDPipe) bookingId: string, @Body() input: AssignDriverDto) {
    return this.drivers.assignDriver(auth.userId, bookingId, input);
  }

  @Get("no-show-requests")
  noShows() {
    return this.drivers.findNoShowRequests();
  }

  @Patch("no-show-requests/:id/review")
  @Roles(UserRole.ADMIN)
  review(@CurrentAuthContext() auth: CurrentAuth, @Param("id", ParseUUIDPipe) id: string, @Body() input: ReviewNoShowDto) {
    return this.drivers.reviewNoShow(auth.userId, id, input);
  }
}
