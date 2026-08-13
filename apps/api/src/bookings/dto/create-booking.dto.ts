import { IsIn, IsUUID } from "class-validator";
import { PaymentProvider } from "../../generated/prisma/enums";

export class CreateBookingDto {
  @IsUUID()
  holdId!: string;

  @IsIn([PaymentProvider.STRIPE, PaymentProvider.ESEWA])
  paymentProvider!: PaymentProvider;
}
