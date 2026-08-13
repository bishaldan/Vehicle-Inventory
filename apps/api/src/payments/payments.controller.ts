import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { RawBodyRequest } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { Public } from "../auth/public.decorator";
import { PaymentsService } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  private readonly webUrl: string;

  constructor(
    private readonly payments: PaymentsService,
    config: ConfigService,
  ) {
    this.webUrl = config.getOrThrow<string>("WEB_URL");
  }

  @Public()
  @Post("stripe/webhook")
  stripeWebhook(
    @Req() request: RawBodyRequest<Request>,
    @Headers("stripe-signature") signature?: string,
  ) {
    if (!request.rawBody || !signature) {
      throw new BadRequestException(
        "Stripe webhook body or signature is missing",
      );
    }
    return this.payments.handleStripeWebhook(request.rawBody, signature);
  }

  @Public()
  @Get("esewa/success")
  async esewaSuccess(
    @Query("paymentAttemptId") paymentAttemptId: string,
    @Query("data") data: string,
    @Res() response: Response,
  ) {
    const bookingId = await this.payments.handleEsewaSuccess(
      paymentAttemptId,
      data,
    );
    response.redirect(
      `${this.webUrl}/bookings/${bookingId}/payment-success`,
    );
  }

  @Public()
  @Get("esewa/failure")
  async esewaFailure(
    @Query("paymentAttemptId") paymentAttemptId: string,
    @Res() response: Response,
  ) {
    const bookingId =
      await this.payments.handleEsewaFailure(paymentAttemptId);
    response.redirect(
      `${this.webUrl}/bookings/${bookingId ?? ""}/payment-cancelled`,
    );
  }
}
