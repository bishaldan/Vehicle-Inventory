import { PrismaPg } from "@prisma/adapter-pg";
import { config } from "dotenv";
import { Pool } from "pg";
import { PasswordHasher } from "../auth/password-hasher.service";
import { PrismaClient } from "../generated/prisma/client";
import {
  AgreementStatus,
  BookingStatus,
  Currency,
  CustomerDocumentStatus,
  CustomerDocumentType,
  CustomerType,
  DepositStatus,
  DriverAssignmentStatus,
  DriverAssignmentType,
  DriverAvailability,
  FuelType,
  InspectionType,
  InsurancePackageType,
  InventoryHoldStatus,
  PaymentProvider,
  PaymentStatus,
  RentalServiceType,
  Transmission,
  UserRole,
  UserStatus,
  VehicleAssignmentStatus,
  VehicleStatus,
} from "../generated/prisma/enums";

config({ path: "../../.env" });

const DEMO_PASSWORD = "DemoRental123!";
const DAY = 86_400_000;

async function seedDemoData() {
  const databaseUrl = required("DATABASE_URL");
  const pool = new Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const passwordHash = await new PasswordHasher().hash(DEMO_PASSWORD);
    const now = new Date();
    const admin = await prisma.user.findFirst({
      where: { role: UserRole.ADMIN, status: UserStatus.ACTIVE },
      orderBy: { createdAt: "asc" },
    });
    if (!admin) {
      throw new Error("Run npm run admin:bootstrap before seeding demo data");
    }

    const categories = await seedCategories(prisma);
    const vehicles = await seedVehicles(prisma, categories);
    const zones = await seedPricingAndPolicies(prisma);
    const people = await seedPeople(prisma, passwordHash, admin.id);
    await seedBookings(prisma, {
      adminId: admin.id,
      categories,
      vehicles,
      zones,
      people,
      now,
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "DEMO_DATA_SEEDED",
        entityType: "System",
        metadata: {
          categories: Object.keys(categories).length,
          vehicles: Object.keys(vehicles).length,
          demoPassword: "Configured separately",
        },
      },
    });

    process.stdout.write(
      [
        "Demo rental data is ready.",
        `Customer: anisha.shrestha@demo.ujwal.local`,
        `Staff: operations@demo.ujwal.local`,
        `Driver: driver.ramesh@demo.ujwal.local`,
        `Shared demo password: ${DEMO_PASSWORD}`,
      ].join("\n") + "\n",
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

async function seedCategories(prisma: PrismaClient) {
  const definitions = [
    {
      key: "sedan",
      name: "City Sedan",
      slug: "city-sedan",
      description:
        "Comfortable automatic sedans for Kathmandu, Pokhara, and highway journeys.",
      passengerCapacity: 5,
      luggageCapacity: 3,
      displayOrder: 10,
      npr: [6000, 38000, 145000],
      usd: [52, 325, 1240],
      depositNpr: 30000,
      depositUsd: 250,
    },
    {
      key: "suv",
      name: "Adventure SUV",
      slug: "adventure-suv",
      description:
        "High-clearance SUVs such as the Hyundai Creta and Mahindra Scorpio-N, suited to families, luggage, hill roads, and longer Nepal itineraries.",
      passengerCapacity: 7,
      luggageCapacity: 5,
      displayOrder: 20,
      npr: [9500, 61000, 235000],
      usd: [80, 510, 1980],
      depositNpr: 50000,
      depositUsd: 420,
    },
    {
      key: "ev",
      name: "Electric Compact",
      slug: "electric-compact",
      description:
        "Modern electric crossovers such as the BYD Atto 3 and Tata Nexon EV, supplied at a recorded battery level with an 80% checkout target.",
      passengerCapacity: 5,
      luggageCapacity: 3,
      displayOrder: 30,
      npr: [7500, 47000, 180000],
      usd: [63, 395, 1515],
      depositNpr: 40000,
      depositUsd: 335,
    },
    {
      key: "van",
      name: "Tourist Van",
      slug: "tourist-van",
      description:
        "Spacious tourist vans for groups, airport transfers, and multi-day chauffeur trips.",
      passengerCapacity: 12,
      luggageCapacity: 10,
      displayOrder: 40,
      npr: [13000, 84000, 320000],
      usd: [110, 705, 2690],
      depositNpr: 70000,
      depositUsd: 590,
    },
  ];
  const result: Record<string, { id: string; name: string }> = {};

  for (const definition of definitions) {
    const category = await prisma.vehicleCategory.upsert({
      where: { slug: definition.slug },
      create: {
        name: definition.name,
        slug: definition.slug,
        description: definition.description,
        passengerCapacity: definition.passengerCapacity,
        luggageCapacity: definition.luggageCapacity,
        displayOrder: definition.displayOrder,
      },
      update: {
        name: definition.name,
        description: definition.description,
        passengerCapacity: definition.passengerCapacity,
        luggageCapacity: definition.luggageCapacity,
        displayOrder: definition.displayOrder,
        isActive: true,
      },
    });
    result[definition.key] = category;

    for (const currency of [Currency.NPR, Currency.USD]) {
      const rates = currency === Currency.NPR ? definition.npr : definition.usd;
      for (const serviceType of [
        RentalServiceType.SELF_DRIVE,
        RentalServiceType.CHAUFFEUR,
      ]) {
        await prisma.vehicleCategoryRate.upsert({
          where: {
            categoryId_serviceType_currency: {
              categoryId: category.id,
              serviceType,
              currency,
            },
          },
          create: {
            categoryId: category.id,
            serviceType,
            currency,
            dailyRate: rates[0],
            weeklyRate: rates[1],
            monthlyRate: rates[2],
          },
          update: {
            dailyRate: rates[0],
            weeklyRate: rates[1],
            monthlyRate: rates[2],
          },
        });
      }
      await prisma.vehicleCategoryDeposit.upsert({
        where: {
          categoryId_currency: { categoryId: category.id, currency },
        },
        create: {
          categoryId: category.id,
          currency,
          amount:
            currency === Currency.NPR
              ? definition.depositNpr
              : definition.depositUsd,
        },
        update: {
          amount:
            currency === Currency.NPR
              ? definition.depositNpr
              : definition.depositUsd,
        },
      });
    }
  }
  return result;
}

async function seedVehicles(
  prisma: PrismaClient,
  categories: Record<string, { id: string }>,
) {
  const definitions = [
    ["dzire", "BA 2 CHA 4123", "Suzuki", "Dzire", 2023, "Pearl White", "sedan", FuelType.PETROL, Transmission.AUTOMATIC, 5, 3, 18420, null],
    ["corolla", "BA 3 CHA 7816", "Toyota", "Corolla Altis", 2022, "Silver", "sedan", FuelType.PETROL, Transmission.AUTOMATIC, 5, 3, 29610, null],
    ["creta", "BA 4 CHA 2298", "Hyundai", "Creta", 2024, "Midnight Black", "suv", FuelType.PETROL, Transmission.AUTOMATIC, 5, 4, 11780, null],
    ["scorpio", "BA 2 CHA 9054", "Mahindra", "Scorpio-N", 2023, "Deep Forest", "suv", FuelType.DIESEL, Transmission.AUTOMATIC, 7, 5, 24350, null],
    ["nexon", "BA 1 YA 6621", "Tata", "Nexon EV Max", 2024, "Intensi Teal", "ev", FuelType.ELECTRIC, Transmission.AUTOMATIC, 5, 3, 9360, 40.5],
    ["atto", "BA 1 YA 8835", "BYD", "Atto 3", 2024, "Parkour Red", "ev", FuelType.ELECTRIC, Transmission.AUTOMATIC, 5, 4, 7240, 60.48],
    ["hiace", "BA 3 KHA 1472", "Toyota", "Hiace", 2022, "Luxury Pearl", "van", FuelType.DIESEL, Transmission.MANUAL, 12, 10, 44210, null],
    ["carens", "BA 4 CHA 6039", "Kia", "Carens", 2023, "Imperial Blue", "van", FuelType.PETROL, Transmission.AUTOMATIC, 7, 6, 21600, null],
  ] as const;
  const result: Record<string, { id: string; fuelType: FuelType }> = {};

  for (const item of definitions) {
    const [
      key,
      registrationNumber,
      make,
      model,
      manufactureYear,
      color,
      categoryKey,
      fuelType,
      transmission,
      seatCapacity,
      luggageCapacity,
      odometerKm,
      batteryCapacityKwh,
    ] = item;
    const vehicle = await prisma.vehicle.upsert({
      where: { registrationNumber },
      create: {
        categoryId: categories[categoryKey].id,
        registrationNumber,
        make,
        model,
        manufactureYear,
        color,
        fuelType,
        transmission,
        seatCapacity,
        luggageCapacity,
        odometerKm,
        batteryCapacityKwh,
        notes: "Fictional demo fleet record",
      },
      update: {
        categoryId: categories[categoryKey].id,
        make,
        model,
        manufactureYear,
        color,
        fuelType,
        transmission,
        seatCapacity,
        luggageCapacity,
        odometerKm,
        batteryCapacityKwh,
        notes: "Fictional demo fleet record",
      },
    });
    result[key] = { id: vehicle.id, fuelType: vehicle.fuelType };
  }
  return result;
}

async function seedPricingAndPolicies(prisma: PrismaClient) {
  await prisma.taxConfiguration.upsert({
    where: { code: "RENTAL_TAX" },
    create: { code: "RENTAL_TAX", name: "VAT", percentage: 13, isActive: true },
    update: { name: "VAT", percentage: 13, isActive: true },
  });
  await prisma.cancellationPolicy.upsert({
    where: { code: "DEFAULT" },
    create: {
      code: "DEFAULT",
      fullRefundMinimumHours: 168,
      partialRefundMinimumHours: 48,
      partialRefundPercentage: 75,
    },
    update: {
      fullRefundMinimumHours: 168,
      partialRefundMinimumHours: 48,
      partialRefundPercentage: 75,
    },
  });
  for (const [currency, dailyRate, weeklyRate, monthlyRate, overnightAllowance] of [
    [Currency.NPR, 2000, 12500, 48000, 1500],
    [Currency.USD, 18, 110, 420, 13],
  ] as const) {
    await prisma.chauffeurPricing.upsert({
      where: { currency },
      create: { currency, dailyRate, weeklyRate, monthlyRate, overnightAllowance },
      update: { dailyRate, weeklyRate, monthlyRate, overnightAllowance },
    });
  }

  const zoneDefinitions = [
    ["airport", "Tribhuvan International Airport", "tribhuvan-airport", "TIA arrivals and departures, including nearby airport hotels.", false, 1500, 13],
    ["valley", "Inside Kathmandu Valley", "inside-kathmandu-valley", "Kathmandu, Lalitpur, Bhaktapur, hotels, and customer addresses.", false, 2000, 17],
    ["outside", "Outside standard area", "outside-standard-area", "Locations beyond Kathmandu Valley, finalized with staff before travel.", true, 5000, 42],
  ] as const;
  const zones: Record<string, { id: string }> = {};
  for (const [key, name, slug, coverage, manual, nprFee, usdFee] of zoneDefinitions) {
    const zone = await prisma.deliveryZone.upsert({
      where: { slug },
      create: {
        name,
        slug,
        coverage,
        requiresManualApproval: manual,
        isActive: true,
      },
      update: {
        name,
        coverage,
        requiresManualApproval: manual,
        isActive: true,
      },
    });
    zones[key] = zone;
    for (const [currency, amount] of [
      [Currency.NPR, nprFee],
      [Currency.USD, usdFee],
    ] as const) {
      await prisma.deliveryZoneFee.upsert({
        where: { zoneId_currency: { zoneId: zone.id, currency } },
        create: { zoneId: zone.id, currency, amount },
        update: { amount },
      });
    }
  }

  const basic = await prisma.insurancePackage.upsert({
    where: { code: "BASIC_INCLUDED" },
    create: {
      code: "BASIC_INCLUDED",
      name: "Basic coverage",
      packageType: InsurancePackageType.BASIC_INCLUDED,
      description: "Standard third-party and basic rental coverage included.",
      coverageSummary: "Basic coverage subject to the rental agreement.",
      exclusions: "Tyres, glass, negligent use, traffic offences, and prohibited roads.",
      displayOrder: 10,
    },
    update: { isActive: true },
  });
  const premium = await prisma.insurancePackage.upsert({
    where: { code: "PREMIUM_PROTECTION" },
    create: {
      code: "PREMIUM_PROTECTION",
      name: "Premium protection",
      packageType: InsurancePackageType.OPTIONAL_PROTECTION,
      description: "Reduces eligible damage responsibility for extra confidence.",
      coverageSummary: "Lower excess for eligible accidental body damage.",
      exclusions: "Negligence, offences, unauthorised drivers, tyres, and glass.",
      displayOrder: 20,
    },
    update: { isActive: true },
  });
  for (const packageRecord of [basic, premium]) {
    for (const [currency, daily, weekly, monthly] of [
      [Currency.NPR, packageRecord.id === basic.id ? 1 : 900, packageRecord.id === basic.id ? 1 : 5600, packageRecord.id === basic.id ? 1 : 21000],
      [Currency.USD, packageRecord.id === basic.id ? 1 : 8, packageRecord.id === basic.id ? 1 : 47, packageRecord.id === basic.id ? 1 : 176],
    ] as const) {
      await prisma.insurancePackageRate.upsert({
        where: {
          packageId_currency: { packageId: packageRecord.id, currency },
        },
        create: {
          packageId: packageRecord.id,
          currency,
          dailyRate: daily,
          weeklyRate: weekly,
          monthlyRate: monthly,
        },
        update: { dailyRate: daily, weeklyRate: weekly, monthlyRate: monthly },
      });
    }
  }
  return zones;
}

async function seedPeople(
  prisma: PrismaClient,
  passwordHash: string,
  adminId: string,
) {
  const definitions = [
    ["staff", "operations@demo.ujwal.local", UserRole.STAFF],
    ["driverRamesh", "driver.ramesh@demo.ujwal.local", UserRole.DRIVER],
    ["driverSita", "driver.sita@demo.ujwal.local", UserRole.DRIVER],
    ["anisha", "anisha.shrestha@demo.ujwal.local", UserRole.CUSTOMER],
    ["daniel", "daniel.morgan@demo.ujwal.local", UserRole.CUSTOMER],
    ["prabin", "prabin.gurung@demo.ujwal.local", UserRole.CUSTOMER],
  ] as const;
  const people: Record<string, { id: string; email: string }> = {};
  for (const [key, email, role] of definitions) {
    const user = await prisma.user.upsert({
      where: { email },
      create: {
        email,
        passwordHash,
        role,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
      update: {
        passwordHash,
        role,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    people[key] = user;
  }

  await prisma.driverProfile.upsert({
    where: { userId: people.driverRamesh.id },
    create: {
      userId: people.driverRamesh.id,
      phone: "+977-9801001001",
      licenceNumber: "DL-DEMO-1001",
      availability: DriverAvailability.ON_ASSIGNMENT,
    },
    update: {
      phone: "+977-9801001001",
      licenceNumber: "DL-DEMO-1001",
      availability: DriverAvailability.ON_ASSIGNMENT,
    },
  });
  await prisma.driverProfile.upsert({
    where: { userId: people.driverSita.id },
    create: {
      userId: people.driverSita.id,
      phone: "+977-9801001002",
      licenceNumber: "DL-DEMO-1002",
      availability: DriverAvailability.AVAILABLE,
    },
    update: {
      phone: "+977-9801001002",
      licenceNumber: "DL-DEMO-1002",
      availability: DriverAvailability.AVAILABLE,
    },
  });

  const customerDefinitions = [
    ["anisha", CustomerType.NEPALI, "Anisha", "Shrestha", "+977-9812345678", "Nepal", new Date("1995-04-12"), "Lazimpat, Kathmandu"],
    ["daniel", CustomerType.FOREIGN, "Daniel", "Morgan", "+44-7700-900123", "United Kingdom", new Date("1988-09-21"), "Hotel Yak & Yeti, Kathmandu"],
    ["prabin", CustomerType.NEPALI, "Prabin", "Gurung", "+977-9845123456", "Nepal", new Date("1992-01-18"), "Lakeside, Pokhara"],
  ] as const;
  for (const [key, customerType, firstName, lastName, phone, nationality, dateOfBirth, address] of customerDefinitions) {
    await prisma.customerProfile.upsert({
      where: { userId: people[key].id },
      create: {
        userId: people[key].id,
        customerType,
        firstName,
        lastName,
        phone,
        nationality,
        dateOfBirth,
        address,
        emergencyContactName: "Demo Emergency Contact",
        emergencyContactPhone: "+977-9800000000",
        licenceFirstIssuedAt: new Date("2015-01-01"),
      },
      update: {
        customerType,
        firstName,
        lastName,
        phone,
        nationality,
        dateOfBirth,
        address,
        licenceFirstIssuedAt: new Date("2015-01-01"),
      },
    });
  }

  const documentDefinitions = [
    ["anisha", CustomerDocumentType.CITIZENSHIP, "demo/anisha/citizenship.jpg", "anisha-citizenship-demo.jpg"],
    ["anisha", CustomerDocumentType.DRIVING_LICENSE, "demo/anisha/licence.jpg", "anisha-licence-demo.jpg"],
    ["daniel", CustomerDocumentType.PASSPORT, "demo/daniel/passport.jpg", "daniel-passport-demo.jpg"],
    ["daniel", CustomerDocumentType.VISA, "demo/daniel/visa.jpg", "daniel-visa-demo.jpg"],
    ["daniel", CustomerDocumentType.DRIVING_LICENSE, "demo/daniel/licence.jpg", "daniel-licence-demo.jpg"],
    ["daniel", CustomerDocumentType.INTERNATIONAL_DRIVING_PERMIT, "demo/daniel/idp.jpg", "daniel-idp-demo.jpg"],
    ["prabin", CustomerDocumentType.NATIONAL_ID, "demo/prabin/id.jpg", "prabin-id-demo.jpg"],
    ["prabin", CustomerDocumentType.DRIVING_LICENSE, "demo/prabin/licence.jpg", "prabin-licence-demo.jpg"],
  ] as const;
  for (const [key, documentType, storageKey, originalName] of documentDefinitions) {
    await prisma.customerDocument.upsert({
      where: { storageKey },
      create: {
        userId: people[key].id,
        documentType,
        storageKey,
        originalName,
        mimeType: "image/jpeg",
        sizeBytes: 245000,
        status: CustomerDocumentStatus.VERIFIED,
        verifiedById: adminId,
        verifiedAt: new Date(),
        expiryDate:
          documentType === CustomerDocumentType.PASSPORT ||
          documentType === CustomerDocumentType.VISA ||
          documentType === CustomerDocumentType.DRIVING_LICENSE ||
          documentType === CustomerDocumentType.INTERNATIONAL_DRIVING_PERMIT
            ? new Date("2029-12-31")
            : undefined,
      },
      update: {
        status: CustomerDocumentStatus.VERIFIED,
        verifiedById: adminId,
        verifiedAt: new Date(),
      },
    });
  }
  return people;
}

type SeedContext = {
  adminId: string;
  categories: Record<string, { id: string }>;
  vehicles: Record<string, { id: string; fuelType: FuelType }>;
  zones: Record<string, { id: string }>;
  people: Record<string, { id: string; email: string }>;
  now: Date;
};

async function seedBookings(prisma: PrismaClient, context: SeedContext) {
  const upcomingPickup = new Date(context.now.getTime() + 2 * DAY);
  const upcomingReturn = new Date(context.now.getTime() + 6 * DAY);
  await upsertDemoBooking(prisma, {
    holdId: "10000000-0000-4000-8000-000000000001",
    bookingId: "20000000-0000-4000-8000-000000000001",
    paymentId: "30000000-0000-4000-8000-000000000001",
    reference: "UJR-DEMO-1001",
    userId: context.people.anisha.id,
    categoryId: context.categories.suv.id,
    deliveryZoneId: context.zones.valley.id,
    vehicleId: context.vehicles.creta.id,
    assignedById: context.people.staff.id,
    serviceType: RentalServiceType.SELF_DRIVE,
    currency: Currency.NPR,
    status: BookingStatus.PREPARING,
    pickupAt: upcomingPickup,
    returnAt: upcomingReturn,
    rentalAmount: 38000,
    driverAmount: 0,
    deliveryAmount: 2000,
    taxAmount: 5200,
    securityDeposit: 50000,
    totalAmount: 95200,
    provider: PaymentProvider.ESEWA,
    vehicleAssignmentStatus: VehicleAssignmentStatus.ACTIVE,
  });

  const activePickup = new Date(context.now.getTime() - DAY);
  const activeReturn = new Date(context.now.getTime() + 3 * DAY);
  const active = await upsertDemoBooking(prisma, {
    holdId: "10000000-0000-4000-8000-000000000002",
    bookingId: "20000000-0000-4000-8000-000000000002",
    paymentId: "30000000-0000-4000-8000-000000000002",
    reference: "UJR-DEMO-1002",
    userId: context.people.daniel.id,
    categoryId: context.categories.van.id,
    deliveryZoneId: context.zones.airport.id,
    vehicleId: context.vehicles.hiace.id,
    assignedById: context.people.staff.id,
    serviceType: RentalServiceType.CHAUFFEUR,
    currency: Currency.USD,
    status: BookingStatus.ACTIVE,
    pickupAt: activePickup,
    returnAt: activeReturn,
    rentalAmount: 440,
    driverAmount: 72,
    deliveryAmount: 13,
    taxAmount: 68.25,
    securityDeposit: 0,
    totalAmount: 593.25,
    provider: PaymentProvider.STRIPE,
    vehicleAssignmentStatus: VehicleAssignmentStatus.ACTIVE,
  });
  await prisma.rentalAgreement.upsert({
    where: { bookingId: active.id },
    create: {
      bookingId: active.id,
      status: AgreementStatus.SIGNED,
      termsVersion: "demo-1.0",
      termsSnapshot: "Demo signed rental agreement for chauffeur service in Nepal.",
      customerSignatureName: "Daniel Morgan",
      signatureData: "typed:Daniel Morgan",
      signedAt: activePickup,
      signedIpAddress: "127.0.0.1",
    },
    update: {
      status: AgreementStatus.SIGNED,
      customerSignatureName: "Daniel Morgan",
      signedAt: activePickup,
    },
  });
  await prisma.vehicleInspection.upsert({
    where: {
      bookingId_inspectionType: {
        bookingId: active.id,
        inspectionType: InspectionType.CHECKOUT,
      },
    },
    create: {
      bookingId: active.id,
      vehicleId: context.vehicles.hiace.id,
      completedById: context.people.staff.id,
      inspectionType: InspectionType.CHECKOUT,
      odometerKm: 44210,
      fuelPercentage: 100,
      conditionNotes: "Clean exterior and interior; full fuel tank.",
      evidence: ["demo/inspections/ujr-demo-1002-checkout.jpg"],
      completedAt: activePickup,
    },
    update: {
      odometerKm: 44210,
      fuelPercentage: 100,
      conditionNotes: "Clean exterior and interior; full fuel tank.",
    },
  });
  await prisma.driverAssignment.upsert({
    where: { id: "50000000-0000-4000-8000-000000000002" },
    create: {
      id: "50000000-0000-4000-8000-000000000002",
      bookingId: active.id,
      driverId: context.people.driverRamesh.id,
      assignedById: context.people.staff.id,
      assignmentType: DriverAssignmentType.DELIVERY_AND_CHAUFFEUR,
      status: DriverAssignmentStatus.TRIP_ACTIVE,
      enRouteAt: new Date(activePickup.getTime() - 2 * 3_600_000),
      arrivedAt: new Date(activePickup.getTime() - 45 * 60_000),
      tripStartedAt: activePickup,
      notes: "Four-day Kathmandu and Pokhara chauffeur itinerary.",
    },
    update: {
      status: DriverAssignmentStatus.TRIP_ACTIVE,
      notes: "Four-day Kathmandu and Pokhara chauffeur itinerary.",
    },
  });

  const completedPickup = new Date(context.now.getTime() - 21 * DAY);
  const completedReturn = new Date(context.now.getTime() - 16 * DAY);
  const completed = await upsertDemoBooking(prisma, {
    holdId: "10000000-0000-4000-8000-000000000003",
    bookingId: "20000000-0000-4000-8000-000000000003",
    paymentId: "30000000-0000-4000-8000-000000000003",
    reference: "UJR-DEMO-1003",
    userId: context.people.prabin.id,
    categoryId: context.categories.ev.id,
    vehicleId: context.vehicles.nexon.id,
    assignedById: context.people.staff.id,
    serviceType: RentalServiceType.SELF_DRIVE,
    currency: Currency.NPR,
    status: BookingStatus.COMPLETED,
    pickupAt: completedPickup,
    returnAt: completedReturn,
    rentalAmount: 37500,
    driverAmount: 0,
    deliveryAmount: 0,
    taxAmount: 4875,
    securityDeposit: 40000,
    totalAmount: 82375,
    provider: PaymentProvider.ESEWA,
    vehicleAssignmentStatus: VehicleAssignmentStatus.RELEASED,
  });
  await prisma.depositAccount.upsert({
    where: { bookingId: completed.id },
    create: {
      bookingId: completed.id,
      status: DepositStatus.REFUNDED,
      amount: 40000,
      refundedAmount: 40000,
      currency: Currency.NPR,
    },
    update: { status: DepositStatus.REFUNDED, refundedAmount: 40000 },
  });
  for (const [inspectionType, odometerKm, batteryPercentage, completedAt] of [
    [InspectionType.CHECKOUT, 9360, 92, completedPickup],
    [InspectionType.RETURN, 10145, 88, completedReturn],
  ] as const) {
    await prisma.vehicleInspection.upsert({
      where: {
        bookingId_inspectionType: { bookingId: completed.id, inspectionType },
      },
      create: {
        bookingId: completed.id,
        vehicleId: context.vehicles.nexon.id,
        completedById: context.people.staff.id,
        inspectionType,
        odometerKm,
        batteryPercentage,
        conditionNotes: "Vehicle returned clean with no new damage.",
        evidence: [`demo/inspections/ujr-demo-1003-${inspectionType.toLowerCase()}.jpg`],
        completedAt,
      },
      update: { odometerKm, batteryPercentage },
    });
  }

  await prisma.vehicle.update({
    where: { id: context.vehicles.creta.id },
    data: { status: VehicleStatus.ASSIGNED },
  });
  await prisma.vehicle.update({
    where: { id: context.vehicles.hiace.id },
    data: { status: VehicleStatus.RENTED },
  });
  for (const key of ["dzire", "corolla", "scorpio", "nexon", "atto", "carens"]) {
    await prisma.vehicle.update({
      where: { id: context.vehicles[key].id },
      data: { status: VehicleStatus.AVAILABLE },
    });
  }
}

type DemoBookingInput = {
  holdId: string;
  bookingId: string;
  paymentId: string;
  reference: string;
  userId: string;
  categoryId: string;
  deliveryZoneId?: string;
  vehicleId: string;
  assignedById: string;
  serviceType: RentalServiceType;
  currency: Currency;
  status: BookingStatus;
  pickupAt: Date;
  returnAt: Date;
  rentalAmount: number;
  driverAmount: number;
  deliveryAmount: number;
  taxAmount: number;
  securityDeposit: number;
  totalAmount: number;
  provider: PaymentProvider;
  vehicleAssignmentStatus: VehicleAssignmentStatus;
};

async function upsertDemoBooking(
  prisma: PrismaClient,
  input: DemoBookingInput,
) {
  const pricingSnapshot = {
    demo: true,
    billingUnits: {
      totalDays: Math.ceil((input.returnAt.getTime() - input.pickupAt.getTime()) / DAY),
      months: 0,
      weeks: 0,
      days: Math.ceil((input.returnAt.getTime() - input.pickupAt.getTime()) / DAY),
    },
    categoryRate: { dailyRate: input.rentalAmount },
  };
  const taxableSubtotal =
    input.rentalAmount + input.driverAmount + input.deliveryAmount;
  await prisma.inventoryHold.upsert({
    where: { id: input.holdId },
    create: {
      id: input.holdId,
      userId: input.userId,
      categoryId: input.categoryId,
      deliveryZoneId: input.deliveryZoneId,
      serviceType: input.serviceType,
      currency: input.currency,
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      status: InventoryHoldStatus.CONVERTED,
      rentalAmount: input.rentalAmount,
      driverAmount: input.driverAmount,
      deliveryAmount: input.deliveryAmount,
      taxableSubtotal,
      taxAmount: input.taxAmount,
      securityDeposit: input.securityDeposit,
      totalAmount: input.totalAmount,
      pricingSnapshot,
      expiresAt: new Date(input.pickupAt.getTime() - DAY),
    },
    update: {
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      status: InventoryHoldStatus.CONVERTED,
    },
  });
  const booking = await prisma.booking.upsert({
    where: { reference: input.reference },
    create: {
      id: input.bookingId,
      reference: input.reference,
      userId: input.userId,
      holdId: input.holdId,
      categoryId: input.categoryId,
      deliveryZoneId: input.deliveryZoneId,
      serviceType: input.serviceType,
      currency: input.currency,
      status: input.status,
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      rentalAmount: input.rentalAmount,
      driverAmount: input.driverAmount,
      deliveryAmount: input.deliveryAmount,
      taxableSubtotal,
      taxAmount: input.taxAmount,
      securityDeposit: input.securityDeposit,
      totalAmount: input.totalAmount,
      pricingSnapshot,
      paymentExpiresAt: new Date(input.pickupAt.getTime() - DAY),
      confirmedAt: new Date(input.pickupAt.getTime() - 2 * DAY),
    },
    update: {
      status: input.status,
      pickupAt: input.pickupAt,
      returnAt: input.returnAt,
      rentalAmount: input.rentalAmount,
      driverAmount: input.driverAmount,
      deliveryAmount: input.deliveryAmount,
      taxableSubtotal,
      taxAmount: input.taxAmount,
      securityDeposit: input.securityDeposit,
      totalAmount: input.totalAmount,
      pricingSnapshot,
    },
  });
  await prisma.paymentAttempt.upsert({
    where: { id: input.paymentId },
    create: {
      id: input.paymentId,
      bookingId: booking.id,
      provider: input.provider,
      status: PaymentStatus.SUCCEEDED,
      amount: input.totalAmount,
      currency: input.currency,
      providerReference: `DEMO-${input.reference}`,
      providerPaymentId: `sandbox-${input.reference.toLowerCase()}`,
      paidAt: new Date(input.pickupAt.getTime() - 2 * DAY),
      providerPayload: { demo: true, verified: true },
    },
    update: {
      status: PaymentStatus.SUCCEEDED,
      amount: input.totalAmount,
      paidAt: new Date(input.pickupAt.getTime() - 2 * DAY),
    },
  });
  await prisma.vehicleAssignment.upsert({
    where: {
      id: input.bookingId.replace("20000000", "40000000"),
    },
    create: {
      id: input.bookingId.replace("20000000", "40000000"),
      bookingId: booking.id,
      vehicleId: input.vehicleId,
      assignedById: input.assignedById,
      status: input.vehicleAssignmentStatus,
      reason: "Fictional demo assignment",
      releasedAt:
        input.vehicleAssignmentStatus === VehicleAssignmentStatus.RELEASED
          ? input.returnAt
          : undefined,
    },
    update: {
      status: input.vehicleAssignmentStatus,
      releasedAt:
        input.vehicleAssignmentStatus === VehicleAssignmentStatus.RELEASED
          ? input.returnAt
          : null,
    },
  });
  return booking;
}

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

seedDemoData().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`Demo seed failed: ${message}\n`);
  process.exitCode = 1;
});
