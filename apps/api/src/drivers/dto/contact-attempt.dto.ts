import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class ContactAttemptDto {
  @IsIn(["PHONE", "WHATSAPP", "SMS", "OTHER"])
  channel!: string;

  @IsString()
  @MaxLength(200)
  outcome!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  notes?: string;
}
