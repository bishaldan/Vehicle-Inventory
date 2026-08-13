-- CreateEnum
CREATE TYPE "InventoryHoldStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'RELEASED', 'EXPIRED');

-- CreateTable
CREATE TABLE "inventory_holds" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "deliveryZoneId" UUID,
    "insurancePackageId" UUID,
    "serviceType" "RentalServiceType" NOT NULL,
    "currency" "Currency" NOT NULL,
    "pickupAt" TIMESTAMP(3) NOT NULL,
    "returnAt" TIMESTAMP(3) NOT NULL,
    "driverOvernightStays" INTEGER NOT NULL DEFAULT 0,
    "status" "InventoryHoldStatus" NOT NULL DEFAULT 'ACTIVE',
    "rentalAmount" DECIMAL(12,2) NOT NULL,
    "driverAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "overnightAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deliveryAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "protectionAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxableSubtotal" DECIMAL(12,2) NOT NULL,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "securityDeposit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "pricingSnapshot" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_holds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inventory_holds_categoryId_status_pickupAt_returnAt_expires_idx" ON "inventory_holds"("categoryId", "status", "pickupAt", "returnAt", "expiresAt");

-- CreateIndex
CREATE INDEX "inventory_holds_userId_status_expiresAt_idx" ON "inventory_holds"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "inventory_holds_expiresAt_status_idx" ON "inventory_holds"("expiresAt", "status");

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "vehicle_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_deliveryZoneId_fkey" FOREIGN KEY ("deliveryZoneId") REFERENCES "delivery_zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_holds" ADD CONSTRAINT "inventory_holds_insurancePackageId_fkey" FOREIGN KEY ("insurancePackageId") REFERENCES "insurance_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
