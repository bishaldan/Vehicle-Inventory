import { BadRequestException, Injectable } from "@nestjs/common";
import {
  CustomerDocumentStatus,
  NoShowRequestStatus,
  PaymentStatus,
  RefundStatus,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { ReportRangeDto } from "./dto/report-range.dto";

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(range: ReportRangeDto) {
    const { from, to } = this.resolveRange(range);
    const paidAt = { gte: from, lte: to };
    const createdAt = { gte: from, lte: to };

    const [
      revenueByCurrency,
      bookingStatus,
      vehicleStatus,
      pendingDocuments,
      pendingRefunds,
      pendingNoShows,
      newCustomers,
    ] = await Promise.all([
      this.prisma.paymentAttempt.groupBy({
        by: ["currency"],
        where: {
          status: {
            in: [
              PaymentStatus.SUCCEEDED,
              PaymentStatus.PARTIALLY_REFUNDED,
            ],
          },
          paidAt,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.booking.groupBy({
        by: ["status"],
        where: { createdAt },
        _count: { _all: true },
      }),
      this.prisma.vehicle.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      this.prisma.customerDocument.count({
        where: { status: CustomerDocumentStatus.PENDING_REVIEW },
      }),
      this.prisma.refund.count({
        where: {
          status: { in: [RefundStatus.PENDING, RefundStatus.PROCESSING] },
        },
      }),
      this.prisma.noShowRequest.count({
        where: { status: NoShowRequestStatus.PENDING },
      }),
      this.prisma.customerProfile.count({ where: { createdAt } }),
    ]);

    return {
      range: { from, to },
      revenueByCurrency: revenueByCurrency.map((row) => ({
        currency: row.currency,
        amount: row._sum.amount ?? 0,
        paymentCount: row._count._all,
      })),
      bookingStatus: bookingStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      vehicleStatus: vehicleStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      attention: {
        pendingDocuments,
        pendingRefunds,
        pendingNoShows,
      },
      newCustomers,
    };
  }

  audit(range: ReportRangeDto) {
    const { from, to } = this.resolveRange(range);
    return this.prisma.auditLog.findMany({
      where: { createdAt: { gte: from, lte: to } },
      include: {
        actor: {
          select: { id: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }

  private resolveRange(range: ReportRangeDto) {
    const now = new Date();
    const from = range.from
      ? new Date(range.from)
      : new Date(now.getTime() - 30 * 86_400_000);
    const to = range.to ? new Date(range.to) : now;

    if (from >= to) {
      throw new BadRequestException("Report start must be before report end");
    }
    if (to.getTime() - from.getTime() > 366 * 86_400_000) {
      throw new BadRequestException("Report range cannot exceed 366 days");
    }
    return { from, to };
  }
}
