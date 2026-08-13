import { IsUUID } from "class-validator";
import { SearchAvailabilityDto } from "./search-availability.dto";

export class CreateInventoryHoldDto extends SearchAvailabilityDto {
  @IsUUID()
  categoryId!: string;
}
