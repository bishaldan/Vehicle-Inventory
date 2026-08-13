import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  FuelType,
  Transmission,
  VehicleStatus,
} from "../../generated/prisma/enums";

export class CreateVehicleDto {
  @IsUUID()
  categoryId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(32)
  registrationNumber!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-HJ-NPR-Z0-9]{17}$/i, {
    message: "vin must be a valid 17-character vehicle identification number",
  })
  vin?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  make!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  model!: string;

  @IsInt()
  @Min(1950)
  @Max(new Date().getFullYear() + 1)
  manufactureYear!: number;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  color!: string;

  @IsEnum(FuelType)
  fuelType!: FuelType;

  @IsEnum(Transmission)
  transmission!: Transmission;

  @IsInt()
  @Min(1)
  @Max(100)
  seatCapacity!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  luggageCapacity?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  odometerKm?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(500)
  batteryCapacityKwh?: number;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  notes?: string;
}
