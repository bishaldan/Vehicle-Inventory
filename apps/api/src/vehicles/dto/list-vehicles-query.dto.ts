import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { VehicleStatus } from "../../generated/prisma/enums";

export class ListVehiclesQueryDto {
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsEnum(VehicleStatus)
  status?: VehicleStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
