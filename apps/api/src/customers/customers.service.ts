import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  CustomerDocumentStatus,
  CustomerDocumentType,
  CustomerType,
  RentalServiceType,
} from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { ObjectStorageService } from "../storage/storage.service";
import { CreateDocumentUploadDto } from "./dto/create-document-upload.dto";
import { ListCustomerDocumentsQueryDto } from "./dto/list-customer-documents-query.dto";
import { ReviewCustomerDocumentDto } from "./dto/review-customer-document.dto";
import { UpsertCustomerProfileDto } from "./dto/upsert-customer-profile.dto";

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
  ) {}

  async findProfile(userId: string) {
    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId },
    });
    const verifiedDocuments = await this.prisma.customerDocument.findMany({
      where: {
        userId,
        status: CustomerDocumentStatus.VERIFIED,
      },
      select: { documentType: true, expiryDate: true },
    });

    return {
      profile,
      eligibility: calculateEligibility(profile, verifiedDocuments),
    };
  }

  async assertRentalEligibility(
    userId: string,
    serviceType: RentalServiceType,
  ) {
    const result = await this.findProfile(userId);
    const eligible =
      serviceType === RentalServiceType.SELF_DRIVE
        ? result.eligibility.selfDriveEligible
        : result.eligibility.chauffeurEligible;

    if (!eligible) {
      throw new BadRequestException({
        message: "Customer verification requirements are not complete",
        reasons: result.eligibility.reasons,
      });
    }

    return result;
  }

  async upsertProfile(userId: string, input: UpsertCustomerProfileDto) {
    const dateOfBirth = parsePastDate(input.dateOfBirth, "dateOfBirth");
    const licenceFirstIssuedAt = input.licenceFirstIssuedAt
      ? parsePastDate(input.licenceFirstIssuedAt, "licenceFirstIssuedAt")
      : undefined;

    if (licenceFirstIssuedAt && licenceFirstIssuedAt < dateOfBirth) {
      throw new BadRequestException(
        "Licence issue date cannot be before date of birth",
      );
    }

    const data = {
      customerType: input.customerType,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      phone: input.phone.trim(),
      dateOfBirth,
      nationality: input.nationality.trim(),
      address: input.address?.trim(),
      emergencyContactName: input.emergencyContactName?.trim(),
      emergencyContactPhone: input.emergencyContactPhone?.trim(),
      licenceFirstIssuedAt,
    };

    return this.prisma.customerProfile.upsert({
      where: { userId },
      create: {
        userId,
        ...data,
      },
      update: data,
    });
  }

  findOwnDocuments(userId: string) {
    return this.prisma.customerDocument.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });
  }

  async createDocumentUpload(
    userId: string,
    input: CreateDocumentUploadDto,
  ) {
    validateDocumentDates(input);
    const id = randomUUID();
    const originalName = safeOriginalName(input.originalName);
    const storageKey = `customers/${userId}/documents/${id}/${originalName}`;
    const document = await this.prisma.customerDocument.create({
      data: {
        id,
        userId,
        documentType: input.documentType,
        identifier: input.identifier?.trim(),
        issueDate: input.issueDate ? new Date(input.issueDate) : undefined,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : undefined,
        storageKey,
        originalName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
      },
    });

    try {
      return {
        document,
        upload: await this.storage.createUploadUrl({
          key: storageKey,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          documentId: id,
        }),
      };
    } catch (error) {
      await this.prisma.customerDocument.delete({ where: { id } });
      throw error;
    }
  }

  async completeDocumentUpload(userId: string, id: string) {
    const document = await this.findOwnedDocument(userId, id);

    if (document.status !== CustomerDocumentStatus.UPLOAD_PENDING) {
      throw new BadRequestException("Document upload is already completed");
    }

    const object = await this.storage.head(document.storageKey);

    if (
      object.contentLength !== document.sizeBytes ||
      object.contentType !== document.mimeType
    ) {
      throw new BadRequestException(
        "Uploaded file does not match the declared file metadata",
      );
    }

    return this.prisma.customerDocument.update({
      where: { id },
      data: {
        status: CustomerDocumentStatus.PENDING_REVIEW,
      },
    });
  }

  async createOwnDownloadUrl(userId: string, id: string) {
    const document = await this.findOwnedDocument(userId, id);

    if (document.status === CustomerDocumentStatus.UPLOAD_PENDING) {
      throw new BadRequestException("Document upload is not complete");
    }

    return this.storage.createDownloadUrl(
      document.storageKey,
      document.originalName,
    );
  }

  findDocumentsForReview(query: ListCustomerDocumentsQueryDto) {
    return this.prisma.customerDocument.findMany({
      where: {
        userId: query.userId,
        documentType: query.documentType,
        status: query.status,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            customerProfile: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async createReviewDownloadUrl(id: string) {
    const document = await this.findDocument(id);

    if (document.status === CustomerDocumentStatus.UPLOAD_PENDING) {
      throw new BadRequestException("Document upload is not complete");
    }

    return this.storage.createDownloadUrl(
      document.storageKey,
      document.originalName,
    );
  }

  async reviewDocument(
    actorId: string,
    id: string,
    input: ReviewCustomerDocumentDto,
  ) {
    const document = await this.findDocument(id);

    if (document.status === CustomerDocumentStatus.UPLOAD_PENDING) {
      throw new BadRequestException("Document upload is not complete");
    }

    if (
      input.status === CustomerDocumentStatus.REJECTED &&
      !input.reviewNotes?.trim()
    ) {
      throw new BadRequestException(
        "Review notes are required when rejecting a document",
      );
    }

    const verified = input.status === CustomerDocumentStatus.VERIFIED;
    const [updated] = await this.prisma.$transaction([
      this.prisma.customerDocument.update({
        where: { id },
        data: {
          status: input.status,
          reviewNotes: input.reviewNotes?.trim(),
          verifiedById: actorId,
          verifiedAt: verified ? new Date() : null,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: verified
            ? "CUSTOMER_DOCUMENT_VERIFIED"
            : "CUSTOMER_DOCUMENT_REJECTED",
          entityType: "CustomerDocument",
          entityId: id,
          metadata: {
            userId: document.userId,
            documentType: document.documentType,
          },
        },
      }),
    ]);

    return updated;
  }

  private async findOwnedDocument(userId: string, id: string) {
    const document = await this.prisma.customerDocument.findFirst({
      where: { id, userId },
    });

    if (!document) {
      throw new NotFoundException("Customer document not found");
    }

    return document;
  }

  private async findDocument(id: string) {
    const document = await this.prisma.customerDocument.findUnique({
      where: { id },
    });

    if (!document) {
      throw new NotFoundException("Customer document not found");
    }

    return document;
  }
}

function calculateEligibility(
  profile: {
    customerType: CustomerType;
    dateOfBirth: Date;
    licenceFirstIssuedAt: Date | null;
  } | null,
  documents: {
    documentType: CustomerDocumentType;
    expiryDate: Date | null;
  }[],
) {
  if (!profile) {
    return {
      profileComplete: false,
      chauffeurEligible: false,
      selfDriveEligible: false,
      reasons: ["Customer profile is required"],
    };
  }

  const currentDocuments = new Set(
    documents
      .filter(
        (document) =>
          !document.expiryDate || document.expiryDate.getTime() > Date.now(),
      )
      .map((document) => document.documentType),
  );
  const identityVerified =
    profile.customerType === CustomerType.NEPALI
      ? currentDocuments.has(CustomerDocumentType.CITIZENSHIP) ||
        currentDocuments.has(CustomerDocumentType.NATIONAL_ID)
      : currentDocuments.has(CustomerDocumentType.PASSPORT) &&
        currentDocuments.has(CustomerDocumentType.VISA);
  const drivingLicenceVerified = currentDocuments.has(
    CustomerDocumentType.DRIVING_LICENSE,
  );
  const ageEligible = yearsSince(profile.dateOfBirth) >= 21;
  const experienceEligible =
    profile.licenceFirstIssuedAt !== null &&
    yearsSince(profile.licenceFirstIssuedAt) >= 1;
  const reasons: string[] = [];

  if (!identityVerified) reasons.push("Required identity documents are not verified");
  if (!drivingLicenceVerified) reasons.push("Driving licence is not verified");
  if (!ageEligible) reasons.push("Minimum self-drive age is 21");
  if (!experienceEligible) reasons.push("One year of driving experience is required");

  return {
    profileComplete: true,
    identityVerified,
    drivingLicenceVerified,
    internationalDrivingPermitVerified: currentDocuments.has(
      CustomerDocumentType.INTERNATIONAL_DRIVING_PERMIT,
    ),
    chauffeurEligible: identityVerified,
    selfDriveEligible:
      identityVerified &&
      drivingLicenceVerified &&
      ageEligible &&
      experienceEligible,
    reasons,
  };
}

function yearsSince(date: Date): number {
  const today = new Date();
  let years = today.getUTCFullYear() - date.getUTCFullYear();
  const beforeAnniversary =
    today.getUTCMonth() < date.getUTCMonth() ||
    (today.getUTCMonth() === date.getUTCMonth() &&
      today.getUTCDate() < date.getUTCDate());

  if (beforeAnniversary) years -= 1;
  return years;
}

function parsePastDate(value: string, field: string): Date {
  const date = new Date(value);

  if (date.getTime() > Date.now()) {
    throw new BadRequestException(`${field} cannot be in the future`);
  }

  return date;
}

function validateDocumentDates(input: CreateDocumentUploadDto) {
  if (
    input.issueDate &&
    input.expiryDate &&
    new Date(input.expiryDate) <= new Date(input.issueDate)
  ) {
    throw new BadRequestException("Document expiry must be after issue date");
  }
}

function safeOriginalName(value: string): string {
  const sanitized = value
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");

  if (!sanitized) {
    throw new BadRequestException("Invalid document file name");
  }

  return sanitized;
}
