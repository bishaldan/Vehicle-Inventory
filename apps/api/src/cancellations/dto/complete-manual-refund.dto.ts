import { IsString, MaxLength, MinLength } from "class-validator";

export class CompleteManualRefundDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  providerReference!: string;
}
