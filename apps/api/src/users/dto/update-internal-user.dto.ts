import { IsEnum, IsIn, IsOptional } from "class-validator";
import { UserRole, UserStatus } from "../../generated/prisma/enums";

const INTERNAL_ROLES = [UserRole.ADMIN, UserRole.STAFF, UserRole.DRIVER];

export class UpdateInternalUserDto {
  @IsOptional()
  @IsIn(INTERNAL_ROLES)
  role?: UserRole;

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}
