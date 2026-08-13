# Vehicle Rental Inventory Management System

## Product Requirements Document

**Working product name:** Ujwal Rental  
**Document status:** MVP scope approved for planning  
**Primary market:** Nepal  
**Interface language:** English  
**Platform:** Responsive web application  

## 1. Product Summary

Ujwal Rental is a vehicle rental and inventory management platform for foreign
visitors to Nepal and Nepali residents. It combines a public booking website,
a customer account portal, an internal operations dashboard, and a
mobile-friendly driver dashboard.

Customers book a vehicle category rather than a specific vehicle. The business
supports self-drive and chauffeur-driven rentals, vehicle delivery to supported
locations, full online payment, document collection, vehicle handover,
inspection, return, cancellations, refunds, and security-deposit management.

The first release supports one rental office and remains structurally ready for
multiple branches later.

## 2. Product Goals

- Allow local and foreign customers to find and pay for rentals online.
- Support the complete rental lifecycle from availability search to return.
- Prevent category-level overbooking and conflicting vehicle assignments.
- Give staff controlled workflows for bookings, documents, handovers, returns,
  cancellations, refunds, and deposit deductions.
- Give drivers a mobile-friendly workflow for delivery and chauffeur trips.
- Maintain reliable financial and operational audit records.
- Keep pricing, categories, policies, and core business settings configurable.

## 3. User Roles

### 3.1 Customer

- Register using an email address and password.
- Verify their email address.
- Manage their profile and required documents.
- Search availability and book a vehicle category.
- Choose self-drive or chauffeur-driven service.
- Pay online and receive immediate booking confirmation.
- View bookings, receipts, cancellations, refunds, and deposit status.
- Request booking cancellation or rental extension.
- Electronically sign the rental agreement.

### 3.2 Administrator

- Has full application access.
- Manages users, roles, vehicles, categories, prices, policies, and settings.
- Reviews cancellations, no-shows, refunds, and security-deposit deductions.
- Reviews reports and audit logs.
- Manages driver availability and emergency reassignment.
- Uses mandatory two-factor authentication.

### 3.3 Staff

- Manages customers, bookings, documents, vehicle assignments, checkout, and
  return.
- Creates bookings for walk-in, phone, or externally contacted customers.
- Records staff-only offline payments.
- Assigns actual vehicles and available drivers.
- Submits proposed deposit deductions with evidence.
- Cannot independently perform administrator-only approvals.

### 3.4 Driver

- Sees only assigned deliveries and chauffeur trips.
- Views relevant customer, vehicle, pickup, and itinerary details.
- Updates arrival and trip statuses.
- Shares live location only during active assignments.
- Records contact attempts, notes, photos, and incidents.
- Uses the three-hour no-show timer and submits cancellation requests.
- Cannot independently cancel a paid booking.

## 4. Rental Services

### 4.1 Self-Drive

- Customer drives the vehicle.
- Customer must meet configurable age and driving-experience requirements.
- Initial minimum age is 21 years.
- Initial minimum licence-holding period is one year.
- Required identity and driving documents must be uploaded before payment.
- A refundable security deposit is required.
- Checkout and return inspections are mandatory.

### 4.2 Chauffeur-Driven

- The rental company provides a driver.
- Vehicle rental and driver charges are shown as separate price lines.
- Driver fees support daily, weekly, and monthly pricing.
- Multi-day trips can include a configurable driver meal and accommodation
  allowance.
- Customers provide destinations, overnight stops, passenger count, luggage
  details, and special requests.

## 5. Location and Operating Rules

- The business operates 24 hours a day.
- No additional late-night service fee is charged.
- Rentals can begin at the rental office or through vehicle delivery.
- Supported delivery locations include airports, hotels, and customer
  addresses.
- Delivery pricing uses configurable zones, such as airport, inside Kathmandu
  Valley, and outside the standard area.
- Every vehicle must be returned to the designated rental office.
- The MVP supports one office.
- Customers must book at least three hours before scheduled pickup. This value
  is configurable.
- A configurable three-hour preparation buffer follows every return.

## 6. Vehicle Inventory

### 6.1 Configurable Categories

