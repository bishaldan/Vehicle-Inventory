import {
  IsEmail,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { UserRole } from "../../generated/prisma/enums";

const INTERNAL_ROLES = [UserRole.ADMIN, UserRole.STAFF, UserRole.DRIVER];

export class CreateInternalUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/[a-z]/, { message: "password must contain a lowercase letter" })
  @Matches(/[A-Z]/, { message: "password must contain an uppercase letter" })
  @Matches(/[0-9]/, { message: "password must contain a number" })
  password!: string;

  @IsIn(INTERNAL_ROLES)
  role!: UserRole;
}
