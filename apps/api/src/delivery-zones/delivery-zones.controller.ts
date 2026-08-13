import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { DeliveryZonesService } from "./delivery-zones.service";

@Controller("delivery-zones")
@Public()
export class DeliveryZonesController {
  constructor(private readonly deliveryZonesService: DeliveryZonesService) {}

  @Get()
  findPublic() {
    return this.deliveryZonesService.findPublic();
  }
}