Administrators can create, rename, activate, or deactivate vehicle categories.
Examples include hatchback, sedan, SUV/jeep, EV, van/minibus, motorcycle,
luxury vehicle, and tourist vehicle.

Customers book a category, not an individual vehicle. Public category pages may
show example photos and typical features without promising a specific vehicle.

### 6.2 Individual Vehicle Records

Each vehicle should support:

- Registration or plate number
- VIN or chassis number
- Make, model, manufacture year, and colour
- Vehicle category
- Fuel or energy type
- Transmission
- Seat and luggage capacity
- Odometer reading
- Fuel-tank or EV battery information
- Photos and documents
- Insurance and registration expiry information
- Current operational status
- Internal notes

### 6.3 Vehicle Statuses

- Available
- Reserved by category inventory
- Assigned
- Preparing
- Out for delivery
- Rented
- Return inspection
- Unavailable
- Under maintenance
- Inactive

The system updates statuses automatically where possible. Staff may manually
mark a vehicle unavailable with a reason and expected return date.

### 6.4 Vehicle Assignment

- A confirmed category booking reduces category availability.
- Staff manually selects the actual eligible vehicle before handover.
- Staff considers condition, location, preparation status, and fuel or charge.
- Vehicle assignment must not overlap another booking or preparation buffer.
- Assigned vehicle details are emailed to the customer.

If the booked category becomes operationally unavailable, staff contacts the
customer using an external channel such as phone, WhatsApp, or email. Staff and
the customer agree on an upgrade, downgrade, alternative date, or cancellation.
The agreed outcome and notes are recorded in the system. Substitution is never
automatic.

## 7. Pricing

### 7.1 Rental Periods

- Daily
- Weekly
- Monthly

Hourly rentals are not included.

### 7.2 Mileage

- Rentals include unlimited kilometres.
- Starting and ending odometer readings are still recorded for vehicle history
  and operational tracking.

### 7.3 Fuel and Charging

- Combustion vehicles use a full-to-full fuel policy.
- EV checkout battery percentage is recorded and should normally be at least
  80%.
- EVs should be returned at approximately the recorded checkout charge level.
- Refuelling or recharging shortage fees are configurable.
- Checkout and return evidence includes readings and photos.

### 7.4 Price Breakdown

Where applicable, checkout displays:

- Base vehicle-category rental charge
- Driver charge
- Driver overnight allowance
- Delivery-zone fee
- Optional protection package
- Configurable tax shown separately
- Refundable self-drive security deposit
- Final payable amount

There is no night-service fee, mileage fee, booking-change fee, or rental-extras
catalogue in the MVP.

### 7.5 Currency

- Foreign customers pay in USD.
- Nepali customers pay in NPR.
- Administrators maintain controlled pricing for both currencies.
- Refunds use the original payment method and currency where supported.

## 8. Payments

### 8.1 Online Payments

- Stripe test mode is used for international USD card payments during
  development.
- eSewa sandbox is used for NPR payments during development.
- The production provider and credentials will be configured later.
- A provider abstraction must avoid embedding gateway-specific rules throughout
  the booking domain.
- Payment webhooks must be authenticated and processed idempotently.
- A booking is confirmed only after verified successful full payment.
- Failed or expired payment attempts must not consume inventory indefinitely.

### 8.2 Staff-Only Offline Payments

- Offline payment controls are not visible to customers.
- Staff may record cash or bank-transfer payments for staff-created bookings.
- Payment method, reference, note, amount, currency, receiver, and timestamp are
  recorded.
- The system generates a receipt and audit event.
- Offline refunds are recorded manually with supporting information.

## 9. Customer Identity and Documents

Documents must be uploaded before payment, especially for self-drive bookings.
Required document types remain configurable.

Initial requirements:

- Nepali self-drive customer: citizenship or national ID and driving licence
- Foreign self-drive customer: passport, visa details, home-country driving
  licence, and international driving permit where required
- Chauffeur customer: citizenship/national ID or passport
- Optional emergency contact
- Document image, identifier, issue information, and expiry date as applicable

Payment confirms the booking immediately, but staff must verify required
documents before handover. Invalid documents may result in cancellation under
the applicable policy.

Sensitive documents require access control, protected storage, and auditable
access.

