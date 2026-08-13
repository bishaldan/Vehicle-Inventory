import {
  Equals,
  IsBoolean,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class SignAgreementDto {
  @IsBoolean()
  @Equals(true)
  accepted!: true;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  signatureName!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(100_000)
  signatureData!: string;
}
