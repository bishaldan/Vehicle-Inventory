import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from "class-validator";
import { Currency, RentalServiceType } from "../../generated/prisma/enums";

export class SearchAvailabilityDto {
  @IsDateString({ strict: true })
  pickupAt!: string;

  @IsDateString({ strict: true })
  returnAt!: string;

  @IsEnum(RentalServiceType)
  serviceType!: RentalServiceType;

  @IsEnum(Currency)
  currency!: Currency;

  @IsOptional()
  @IsUUID()
  deliveryZoneId?: string;

  @IsOptional()
  @IsUUID()
  insurancePackageId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  driverOvernightStays?: number;
}
