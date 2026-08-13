import { IsInt, IsNumber, Max, Min } from "class-validator";

export class UpsertCancellationPolicyDto {
  @IsInt()
  @Min(1)
  fullRefundMinimumHours!: number;

  @IsInt()
  @Min(1)
  partialRefundMinimumHours!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  partialRefundPercentage!: number;
}
