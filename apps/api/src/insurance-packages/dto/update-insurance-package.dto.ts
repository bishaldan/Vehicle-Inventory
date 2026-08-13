import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { InsurancePackageType } from "../../generated/prisma/enums";

export class UpdateInsurancePackageDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z0-9]+(?:_[A-Z0-9]+)*$/)
  @MaxLength(60)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsEnum(InsurancePackageType)
  packageType?: InsurancePackageType;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  coverageSummary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  exclusions?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  displayOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
