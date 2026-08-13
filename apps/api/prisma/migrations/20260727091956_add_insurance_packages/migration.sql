-- CreateEnum
CREATE TYPE "InsurancePackageType" AS ENUM ('BASIC_INCLUDED', 'OPTIONAL_PROTECTION');

-- CreateTable
CREATE TABLE "insurance_packages" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "packageType" "InsurancePackageType" NOT NULL,
    "description" TEXT,
    "coverageSummary" TEXT,
    "exclusions" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "insurance_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "insurance_package_rates" (
    "id" UUID NOT NULL,
    "packageId" UUID NOT NULL,
    "currency" "Currency" NOT NULL,
    "dailyRate" DECIMAL(12,2) NOT NULL,
    "weeklyRate" DECIMAL(12,2) NOT NULL,
    "monthlyRate" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "insurance_package_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "insurance_packages_code_key" ON "insurance_packages"("code");

-- CreateIndex
CREATE INDEX "insurance_packages_isActive_displayOrder_idx" ON "insurance_packages"("isActive", "displayOrder");

-- CreateIndex
CREATE INDEX "insurance_package_rates_currency_idx" ON "insurance_package_rates"("currency");

-- CreateIndex
CREATE UNIQUE INDEX "insurance_package_rates_packageId_currency_key" ON "insurance_package_rates"("packageId", "currency");

-- AddForeignKey
ALTER TABLE "insurance_package_rates" ADD CONSTRAINT "insurance_package_rates_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "insurance_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
