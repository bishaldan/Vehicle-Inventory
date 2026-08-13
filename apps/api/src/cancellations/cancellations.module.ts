import { Module } from "@nestjs/common";
import { PaymentsModule } from "../payments/payments.module";
import { AdminCancellationsController } from "./admin-cancellations.controller";
import { CancellationsController } from "./cancellations.controller";
import { CancellationsService } from "./cancellations.service";

@Module({
  imports: [PaymentsModule],
  controllers: [CancellationsController, AdminCancellationsController],
  providers: [CancellationsService],
  exports: [CancellationsService],
})
export class CancellationsModule {}
