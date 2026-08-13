import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { CustomerDocumentStatus } from "../../generated/prisma/enums";

export class ReviewCustomerDocumentDto {
  @IsIn([
    CustomerDocumentStatus.VERIFIED,
    CustomerDocumentStatus.REJECTED,
  ])
  status!: CustomerDocumentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  reviewNotes?: string;
}
