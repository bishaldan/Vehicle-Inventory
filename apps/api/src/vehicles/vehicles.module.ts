import { Module } from "@nestjs/common";
import { AdminVehiclesController } from "./admin-vehicles.controller";
import { VehiclesService } from "./vehicles.service";

@Module({
  controllers: [AdminVehiclesController],
  providers: [VehiclesService],
})
export class VehiclesModule {}
