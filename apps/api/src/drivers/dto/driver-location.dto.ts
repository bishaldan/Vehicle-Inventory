import { IsDateString, IsNumber, IsOptional, Max, Min } from "class-validator";

export class DriverLocationDto {
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude!: number;

  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  accuracyMetres?: number;

  @IsDateString({ strict: true })
  recordedAt!: string;
}
