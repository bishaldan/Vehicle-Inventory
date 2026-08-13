import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { PricingService } from "./pricing.service";

@Controller("pricing")
@Public()
export class PublicPricingController {
  constructor(private readonly pricingService: PricingService) {}

  @Get("chauffeur")
  findChauffeurPricing() {
    return this.pricingService.findChauffeurPricing();
  }

  @Get("tax")
  findTax() {
    return this.pricingService.findPublicTax();
  }
}
