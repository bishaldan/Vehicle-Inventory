"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import {
  apiFetch,
  formatDateTime,
  formatMoney,
  type ApiError,
} from "@/lib/api";

type DeliveryZone = {
  id: string;
  name: string;
  requiresManualApproval: boolean;
  fees: { currency: string; amount: string }[];
};

type InsurancePackage = {
  id: string;
  name: string;
  packageType: string;
  description?: string;
  rates: { currency: string; dailyRate: string }[];
};

type SearchResult = {
  category: {
    id: string;
    name: string;
    slug: string;
    description?: string;
    passengerCapacity: number;
    luggageCapacity: number;
  };
  availableUnits: number;
  quote: {
    rentalAmount: number;
    driverAmount: number;
    overnightAmount: number;
    deliveryAmount: number;
    protectionAmount: number;
    taxableSubtotal: number;
    taxAmount: number;
    securityDeposit: number;
    totalAmount: number;
    pricingSnapshot: {
      billingUnits: {
        totalDays: number;
        months: number;
        weeks: number;
        days: number;
      };
    };
  };
};

type SearchResponse = {
  pickupAt: string;
  returnAt: string;
  preparationBufferHours: number;
  results: SearchResult[];
};

function SearchContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { session, user } = useAuth();
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [packages, setPackages] = useState<InsurancePackage[]>([]);
  const [zoneId, setZoneId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [overnights, setOvernights] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const input = useMemo(
    () => ({
      pickupAt:
        params.get("pickupAt") ??
        new Date(Date.now() + 4 * 3_600_000).toISOString(),
      returnAt:
        params.get("returnAt") ??
        new Date(Date.now() + 52 * 3_600_000).toISOString(),
      serviceType: params.get("serviceType") ?? "SELF_DRIVE",
      currency: params.get("currency") ?? "NPR",
    }),
    [params],
  );

  const runSearch = useCallback(async () => {
    setError("");
    try {
      const response = await apiFetch<SearchResponse>("/availability/search", {
        method: "POST",
        body: JSON.stringify({
          ...input,
          ...(zoneId ? { deliveryZoneId: zoneId } : {}),
          ...(packageId ? { insurancePackageId: packageId } : {}),
          ...(input.serviceType === "CHAUFFEUR"
            ? { driverOvernightStays: overnights }
            : {}),
        }),
      });
      setResults(response);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Search failed");
      setResults(null);
    }
  }, [input, zoneId, packageId, overnights]);

  useEffect(() => {
    void Promise.all([
      apiFetch<DeliveryZone[]>("/delivery-zones"),
      apiFetch<InsurancePackage[]>("/insurance-packages"),
    ]).then(([deliveryZones, insurancePackages]) => {
      setZones(deliveryZones);
      setPackages(insurancePackages);
    });
  }, []);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  async function beginBooking(result: SearchResult) {
    if (!session) {
      router.push(`/auth/login?next=${encodeURIComponent(`/search?${params}`)}`);
      return;
    }
    setBusy(result.category.id);
    setError("");
    try {
      const hold = await apiFetch<{ id: string }>(
        "/inventory-holds",
        {
          method: "POST",
          body: JSON.stringify({
            ...input,
            categoryId: result.category.id,
            ...(zoneId ? { deliveryZoneId: zoneId } : {}),
            ...(packageId ? { insurancePackageId: packageId } : {}),
            ...(input.serviceType === "CHAUFFEUR"
              ? { driverOvernightStays: overnights }
              : {}),
          }),
        },
        session.accessToken,
      );
      const response = await apiFetch<{
        booking: { id: string };
        checkout:
          | { method: "REDIRECT"; url: string }
          | {
              method: "FORM_POST";
              formAction: string;
              fields: Record<string, string>;
            };
      }>(
        "/bookings",
        {
          method: "POST",
          body: JSON.stringify({
            holdId: hold.id,
            paymentProvider: input.currency === "USD" ? "STRIPE" : "ESEWA",
          }),
        },
        session.accessToken,
      );

      if (response.checkout.method === "REDIRECT") {
        window.location.assign(response.checkout.url);
      } else {
        const form = document.createElement("form");
        form.method = "POST";
        form.action = response.checkout.formAction;
        Object.entries(response.checkout.fields).forEach(([name, value]) => {
          const field = document.createElement("input");
          field.type = "hidden";
          field.name = name;
          field.value = value;
          form.appendChild(field);
        });
        document.body.appendChild(form);
        form.submit();
      }
    } catch (caught) {
      const apiError = caught as ApiError;
      setError(
        apiError.message.includes("verification")
          ? `${apiError.message}. Complete your profile and documents before payment.`
          : apiError.message,
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <main>
      <SiteHeader compact />
      <section className="search-hero">
        <div>
          <p className="eyebrow">Available categories</p>
          <h1>Choose the shape of your journey.</h1>
          <p>
            {formatDateTime(input.pickupAt)} → {formatDateTime(input.returnAt)}
          </p>
        </div>
        <Link className="button button-small button-outline-light" href="/">
          Change dates
        </Link>
      </section>
      <section className="search-layout">
        <aside className="filter-card">
          <h2>Trip choices</h2>
          <div className="summary-pair">
            <span>Service</span>
            <strong>
              {input.serviceType === "SELF_DRIVE" ? "Self-drive" : "Chauffeur"}
            </strong>
          </div>
          <div className="summary-pair">
            <span>Currency</span>
            <strong>{input.currency}</strong>
          </div>
          <label>
            Vehicle delivery
            <select onChange={(event) => setZoneId(event.target.value)} value={zoneId}>
              <option value="">Collect from rental office</option>
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Protection package
            <select
              onChange={(event) => setPackageId(event.target.value)}
              value={packageId}
            >
              <option value="">Basic included coverage</option>
              {packages
                .filter((item) => item.packageType === "OPTIONAL_PROTECTION")
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          {input.serviceType === "CHAUFFEUR" && (
            <label>
              Driver overnight stays
              <input
                min={0}
                onChange={(event) => setOvernights(Number(event.target.value))}
                type="number"
                value={overnights}
              />
            </label>
          )}
          <p className="small-note">
            Every vehicle returns to the rental office. Delivery only changes
            the starting location.
          </p>
        </aside>
        <div className="results-column">
          {error && (
            <div className="alert alert-error">
              {error}{" "}
              {user?.role === "CUSTOMER" && (
                <Link href="/account?view=profile">Open account setup</Link>
              )}
            </div>
          )}
          {!results && !error && <div className="empty-state">Checking availability…</div>}
          {results?.results.length === 0 && (
            <div className="empty-state">
              <h2>No category is available for this window.</h2>
              <p>Try different dates or contact staff for assistance.</p>
            </div>
          )}
          {results?.results.map((result) => (
            <article className="result-card" key={result.category.id}>
              <div className="result-visual">
                {vehicleCategoryImages[result.category.slug] ? (
                  <Image
                    alt={`${result.category.name} rental example in Nepal`}
                    fill
                    sizes="(max-width: 780px) 100vw, 260px"
                    src={vehicleCategoryImages[result.category.slug]}
                  />
                ) : (
                  <span>{result.category.slug.slice(0, 2).toUpperCase()}</span>
                )}
                <small>{result.availableUnits} available</small>
              </div>
              <div className="result-main">
                <div>
                  <p className="eyebrow">Vehicle category</p>
                  <h2>{result.category.name}</h2>
                  <p className="muted">
                    {result.category.description ??
                      "A prepared vehicle from this category will be assigned by staff."}
                  </p>
                  <div className="spec-row">
                    <span>◉ {result.category.passengerCapacity} passengers</span>
                    <span>▣ {result.category.luggageCapacity} luggage</span>
                    <span>
                      {result.quote.pricingSnapshot.billingUnits.totalDays} rental days
                    </span>
                  </div>
                </div>
                <div className="price-breakdown">
                  <div><span>Vehicle rental</span><strong>{formatMoney(result.quote.rentalAmount, input.currency)}</strong></div>
                  {result.quote.driverAmount > 0 && <div><span>Driver</span><strong>{formatMoney(result.quote.driverAmount, input.currency)}</strong></div>}
                  {result.quote.deliveryAmount > 0 && <div><span>Delivery</span><strong>{formatMoney(result.quote.deliveryAmount, input.currency)}</strong></div>}
                  {result.quote.protectionAmount > 0 && <div><span>Protection</span><strong>{formatMoney(result.quote.protectionAmount, input.currency)}</strong></div>}
                  <div><span>Tax</span><strong>{formatMoney(result.quote.taxAmount, input.currency)}</strong></div>
                  {result.quote.securityDeposit > 0 && <div><span>Refundable deposit</span><strong>{formatMoney(result.quote.securityDeposit, input.currency)}</strong></div>}
                  <div className="price-total"><span>Total due</span><strong>{formatMoney(result.quote.totalAmount, input.currency)}</strong></div>
                  <button
                    className="button button-primary"
                    disabled={busy === result.category.id}
                    onClick={() => void beginBooking(result)}
                    type="button"
                  >
                    {busy === result.category.id
                      ? "Preparing checkout…"
                      : session
                        ? "Continue to payment"
                        : "Sign in to book"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

const vehicleCategoryImages: Record<string, string> = {
  "city-sedan": "/images/vehicles/city-sedan.jpg",
  "adventure-suv": "/images/vehicles/adventure-suv.jpg",
  "electric-compact": "/images/vehicles/electric-compact.jpg",
  "tourist-van": "/images/vehicles/tourist-van.jpg",
};

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="center-screen">Loading search…</div>}>
      <SearchContent />
    </Suspense>
  );
}
