import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class CreateInspectionDto {
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  odometerKm!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  fuelPercentage?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPercentage?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  conditionNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  energyExceptionReason?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(1_000, { each: true })
  evidence!: string[];
}