## 10. Booking Experience

### 10.1 Homepage

- Rental dates and times
- Self-drive or chauffeur selection
- Office pickup or delivery selection
- Vehicle-category search
- Featured categories
- Explanation of the rental process
- Requirements for Nepali and foreign customers
- Insurance and cancellation summary
- Rental-office return information

### 10.2 Customer Booking Flow

1. Enter rental dates, times, service type, and delivery details.
2. View available categories and prices.
3. Select a vehicle category.
4. Enter customer, passenger, and itinerary information.
5. Upload required documents.
6. Review insurance, protection options, and rental terms.
7. Review the complete price breakdown.
8. Pay through Stripe or eSewa.
9. Receive immediate booking confirmation.

There is no unpaid "reserve now, pay later" option.

### 10.3 Booking Statuses

- Pending payment
- Confirmed
- Documents under review
- Ready for assignment
- Vehicle and driver assigned
- Ready for pickup/delivery
- Active
- Return inspection
- Completed
- Cancellation requested
- Cancelled
- No-show review
- No-show
- Refunded

## 11. Booking Changes and Extensions

### 11.1 Changes

- Customers contact staff to change a confirmed booking.
- Customers cannot directly change dates or categories after payment.
- Staff checks availability and recalculates all affected charges.
- Additional amounts are collected when the new total is higher.
- A partial refund is recorded when the new total is lower.
- No separate administration fee is charged.
- The reason, staff member, previous values, and new values are audited.
- The customer receives an updated confirmation email.

### 11.2 Extensions

1. Customer requests a new return date and time from their account.
2. The system checks category and assigned-vehicle availability.
3. Staff approves or rejects the request.
4. The system calculates additional rental, driver, allowance, and tax charges.
5. Customer completes the additional online payment.
6. The extension is confirmed only after successful payment.

## 12. Cancellation, Refund, and No-Show Policies

### 12.1 Customer Cancellation

- More than seven days before pickup: 100% rental refund
- Two to seven days before pickup: 75% rental refund
- Less than 48 hours before pickup: no rental refund
- Security deposit is fully refunded if the vehicle was never handed over
- Cancellation by the rental company results in a full refund

Policy thresholds and rates should be configurable.

### 12.2 Driver-Handled No-Show

1. Driver marks arrival at the pickup location.
2. The system records arrival time and available location evidence.
3. Driver attempts to contact the customer and records each attempt.
4. Driver waits for three hours using an in-app timer.
5. Staff may extend the wait when a customer communicates a valid delay.
6. Airport flight-delay information may support an operational exception.
7. After three hours, the driver submits a no-show request with notes and
   optional evidence.
8. An administrator approves or rejects the cancellation.
9. Once approved, the rental payment follows the no-show policy.
10. The security deposit is refunded because handover did not occur.
11. A delivery fee may be retained if the vehicle was dispatched.

## 13. Checkout, Agreement, and Return

### 13.1 Electronic Rental Agreement

- Generated from the final booking and assigned-vehicle data
- Includes customer, vehicle, period, price, service type, fuel/charge policy,
  insurance, deposit, cancellation, and liability terms
- Signed through a mobile-friendly signature screen
- Stores signature, timestamp, and staff witness
- Available as a downloadable PDF

### 13.2 Self-Drive Inspection

Checkout and return inspections record:

- Exterior and interior photos
- Existing or new scratches, dents, and damage
- Odometer reading
- Fuel or battery percentage
- Tyre and accessory condition
- Staff and customer acknowledgement
- Timestamp and optional location

Return inspection is compared against checkout evidence.

### 13.3 Late Return

- Up to one hour late: no additional charge
- More than one hour late: one additional daily rental charge
- Each further 24-hour period may incur another daily charge
- The charge may be collected separately or deducted from the deposit
- Staff can record an approved exception with a reason

## 14. Security Deposit

- Required only for self-drive rentals.
- Amount is configurable by category or vehicle.
- Collected online with the full rental payment.
- Kept distinct from earned rental revenue in system records.
- Fully refunded when applicable after satisfactory return inspection.

Deduction workflow:

