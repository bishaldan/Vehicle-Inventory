import { IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

export class AssignVehicleDto {
  @IsUUID()
  vehicleId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
