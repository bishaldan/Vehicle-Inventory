import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import { CurrentAuthContext } from "../auth/current-auth.decorator";
import type { CurrentAuth } from "../auth/current-auth.decorator";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { RecordOfflinePaymentDto } from "./dto/record-offline-payment.dto";
import { PaymentsService } from "./payments.service";

@Controller("admin/bookings")
@Roles(UserRole.ADMIN, UserRole.STAFF)
export class AdminPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(":bookingId/offline-payment")
  recordOfflinePayment(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("bookingId", ParseUUIDPipe) bookingId: string,
    @Body() input: RecordOfflinePaymentDto,
  ) {
    return this.payments.recordOfflinePayment(
      auth.userId,
      bookingId,
      input,
    );
  }
}
