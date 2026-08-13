import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class RecordOfflinePaymentDto {
  @IsIn(["CASH", "BANK_TRANSFER"])
  method!: "CASH" | "BANK_TRANSFER";

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  reference!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  note?: string;
}
