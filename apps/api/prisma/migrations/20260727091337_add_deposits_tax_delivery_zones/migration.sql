-- CreateTable
CREATE TABLE "vehicle_category_deposits" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "currency" "Currency" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_category_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_configurations" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "percentage" DECIMAL(5,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "coverage" TEXT,
    "requiresManualApproval" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_zone_fees" (
    "id" UUID NOT NULL,
    "zoneId" UUID NOT NULL,
    "currency" "Currency" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_zone_fees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicle_category_deposits_currency_idx" ON "vehicle_category_deposits"("currency");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_category_deposits_categoryId_currency_key" ON "vehicle_category_deposits"("categoryId", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "tax_configurations_code_key" ON "tax_configurations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zones_slug_key" ON "delivery_zones"("slug");

-- CreateIndex
CREATE INDEX "delivery_zones_isActive_displayOrder_idx" ON "delivery_zones"("isActive", "displayOrder");

-- CreateIndex
CREATE INDEX "delivery_zone_fees_currency_idx" ON "delivery_zone_fees"("currency");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_zone_fees_zoneId_currency_key" ON "delivery_zone_fees"("zoneId", "currency");

-- AddForeignKey
ALTER TABLE "vehicle_category_deposits" ADD CONSTRAINT "vehicle_category_deposits_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "vehicle_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_zone_fees" ADD CONSTRAINT "delivery_zone_fees_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "delivery_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
