import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer from "nodemailer";
import { NotificationStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly mode: string;
  private readonly from: string;
  private readonly transporter;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.mode = config.get<string>("EMAIL_DELIVERY_MODE", "LOG");
    this.from = config.getOrThrow<string>("EMAIL_FROM");
    this.transporter = nodemailer.createTransport({
      host: config.getOrThrow<string>("SMTP_HOST"),
      port: config.get<number>("SMTP_PORT", 1025),
      secure: config.get<boolean>("SMTP_SECURE", false),
    });
  }

  async processPending(limit = 25) {
    const notifications = await this.prisma.notificationOutbox.findMany({
      where: {
        status: { in: [NotificationStatus.PENDING, NotificationStatus.FAILED] },
        scheduledAt: { lte: new Date() },
        attempts: { lt: 5 },
      },
      orderBy: { createdAt: "asc" },
      take: Math.min(limit, 100),
    });
    const results = [];

    for (const notification of notifications) {
      await this.prisma.notificationOutbox.update({
        where: { id: notification.id },
        data: {
          status: NotificationStatus.PROCESSING,
          attempts: { increment: 1 },
        },
      });
      try {
        if (this.mode === "SMTP") {
          await this.transporter.sendMail({
            from: this.from,
            to: notification.recipient,
            subject: notification.subject,
            text: notification.textBody,
            html: notification.htmlBody ?? undefined,
          });
        } else {
          this.logger.log(
            `[email preview] ${notification.recipient}: ${notification.subject}`,
          );
        }
        results.push(
          await this.prisma.notificationOutbox.update({
            where: { id: notification.id },
            data: {
              status: NotificationStatus.SENT,
              sentAt: new Date(),
              lastError: null,
            },
          }),
        );
      } catch (error) {
        results.push(
          await this.prisma.notificationOutbox.update({
            where: { id: notification.id },
            data: {
              status: NotificationStatus.FAILED,
              lastError:
                error instanceof Error
                  ? error.message.slice(0, 1_000)
                  : "Email delivery failed",
            },
          }),
        );
      }
    }
    return results;
  }
}
