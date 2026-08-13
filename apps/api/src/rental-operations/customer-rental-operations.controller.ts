import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { SignAgreementDto } from "./dto/sign-agreement.dto";
import { RentalOperationsService } from "./rental-operations.service";

@Controller("bookings")
@Roles(UserRole.CUSTOMER)
export class CustomerRentalOperationsController {
  constructor(private readonly operations: RentalOperationsService) {}

  @Get(":bookingId/agreement")
  findAgreement(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
  ) {
    return this.operations.findCustomerAgreement(auth.userId, bookingId);
  }

  @Post(":bookingId/agreement/sign")
  signAgreement(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: SignAgreementDto,
    @Ip() ipAddress: string,
  ) {
    return this.operations.signAgreement(
      auth.userId,
      bookingId,
      input,
      ipAddress,
    );
  }
}
