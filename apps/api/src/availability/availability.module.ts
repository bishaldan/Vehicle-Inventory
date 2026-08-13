import { Module } from "@nestjs/common";
import { AvailabilityController } from "./availability.controller";
import { AvailabilityService } from "./availability.service";
import { InventoryHoldsController } from "./inventory-holds.controller";

@Module({
  controllers: [AvailabilityController, InventoryHoldsController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
