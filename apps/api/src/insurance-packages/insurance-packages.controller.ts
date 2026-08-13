import { Controller, Get } from "@nestjs/common";
import { Public } from "../auth/public.decorator";
import { InsurancePackagesService } from "./insurance-packages.service";

@Controller("insurance-packages")
@Public()
export class InsurancePackagesController {
  constructor(
    private readonly insurancePackagesService: InsurancePackagesService,
  ) {}

  @Get()
  findPublic() {
    return this.insurancePackagesService.findPublic();
  }
}