1. Staff records an issue with notes and evidence.
2. Staff proposes a deduction amount.
3. Administrator approves, changes, or rejects the proposal.
4. Customer receives an explanatory email.
5. Remaining deposit is refunded through the original provider where supported.
6. Every decision and financial action is audited.

## 15. Driver Operations

### 15.1 Availability

- Working hours or shifts
- Available and unavailable dates
- Leave records
- Existing delivery and chauffeur assignments
- Overnight-trip availability
- Conflict prevention
- Emergency administrator reassignment

Staff manually assigns a driver from an eligible available-driver list.

### 15.2 Mobile Dashboard

- Assigned trips and schedule
- Relevant customer contact details
- Pickup and delivery locations
- Vehicle and itinerary details
- Navigation links
- Arrival and waiting timer
- Customer-contact attempts
- Start, progress, and completion actions
- No-show cancellation requests
- Notes, photos, and incidents

### 15.3 Live Location

- Uses the driver's mobile phone in the MVP.
- Begins only during an active delivery or chauffeur assignment.
- Administrators can view the active driver and vehicle on a map.
- Customers can view the approaching driver when relevant.
- Location history may be retained for operations and disputes according to the
  configured retention policy.
- Tracking stops automatically when the assignment ends.
- Off-duty drivers cannot be tracked.

Physical GPS integration for self-drive vehicles is outside the MVP.

## 16. Email Notifications

The MVP uses email only. It does not integrate SMS or WhatsApp.

Email events include:

- Email verification
- Password reset
- Booking and payment confirmation
- Document-verification status
- Upcoming pickup reminder
- Vehicle and driver assignment
- Driver arrival
- Cancellation and refund updates
- Booking change or extension
- Rental completion and receipt
- Deposit refund or deduction

## 17. Internal Dashboard

Main navigation:

- Overview
- Bookings
- Customers
- Vehicle categories
- Vehicles
- Drivers
- Driver assignments
- Payments and refunds
- Security deposits
- Inspections
- Reports
- Users and roles
- Settings
- Audit logs

## 18. Reports

Initial administrator reports:

- Total bookings and revenue
- Booking status summary
- Vehicle-category utilization
- Upcoming pickups and returns
- Driver assignments
- Cancellations and refunds
- Security deposits and deductions
- Payments split by currency and provider

Reports support relevant filters such as date, category, service type, booking
status, payment method, provider, and currency.

## 19. Technical Architecture

### 19.1 Recommended Stack

- Frontend: Next.js with TypeScript
- Backend: NestJS on Node.js
- Database: PostgreSQL
- ORM and migrations: Prisma
- Cache, temporary inventory locks, queues, and live state: Redis
- Documents and photos: S3-compatible object storage
- Local and provider-neutral deployment: Docker

The system should begin as a modular monolith. Business modules should have
clear boundaries without introducing operationally expensive microservices.

### 19.2 Authentication and Authorization

- Customer email/password registration with email verification
- Email/password authentication for internal users
- Mandatory administrator two-factor authentication
- Password reset
- Secure session or token rotation strategy
- Role-based and resource-level authorization
- Rate limiting and login-abuse protections
- Audit records for sensitive operations

### 19.3 Core Domain Modules

- Identity and access
- Customers and documents
- Offices and settings
- Vehicle categories and vehicles
- Availability and inventory allocation
- Pricing and taxes
- Bookings
- Vehicle and driver assignments
- Payments, refunds, and deposits
- Inspections and agreements
- Driver operations and live tracking
- Notifications
- Reports and audit logs

### 19.4 Core Data Entities

- User
- Role and Permission
- CustomerProfile
- CustomerDocument
- Office
- DeliveryZone
- VehicleCategory
- Vehicle
- VehicleDocument
- RatePlan
- TaxConfiguration
- InsurancePackage
- Booking
- BookingStatusHistory
- Itinerary and ItineraryStop
- VehicleAssignment
- DriverProfile
- DriverAvailability
- DriverAssignment
- LocationPing
- Inspection
- InspectionMedia
- DamageRecord
- RentalAgreement
- Payment
- Refund
- SecurityDeposit
- DepositDeduction
- Notification
- AuditLog

## 20. Important System Rules

- Inventory is checked and held atomically during payment to prevent
  overbooking.
