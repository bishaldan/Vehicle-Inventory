import { IsNumber, Max, Min } from "class-validator";

export class UpsertCategoryDepositDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000)
  amount!: number;
}
