import { Body, Controller, Post } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { AvailabilityService } from "./availability.service";
import { SearchAvailabilityDto } from "./dto/search-availability.dto";

@Controller("availability")
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  @Public()
  @Post("search")
  search(@Body() input: SearchAvailabilityDto) {
    return this.availabilityService.search(input);
  }
}
