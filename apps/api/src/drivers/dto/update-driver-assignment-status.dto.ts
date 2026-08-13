import { IsEnum } from "class-validator";
import { DriverAssignmentStatus } from "../../generated/prisma/enums";

export class UpdateDriverAssignmentStatusDto {
  @IsEnum(DriverAssignmentStatus)
  status!: DriverAssignmentStatus;
}
