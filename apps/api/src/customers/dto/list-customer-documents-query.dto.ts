import { IsEnum, IsOptional, IsUUID } from "class-validator";
import {
  CustomerDocumentStatus,
  CustomerDocumentType,
} from "../../generated/prisma/enums";

export class ListCustomerDocumentsQueryDto {
  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsEnum(CustomerDocumentType)
  documentType?: CustomerDocumentType;

  @IsOptional()
  @IsEnum(CustomerDocumentStatus)
  status?: CustomerDocumentStatus;
}
