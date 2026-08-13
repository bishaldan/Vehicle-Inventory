-- CreateEnum
CREATE TYPE "Currency" AS ENUM ('NPR', 'USD');

-- CreateEnum
CREATE TYPE "RentalServiceType" AS ENUM ('SELF_DRIVE', 'CHAUFFEUR');

-- CreateTable
CREATE TABLE "vehicle_category_rates" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "serviceType" "RentalServiceType" NOT NULL,
    "currency" "Currency" NOT NULL,
    "dailyRate" DECIMAL(12,2) NOT NULL,
    "weeklyRate" DECIMAL(12,2) NOT NULL,
    "monthlyRate" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_category_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chauffeur_pricing" (
    "id" UUID NOT NULL,
    "currency" "Currency" NOT NULL,
    "dailyRate" DECIMAL(12,2) NOT NULL,
    "weeklyRate" DECIMAL(12,2) NOT NULL,
    "monthlyRate" DECIMAL(12,2) NOT NULL,
    "overnightAllowance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chauffeur_pricing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicle_category_rates_serviceType_currency_idx" ON "vehicle_category_rates"("serviceType", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_category_rates_categoryId_serviceType_currency_key" ON "vehicle_category_rates"("categoryId", "serviceType", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "chauffeur_pricing_currency_key" ON "chauffeur_pricing"("currency");

-- AddForeignKey
ALTER TABLE "vehicle_category_rates" ADD CONSTRAINT "vehicle_category_rates_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "vehicle_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
