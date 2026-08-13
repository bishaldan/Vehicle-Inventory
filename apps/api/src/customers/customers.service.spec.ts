import { BadRequestException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  CustomerDocumentStatus,
  CustomerDocumentType,
  CustomerType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { ObjectStorageService } from "../storage/storage.service";
import { CustomersService } from "./customers.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("CustomersService", () => {
  const userId = "9ca156d9-66bf-43cf-a6c4-ef3b06b84384";
  const documentId = "0fe9db61-e9ee-474c-9327-ff3a2e82d193";
  const prisma = {
    customerProfile: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    customerDocument: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const storage = {
    createUploadUrl: jest.fn(),
    head: jest.fn(),
    createDownloadUrl: jest.fn(),
  };
  let service: CustomersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: prisma },
        { provide: ObjectStorageService, useValue: storage },
      ],
    }).compile();

    service = moduleRef.get(CustomersService);
  });

  it("reports an incomplete profile as ineligible", async () => {
    prisma.customerProfile.findUnique.mockResolvedValue(null);
    prisma.customerDocument.findMany.mockResolvedValue([]);

    await expect(service.findProfile(userId)).resolves.toMatchObject({
      eligibility: {
        profileComplete: false,
        chauffeurEligible: false,
        selfDriveEligible: false,
      },
    });
  });

  it("reports a qualified Nepali customer as self-drive eligible", async () => {
    prisma.customerProfile.findUnique.mockResolvedValue({
      customerType: CustomerType.NEPALI,
      dateOfBirth: new Date("1990-01-01"),
      licenceFirstIssuedAt: new Date("2020-01-01"),
    });
    prisma.customerDocument.findMany.mockResolvedValue([
      {
        documentType: CustomerDocumentType.CITIZENSHIP,
        expiryDate: null,
      },
      {
        documentType: CustomerDocumentType.DRIVING_LICENSE,
        expiryDate: new Date("2030-01-01"),
      },
    ]);

    await expect(service.findProfile(userId)).resolves.toMatchObject({
      eligibility: {
        identityVerified: true,
        drivingLicenceVerified: true,
        chauffeurEligible: true,
        selfDriveEligible: true,
      },
    });
  });

  it("rejects completion when object metadata does not match", async () => {
    prisma.customerDocument.findFirst.mockResolvedValue({
      id: documentId,
      userId,
      storageKey: "customer/document",
      sizeBytes: 100,
      mimeType: "application/pdf",
      status: CustomerDocumentStatus.UPLOAD_PENDING,
    });
    storage.head.mockResolvedValue({
      contentLength: 99,
      contentType: "application/pdf",
    });

    await expect(
      service.completeDocumentUpload(userId, documentId),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("requires notes when a document is rejected", async () => {
    prisma.customerDocument.findUnique.mockResolvedValue({
      id: documentId,
      userId,
      documentType: CustomerDocumentType.PASSPORT,
      status: CustomerDocumentStatus.PENDING_REVIEW,
    });

    await expect(
      service.reviewDocument(userId, documentId, {
        status: CustomerDocumentStatus.REJECTED,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
