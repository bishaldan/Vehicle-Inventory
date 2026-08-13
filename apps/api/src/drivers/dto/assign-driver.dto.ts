import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { DriverAssignmentType } from "../../generated/prisma/enums";

export class AssignDriverDto {
  @IsUUID()
  driverId!: string;

  @IsEnum(DriverAssignmentType)
  assignmentType!: DriverAssignmentType;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  notes?: string;
}
