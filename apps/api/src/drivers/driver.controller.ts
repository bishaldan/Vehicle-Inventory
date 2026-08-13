import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { ContactAttemptDto } from "./dto/contact-attempt.dto";
import { CreateNoShowRequestDto } from "./dto/create-no-show-request.dto";
import { DriverLocationDto } from "./dto/driver-location.dto";
import { UpdateDriverAssignmentStatusDto } from "./dto/update-driver-assignment-status.dto";
import { DriversService } from "./drivers.service";

@Controller("driver/assignments")
@Roles(UserRole.DRIVER)
export class DriverController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  findOwn(@CurrentAuthContext() auth: CurrentAuth) {
    return this.drivers.findOwnAssignments(auth.userId);
  }

  @Patch(":id/status")
  updateStatus(@CurrentAuthContext() auth: CurrentAuth, @Param("id", ParseUUIDPipe) id: string, @Body() input: UpdateDriverAssignmentStatusDto) {
    return this.drivers.updateStatus(auth.userId, id, input.status);
  }

  @Post(":id/locations")
  location(@CurrentAuthContext() auth: CurrentAuth, @Param("id", ParseUUIDPipe) id: string, @Body() input: DriverLocationDto) {
    return this.drivers.recordLocation(auth.userId, id, input);
  }

  @Post(":id/contact-attempts")
  contact(@CurrentAuthContext() auth: CurrentAuth, @Param("id", ParseUUIDPipe) id: string, @Body() input: ContactAttemptDto) {
    return this.drivers.recordContact(auth.userId, id, input);
  }

  @Post(":id/no-show-request")
  noShow(@CurrentAuthContext() auth: CurrentAuth, @Param("id", ParseUUIDPipe) id: string, @Body() input: CreateNoShowRequestDto) {
    return this.drivers.requestNoShow(auth.userId, id, input);
  }
}
