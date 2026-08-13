"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import { apiFetch, statusLabel } from "@/lib/api";

type Category = { id: string; name: string; slug: string; isActive: boolean };
type Vehicle = {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  status: string;
};
type InternalUser = { id: string; email: string; role: string; status: string };
type DeliveryZone = { id: string; name: string; isActive: boolean };

export default function AdminSetupPage() {
  const { loading, session, user } = useAuth();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [users, setUsers] = useState<InternalUser[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!session || user?.role !== "ADMIN") return;
    try {
      const [categoryRows, vehicleRows, userRows, zoneRows] = await Promise.all([
        apiFetch<Category[]>("/admin/vehicle-categories", {}, session.accessToken),
        apiFetch<Vehicle[]>("/admin/vehicles", {}, session.accessToken),
        apiFetch<InternalUser[]>("/admin/users", {}, session.accessToken),
        apiFetch<DeliveryZone[]>("/admin/delivery-zones", {}, session.accessToken),
      ]);
      setCategories(categoryRows);
      setVehicles(vehicleRows);
      setUsers(userRows);
      setZones(zoneRows);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load setup");
    }
  }, [session, user?.role]);

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace("/auth/login?next=/admin/setup");
    else if (user?.role !== "ADMIN") router.replace("/admin");
    else void load();
  }, [loading, session, user, router, load]);

  async function submit(
    key: string,
    path: string,
    method: "POST" | "PUT",
    data: Record<string, unknown>,
    success: string,
  ) {
    if (!session) return false;
    setBusy(key);
    setError("");
    setMessage("");
    try {
      await apiFetch(
        path,
        { method, body: JSON.stringify(data) },
        session.accessToken,
      );
      setMessage(success);
      await load();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Setup update failed");
      return false;
    } finally {
      setBusy("");
    }
  }

  if (loading || !session) return <div className="center-screen">Opening system setup…</div>;

  return (
    <main>
      <SiteHeader compact />
      <section className="detail-page setup-page">
        <Link className="back-link" href="/admin">← Operations dashboard</Link>
        <div className="detail-heading">
          <div>
            <p className="eyebrow">Administrator only</p>
            <h1>System setup</h1>
            <p>Configure the inventory and pricing customers can actually book.</p>
          </div>
          <span className="role-pill">Single office</span>
        </div>
        {message && <div className="alert alert-success">{message}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        <div className="setup-grid">
          <SetupForm
            busy={busy === "category"}
            eyebrow="Step 1"
            id="categories"
            onSubmit={(data) =>
              submit(
                "category",
                "/admin/vehicle-categories",
                "POST",
                {
                  name: data.name,
                  description: data.description || undefined,
                  passengerCapacity: Number(data.passengerCapacity),
                  luggageCapacity: Number(data.luggageCapacity),
                },
                "Vehicle category created.",
              )
            }
            submitLabel="Create category"
            title="Vehicle category"
          >
            <label>Name<input name="name" placeholder="SUV" required /></label>
            <label>Typical passengers<input min={1} name="passengerCapacity" required type="number" /></label>
            <label>Typical luggage<input min={0} name="luggageCapacity" required type="number" /></label>
            <label className="span-2">Description<textarea name="description" rows={3} /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "pricing"}
            eyebrow="Step 2"
            onSubmit={async (data) => {
              const categoryId = data.categoryId;
              const currency = data.currency;
              const serviceType = data.serviceType;
              const saved = await submit(
                "pricing",
                `/admin/pricing/categories/${categoryId}/rates/${serviceType}/${currency}`,
                "PUT",
                {
                  dailyRate: Number(data.dailyRate),
                  weeklyRate: Number(data.weeklyRate),
                  monthlyRate: Number(data.monthlyRate),
                },
                "Category rates saved.",
              );
              if (saved && serviceType === "SELF_DRIVE") {
                await submit(
                  "pricing",
                  `/admin/pricing/categories/${categoryId}/deposits/${currency}`,
                  "PUT",
                  { amount: Number(data.deposit) },
                  "Rates and security deposit saved.",
                );
              }
              return saved;
            }}
            submitLabel="Save pricing"
            title="Daily, weekly & monthly rates"
          >
            <label>Category<CategorySelect categories={categories} name="categoryId" /></label>
            <label>Service<select name="serviceType"><option value="SELF_DRIVE">Self-drive</option><option value="CHAUFFEUR">Chauffeur</option></select></label>
            <label>Currency<select name="currency"><option>NPR</option><option>USD</option></select></label>
            <label>Daily rate<input min="0.01" name="dailyRate" required step="0.01" type="number" /></label>
            <label>Weekly rate<input min="0.01" name="weeklyRate" required step="0.01" type="number" /></label>
            <label>Monthly rate<input min="0.01" name="monthlyRate" required step="0.01" type="number" /></label>
            <label>Self-drive deposit<input min="0.01" name="deposit" required step="0.01" type="number" /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "vehicle"}
            eyebrow="Step 3"
            id="fleet"
            onSubmit={(data) =>
              submit(
                "vehicle",
                "/admin/vehicles",
                "POST",
                {
                  categoryId: data.categoryId,
                  registrationNumber: data.registrationNumber,
                  make: data.make,
                  model: data.model,
                  manufactureYear: Number(data.manufactureYear),
                  color: data.color,
                  fuelType: data.fuelType,
                  transmission: data.transmission,
                  seatCapacity: Number(data.seatCapacity),
                  luggageCapacity: Number(data.luggageCapacity),
                  odometerKm: Number(data.odometerKm),
                  ...(data.fuelType === "ELECTRIC"
                    ? { batteryCapacityKwh: Number(data.batteryCapacityKwh) }
                    : {}),
                },
                "Vehicle added to available inventory.",
              )
            }
            submitLabel="Add vehicle"
            title="Individual vehicle"
          >
            <label>Category<CategorySelect categories={categories} name="categoryId" /></label>
            <label>Registration number<input name="registrationNumber" required /></label>
            <label>Make<input name="make" required /></label>
            <label>Model<input name="model" required /></label>
            <label>Year<input min={1950} name="manufactureYear" required type="number" /></label>
            <label>Colour<input name="color" required /></label>
            <label>Energy<select name="fuelType"><option>PETROL</option><option>DIESEL</option><option>ELECTRIC</option><option>HYBRID</option></select></label>
            <label>Transmission<select name="transmission"><option>AUTOMATIC</option><option>MANUAL</option></select></label>
            <label>Seats<input min={1} name="seatCapacity" required type="number" /></label>
            <label>Luggage<input min={0} name="luggageCapacity" required type="number" /></label>
            <label>Odometer km<input min={0} name="odometerKm" required step="0.1" type="number" /></label>
            <label>EV battery kWh<input min={1} name="batteryCapacityKwh" step="0.1" type="number" /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "chauffeur"}
            eyebrow="Pricing"
            onSubmit={(data) =>
              submit(
                "chauffeur",
                `/admin/pricing/chauffeur/${data.currency}`,
                "PUT",
                {
                  dailyRate: Number(data.dailyRate),
                  weeklyRate: Number(data.weeklyRate),
                  monthlyRate: Number(data.monthlyRate),
                  overnightAllowance: Number(data.overnightAllowance),
                },
                "Chauffeur pricing saved.",
              )
            }
            submitLabel="Save driver pricing"
            title="Chauffeur charges"
          >
            <label>Currency<select name="currency"><option>NPR</option><option>USD</option></select></label>
            <label>Daily driver charge<input min="0.01" name="dailyRate" required step="0.01" type="number" /></label>
            <label>Weekly driver charge<input min="0.01" name="weeklyRate" required step="0.01" type="number" /></label>
            <label>Monthly driver charge<input min="0.01" name="monthlyRate" required step="0.01" type="number" /></label>
            <label>Overnight allowance<input min={0} name="overnightAllowance" required step="0.01" type="number" /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "tax"}
            eyebrow="Pricing"
            onSubmit={(data) =>
              submit(
                "tax",
                "/admin/pricing/tax",
                "PUT",
                {
                  name: data.name,
                  percentage: Number(data.percentage),
                  isActive: true,
                },
                "Tax configuration saved.",
              )
            }
            submitLabel="Save tax"
            title="Tax shown separately"
          >
            <label>Tax name<input defaultValue="VAT" name="name" required /></label>
            <label>Percentage<input max={100} min={0} name="percentage" required step="0.01" type="number" /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "zone"}
            eyebrow="Delivery"
            onSubmit={(data) =>
              submit(
                "zone",
                "/admin/delivery-zones",
                "POST",
                {
                  name: data.name,
                  coverage: data.coverage,
                  requiresManualApproval: data.manualApproval === "yes",
                },
                "Delivery zone created. Its fee can be configured through the API.",
              )
            }
            submitLabel="Create delivery zone"
            title="Delivery coverage"
          >
            <label>Zone name<input name="name" placeholder="Inside Kathmandu Valley" required /></label>
            <label>Coverage<input name="coverage" placeholder="Airport, hotels, and addresses…" required /></label>
            <label>Manual approval<select name="manualApproval"><option value="no">No</option><option value="yes">Yes</option></select></label>
          </SetupForm>

          <SetupForm
            busy={busy === "zone-fee"}
            eyebrow="Delivery"
            onSubmit={(data) =>
              submit(
                "zone-fee",
                `/admin/delivery-zones/${data.zoneId}/fees/${data.currency}`,
                "PUT",
                { amount: Number(data.amount) },
                "Delivery fee saved.",
              )
            }
            submitLabel="Save delivery fee"
            title="Zone fee"
          >
            <label>
              Delivery zone
              <select name="zoneId" required>
                <option value="">Choose zone</option>
                {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
              </select>
            </label>
            <label>Currency<select name="currency"><option>NPR</option><option>USD</option></select></label>
            <label>Fee amount<input min={0} name="amount" required step="0.01" type="number" /></label>
          </SetupForm>

          <SetupForm
            busy={busy === "user"}
            eyebrow="Team"
            onSubmit={(data) =>
              submit(
                "user",
                "/admin/users",
                "POST",
                { email: data.email, password: data.password, role: data.role },
                `${statusLabel(data.role)} account created.`,
              )
            }
            submitLabel="Create team account"
            title="Staff and drivers"
          >
            <label>Email<input name="email" required type="email" /></label>
            <label>Temporary password<input minLength={10} name="password" required type="password" /></label>
            <label>Role<select name="role"><option>STAFF</option><option>DRIVER</option><option>ADMIN</option></select></label>
          </SetupForm>
        </div>

        <section className="panel setup-records">
          <div>
            <p className="eyebrow">Current configuration</p>
            <h2>{categories.length} categories · {vehicles.length} vehicles · {zones.length} delivery zones · {users.length} internal users</h2>
          </div>
          <div className="record-pills">
            {categories.map((category) => <span key={category.id}>{category.name}</span>)}
            {vehicles.map((vehicle) => <span key={vehicle.id}>{vehicle.registrationNumber}</span>)}
          </div>
        </section>
      </section>
    </main>
  );
}

function CategorySelect({
  categories,
  name,
}: {
  categories: Category[];
  name: string;
}) {
  return (
    <select name={name} required>
      <option value="">Choose category</option>
      {categories.map((category) => (
        <option key={category.id} value={category.id}>{category.name}</option>
      ))}
    </select>
  );
}

function SetupForm({
  busy,
  children,
  eyebrow,
  id,
  onSubmit,
  submitLabel,
  title,
}: {
  busy: boolean;
  children: React.ReactNode;
  eyebrow: string;
  id?: string;
  onSubmit(data: Record<string, string>): Promise<boolean>;
  submitLabel: string;
  title: string;
}) {
  return (
    <form
      className="panel setup-card"
      id={id}
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = Object.fromEntries(
          new FormData(form).entries(),
        ) as Record<string, string>;
        if (await onSubmit(data)) form.reset();
      }}
    >
      <div className="panel-heading">
        <div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>
      </div>
      <div className="setup-fields">{children}</div>
      <button className="button button-dark" disabled={busy} type="submit">
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
