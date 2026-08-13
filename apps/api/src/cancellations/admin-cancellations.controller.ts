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
import { UserRole } from "../generated/prisma/enums";
import { CancellationsService } from "./cancellations.service";
import { CompleteManualRefundDto } from "./dto/complete-manual-refund.dto";
import { ReviewCancellationDto } from "./dto/review-cancellation.dto";
import { UpsertCancellationPolicyDto } from "./dto/upsert-cancellation-policy.dto";

@Controller("admin")
@Roles(UserRole.ADMIN)
export class AdminCancellationsController {
  constructor(private readonly cancellations: CancellationsService) {}

  @Get("cancellations")
  findAll() {
    return this.cancellations.findAll();
  }

  @Patch("cancellations/:id/review")
  review(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: ReviewCancellationDto,
  ) {
    return this.cancellations.review(auth.userId, id, input);
  }

  @Get("cancellation-policy")
  findPolicy() {
    return this.cancellations.findPolicy();
  }

  @Put("cancellation-policy")
  updatePolicy(
    @CurrentAuthContext() auth: CurrentAuth,
    @Body() input: UpsertCancellationPolicyDto,
  ) {
    return this.cancellations.updatePolicy(auth.userId, input);
  }

  @Get("refunds")
  findRefunds() {
    return this.cancellations.findRefunds();
  }

  @Post("refunds/:id/process")
  processRefund(@Param("id", ParseUUIDPipe) id: string) {
    return this.cancellations.processRefund(id);
  }

  @Patch("refunds/:id/manual-complete")
  completeManualRefund(
    @CurrentAuthContext() auth: CurrentAuth,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() input: CompleteManualRefundDto,
  ) {
    return this.cancellations.completeManualRefund(
      auth.userId,
      id,
      input,
    );
  }
}
