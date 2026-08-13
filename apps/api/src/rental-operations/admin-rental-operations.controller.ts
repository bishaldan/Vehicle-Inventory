import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { InspectionType, UserRole } from "../generated/prisma/enums";
import { AssignVehicleDto } from "./dto/assign-vehicle.dto";
import { CreateInspectionDto } from "./dto/create-inspection.dto";
import { ProposeDepositDeductionDto } from "./dto/propose-deposit-deduction.dto";
import { ReviewDepositDeductionDto } from "./dto/review-deposit-deduction.dto";
import { UpsertAgreementDto } from "./dto/upsert-agreement.dto";
import { RentalOperationsService } from "./rental-operations.service";

@Controller("admin")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminRentalOperationsController {
  constructor(private readonly operations: RentalOperationsService) {}

  @Get("bookings/:bookingId/available-vehicles")
  availableVehicles(
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
  ) {
    return this.operations.findAvailableVehicles(bookingId);
  }

  @Post("bookings/:bookingId/vehicle-assignment")
  assignVehicle(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: AssignVehicleDto,
  ) {
    return this.operations.assignVehicle(
      auth.userId,
      bookingId,
      input,
    );
  }

  @Put("bookings/:bookingId/agreement")
  upsertAgreement(
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: UpsertAgreementDto,
  ) {
    return this.operations.upsertAgreement(bookingId, input);
  }

  @Post("bookings/:bookingId/checkout-inspection")
  checkoutInspection(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: CreateInspectionDto,
  ) {
    return this.operations.createInspection(
      auth.userId,
      bookingId,
      InspectionType.CHECKOUT,
      input,
    );
  }

  @Post("bookings/:bookingId/return-inspection")
  returnInspection(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: CreateInspectionDto,
  ) {
    return this.operations.createInspection(
      auth.userId,
      bookingId,
      InspectionType.RETURN,
      input,
    );
  }

  @Post("bookings/:bookingId/complete-checkout")
  completeCheckout(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
  ) {
    return this.operations.completeCheckout(auth.userId, bookingId);
  }

  @Post("bookings/:bookingId/complete-return")
  completeReturn(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
  ) {
    return this.operations.completeReturn(auth.userId, bookingId);
  }

  @Post("bookings/:bookingId/deposit-deduction")
  proposeDeduction(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: ProposeDepositDeductionDto,
  ) {
    return this.operations.proposeDepositDeduction(
      auth.userId,
      bookingId,
      input,
    );
  }

  @Patch("deposit-deductions/:id/review")
  @Roles(UserRole.ADMIN)
  reviewDeduction(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ReviewDepositDeductionDto,
  ) {
    return this.operations.reviewDepositDeduction(
      auth.userId,
      id,
      input,
    );
  }
}