- Temporary payment holds expire and release inventory.
- Category availability accounts for confirmed bookings, individual vehicle
  assignments, unavailable vehicles, and preparation buffers.
- All payment webhook processing is idempotent.
- Financial records are not silently overwritten; corrections create traceable
  adjustments.
- Refunds and deposit deductions require appropriate authorization.
- Role checks are enforced by the backend, not only hidden in the interface.
- Dates and times are stored consistently and displayed in the appropriate
  business timezone.
- Sensitive documents use private storage and time-limited access.
- Operationally significant state changes create audit events.

## 21. Non-Functional Requirements

- Responsive support for common desktop, tablet, and mobile browsers
- Accessible forms, navigation, status messages, and validation
- HTTPS in all non-local environments
- Reliable database migrations and rollback planning
- Automated backups and documented restoration
- Structured application and security logging
- Error monitoring and health checks
- Server-side validation for every privileged or financial action
- Concurrency tests for booking and payment flows
- Performance suitable for category search and operational dashboards
- Configurable retention for documents, location history, and audit records

## 22. MVP Exclusions

- Full maintenance-management module
- Rental extras catalogue
- SMS and WhatsApp integration
- Physical vehicle GPS integration
- Native Android and iOS apps
- Nepali-language interface
- Multiple active rental branches
- Hourly rentals
- Customer selection of a specific vehicle
- Unpaid reserve-now/pay-later bookings

## 23. Delivery Phases

### Phase 1: Foundation

- Next.js, NestJS, PostgreSQL, Prisma, Redis, and Docker setup
- Authentication, email verification, password recovery, and two-factor auth
- Roles and permissions
- Settings and audit foundation
- Automated testing and code-quality tooling

### Phase 2: Inventory and Pricing

- Categories and individual vehicles
- Photos, documents, attributes, availability, and statuses
- Rental and chauffeur rates
- Tax, deposit, delivery-zone, and insurance settings

### Phase 3: Customer Booking

- Public website and availability search
- Customer account and documents
- Self-drive and chauffeur booking flows
- Itinerary and delivery details
- Price calculation
- Stripe test mode and eSewa sandbox
- Confirmation emails and receipts

### Phase 4: Rental Operations

- Staff-created bookings and offline payment records
- Document verification
- Vehicle and driver assignment
- Changes and extensions
- Agreements, checkout, inspections, return, and late charges
- Cancellations, no-shows, refunds, and deposit deductions

### Phase 5: Driver Operations

- Driver availability and assignment
- Mobile driver dashboard
- Trip status, arrival, waiting timer, and incident workflows
- Active-assignment live location

### Phase 6: Reporting and Launch

- Administrator dashboard and reports
- Permission, security, concurrency, webhook, and responsive testing
- Backup and restoration verification
- Deployment documentation
- Staff training and launch checklist

## 24. MVP Acceptance Summary

The MVP is ready for client acceptance when:

- Eligible customers can create verified accounts and upload required documents.
- Customers can find category availability without causing overbooking.
- Customers can complete self-drive or chauffeur bookings in the correct
  currency through configured test payment providers.
- Successful verified payment immediately confirms a booking.
- Staff can verify documents and manually assign eligible vehicles and drivers.
- Staff can perform checkout, signature, inspection, active rental, return, and
  completion workflows.
- Cancellation, no-show, extension, late-return, refund, and deposit workflows
  enforce their approval and pricing rules.
- Drivers can safely complete assigned mobile workflows and share location only
  during active assignments.
- Administrators can manage configuration, review operational reports, and
  inspect audit history.
- The application passes agreed security, permission, concurrency, responsive,
  backup, and payment-webhook tests.

## 25. Items Requiring Later Client or Legal Confirmation

- Final company name, logo, colours, domain, and contact details
- Production hosting environment
- Production payment providers and merchant eligibility
- Final NPR and USD price lists
- Applicable tax rate and invoice requirements
- Insurance wording, exclusions, liability, and protection packages
- Legally approved rental-agreement and cancellation-policy wording
- Required identity and driving documents for each customer type
- Security-deposit amounts and refund timelines
- Location and document-retention periods
- Final office address and delivery-zone coverage
