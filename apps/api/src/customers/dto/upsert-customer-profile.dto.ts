import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { CustomerType } from "../../generated/prisma/enums";

export class UpsertCustomerProfileDto {
  @IsEnum(CustomerType)
  customerType!: CustomerType;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsString()
  @MinLength(7)
  @MaxLength(30)
  phone!: string;

  @IsDateString({ strict: true })
  dateOfBirth!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nationality!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyContactPhone?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  licenceFirstIssuedAt?: string;
}
