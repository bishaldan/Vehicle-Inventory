import { Test } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import { HealthService } from "./health.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("HealthService", () => {
  it("reports a healthy database connection", async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    const result = await moduleRef.get(HealthService).check();

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("ok");
    expect(result.database).toBe("connected");
  });
});
