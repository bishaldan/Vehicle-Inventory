import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { UserRole, UserStatus } from "../../generated/prisma/enums";

const INTERNAL_ROLES = [UserRole.ADMIN, UserRole.STAFF, UserRole.DRIVER];

export class ListInternalUsersQueryDto {
  @IsOptional()
  @IsIn(INTERNAL_ROLES)
  role?: UserRole;

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
