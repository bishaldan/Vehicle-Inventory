import { Module } from "@nestjs/common";
import { AdminPricingController } from "./admin-pricing.controller";
import { PricingService } from "./pricing.service";
import { PublicPricingController } from "./public-pricing.controller";

@Module({
  controllers: [PublicPricingController, AdminPricingController],
  providers: [PricingService],
})
export class PricingModule {}
