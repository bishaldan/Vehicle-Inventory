import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../generated/prisma/enums";
import { ReportRangeDto } from "./dto/report-range.dto";
import { ReportsService } from "./reports.service";

@Controller("admin/reports")
@Roles(UserRole.ADMIN)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("summary")
  summary(@Query() range: ReportRangeDto) {
    return this.reports.summary(range);
  }

  @Get("audit")
  audit(@Query() range: ReportRangeDto) {
    return this.reports.audit(range);
  }
}
