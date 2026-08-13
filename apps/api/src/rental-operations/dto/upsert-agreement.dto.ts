import { IsString, MaxLength, MinLength } from "class-validator";

export class UpsertAgreementDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  termsVersion!: string;

  @IsString()
  @MinLength(100)
  @MaxLength(50_000)
  termsSnapshot!: string;
}
