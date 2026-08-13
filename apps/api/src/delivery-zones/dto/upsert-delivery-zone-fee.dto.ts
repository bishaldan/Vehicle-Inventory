import { IsNumber, Max, Min } from "class-validator";

export class UpsertDeliveryZoneFeeDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000)
  amount!: number;
}
