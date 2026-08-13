import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { VehicleCategoriesService } from "./vehicle-categories.service";

@Controller("vehicle-categories")
@Public()
export class VehicleCategoriesController {
  constructor(
    private readonly vehicleCategoriesService: VehicleCategoriesService,
  ) {}

  @Get()
  findPublic() {
    return this.vehicleCategoriesService.findPublic();
  }
}
