-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('NEPALI', 'FOREIGN');

-- CreateEnum
CREATE TYPE "CustomerDocumentType" AS ENUM ('CITIZENSHIP', 'NATIONAL_ID', 'PASSPORT', 'VISA', 'DRIVING_LICENSE', 'INTERNATIONAL_DRIVING_PERMIT');

-- CreateEnum
CREATE TYPE "CustomerDocumentStatus" AS ENUM ('UPLOAD_PENDING', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED');

-- CreateTable
CREATE TABLE "customer_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "customerType" "CustomerType" NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "nationality" TEXT NOT NULL,
    "address" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "licenceFirstIssuedAt" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_documents" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "documentType" "CustomerDocumentType" NOT NULL,
    "identifier" TEXT,
    "issueDate" DATE,
    "expiryDate" DATE,
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" "CustomerDocumentStatus" NOT NULL DEFAULT 'UPLOAD_PENDING',
    "reviewNotes" TEXT,
    "verifiedById" UUID,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_profiles_userId_key" ON "customer_profiles"("userId");

-- CreateIndex
CREATE INDEX "customer_profiles_customerType_idx" ON "customer_profiles"("customerType");

-- CreateIndex
CREATE UNIQUE INDEX "customer_documents_storageKey_key" ON "customer_documents"("storageKey");

-- CreateIndex
CREATE INDEX "customer_documents_userId_documentType_status_idx" ON "customer_documents"("userId", "documentType", "status");

-- CreateIndex
CREATE INDEX "customer_documents_status_createdAt_idx" ON "customer_documents"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "customer_profiles" ADD CONSTRAINT "customer_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_documents" ADD CONSTRAINT "customer_documents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_documents" ADD CONSTRAINT "customer_documents_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
