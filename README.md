# Ujwal Rental

Vehicle rental and inventory management system for self-drive and
chauffeur-driven rentals in Nepal.

The repository is an npm-workspace monorepo:

- `apps/web`: Next.js customer website and operational dashboards
- `apps/api`: NestJS API and Prisma data layer
- `docs`: product and technical documentation

## Prerequisites

- Node.js 22.12 or newer
- npm 10 or newer
- Docker with Docker Compose

## Local setup

1. Copy `.env.example` to `.env`.
2. Install dependencies with `npm install`.
3. Start PostgreSQL, Redis, and private object storage with `npm run services:up`.
4. Generate the Prisma client with `npm run prisma:generate`.
5. Create the local database with `npm run prisma:migrate`.
6. Start the API with `npm run dev:api`.
7. Start the web application with `npm run dev:web`.

The web application runs at `http://localhost:3000`. The API health endpoint is
available at `http://localhost:4000/api/health`.

The web application includes four connected surfaces:

- Public category search and sandbox checkout
- Customer profile, document, booking, cancellation, and agreement portal
- Staff and administrator operations dashboard
- Mobile-friendly driver assignments and phone-based live tracking

## Authentication during development

Customer authentication endpoints are available under `/api/auth`:

- `POST /register`
- `POST /verify-email`
- `POST /login`
- `POST /refresh`
- `POST /logout`
- `GET /me`

Registration returns a `developmentVerificationToken` only when
`NODE_ENV` is not `production`. This allows local testing until the email
delivery provider is connected. Production registration never returns the raw
verification token.

Use the access token as `Authorization: Bearer <token>`. Refresh tokens are
rotated on every refresh and stored only as hashes in the database. Logging out
revokes the corresponding session immediately.

## Initial administrator

Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in `.env`, then run:

```bash
npm run admin:bootstrap
```

The command is idempotent. It creates the administrator on its first run and
securely updates the same account on later runs without creating duplicates.
Updating an existing administrator also revokes its active sessions. Public
registration can never create an administrator, staff member, or driver.

Administrators manage internal accounts through `/api/admin/users`. Account
creation, role and status changes, and password resets are audited. Resetting a
password revokes all active sessions for that account.

## Realistic demo data

To populate a local installation with fictional Nepal rental data, run:

```bash
npm run demo:seed
```

The seed is idempotent and adds four vehicle categories, eight familiar
Nepal-market vehicles, NPR and USD prices, Kathmandu delivery zones, coverage
packages, customers, staff, drivers, and bookings at different rental stages.
All demo emails end in `@demo.ujwal.local` and share the local-only password
`DemoRental123!`.

## Useful commands

```bash
npm run build
npm run test
npm run typecheck
npm run services:down
```

See [the product requirements](docs/product-requirements.md) for the approved
MVP scope.
