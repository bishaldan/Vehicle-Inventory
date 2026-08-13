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
import { CancellationsService } from "./cancellations.service";
import { RequestCancellationDto } from "./dto/request-cancellation.dto";

@Controller("bookings")
@Roles(UserRole.CUSTOMER)
export class CancellationsController {
  constructor(private readonly cancellations: CancellationsService) {}

  @Get(":bookingId/cancellation-requests")
  findOwn(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
  ) {
    return this.cancellations.findOwn(auth.userId, bookingId);
  }

  @Post(":bookingId/cancellation-requests")
  request(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: RequestCancellationDto,
  ) {
    return this.cancellations.request(
      auth.userId,
      bookingId,
      input,
    );
  }
}
