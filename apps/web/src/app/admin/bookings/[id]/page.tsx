"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import { apiFetch, formatDateTime, formatMoney, statusLabel } from "@/lib/api";

type Vehicle = {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  color: string;
  fuelType: string;
  odometerKm: string;
};

type Driver = {
  id: string;
  email: string;
  driverProfile?: { phone?: string; licenceNumber?: string };
};

type Booking = {
  id: string;
  reference: string;
  status: string;
  serviceType: string;
  currency: string;
  pickupAt: string;
  returnAt: string;
  rentalAmount: string;
  driverAmount: string;
  deliveryAmount: string;
  protectionAmount: string;
  taxAmount: string;
  securityDeposit: string;
  totalAmount: string;
  category: { name: string };
  deliveryZone?: { name: string };
  user: {
    email: string;
    customerProfile?: {
      firstName: string;
      lastName: string;
      phone: string;
      nationality: string;
    };
  };
  payments: {
    id: string;
    status: string;
    provider: string;
    paidAt?: string;
  }[];
  agreement?: {
    status: string;
    termsVersion: string;
    signedAt?: string;
    customerSignatureName?: string;
  };
  vehicleAssignments?: {
    status: string;
    vehicle: Vehicle;
  }[];
  driverAssignments?: {
    status: string;
    assignmentType: string;
    driver: { email: string };
  }[];
  inspections?: {
    id: string;
    inspectionType: string;
    odometerKm: string;
    fuelPercentage?: number;
    batteryPercentage?: number;
    completedAt: string;
  }[];
};

const defaultTerms = `RENTAL AGREEMENT

The customer confirms that the vehicle condition, fuel or battery level, and odometer reading are correctly recorded before departure.

The rental includes unlimited kilometres. Fuel vehicles follow a full-to-full policy. Electric vehicles must be returned at the recorded checkout battery level unless staff records an approved exception.

The vehicle must be returned to the rental office at the agreed time. A one-hour grace period applies; late returns after that period are charged at the applicable daily rate.

The customer is responsible for traffic offences, negligent damage, prohibited use, and any approved security-deposit deductions. Basic coverage and any selected protection package are subject to their documented exclusions.

By signing, the customer accepts the booking price, cancellation policy, inspection record, and these rental terms.`;

export default function AdminBookingDetail() {
  const params = useParams<{ id: string }>();
  const { loading, session, user } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [termsVersion, setTermsVersion] = useState("1.0");
  const [terms, setTerms] = useState(defaultTerms);
  const [inspectionType, setInspectionType] = useState<"checkout" | "return">("checkout");
  const [odometer, setOdometer] = useState("");
  const [energy, setEnergy] = useState("100");
  const [conditionNotes, setConditionNotes] = useState("Vehicle inspected and ready.");
  const [evidence, setEvidence] = useState("staff-inspection-record");
  const [offlineReference, setOfflineReference] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    setError("");
    try {
      const detail = await apiFetch<Booking>(
        `/admin/bookings/${params.id}`,
        {},
        session.accessToken,
      );
      setBooking(detail);
      const [availableVehicles, availableDrivers] = await Promise.all([
        apiFetch<Vehicle[]>(
          `/admin/bookings/${params.id}/available-vehicles`,
          {},
          session.accessToken,
        ).catch(() => []),
        apiFetch<Driver[]>(
          `/admin/bookings/${params.id}/available-drivers`,
          {},
          session.accessToken,
        ).catch(() => []),
      ]);
      setVehicles(availableVehicles);
      setDrivers(availableDrivers);
      setVehicleId((current) => current || availableVehicles[0]?.id || "");
      setDriverId((current) => current || availableDrivers[0]?.id || "");
      const assignedVehicle = detail.vehicleAssignments?.find(
        (item) => item.status === "ACTIVE",
      )?.vehicle;
      if (assignedVehicle) setOdometer(String(assignedVehicle.odometerKm));
      setInspectionType(detail.status === "ACTIVE" ? "return" : "checkout");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load booking");
    }
  }, [session, params.id]);

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace(`/auth/login?next=/admin/bookings/${params.id}`);
    else if (!["ADMIN", "STAFF"].includes(user?.role ?? "")) router.replace("/dashboard");
    else void load();
  }, [loading, session, user, router, params.id, load]);

  async function action(
    key: string,
    path: string,
    options: RequestInit,
    success: string,
  ) {
    if (!session) return;
    setBusy(key);
    setError("");
    try {
      await apiFetch(path, options, session.accessToken);
      setMessage(success);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Operation failed");
    } finally {
      setBusy("");
    }
  }

  function assignVehicle() {
    if (!vehicleId) return;
    void action(
      "vehicle",
      `/admin/bookings/${params.id}/vehicle-assignment`,
      {
        method: "POST",
        body: JSON.stringify({ vehicleId, reason: "Selected by operations staff" }),
      },
      "Vehicle assigned and preparation started.",
    );
  }

  function assignDriver() {
    if (!driverId || !booking) return;
    const assignmentType =
      booking.serviceType === "CHAUFFEUR"
        ? booking.deliveryZone
          ? "DELIVERY_AND_CHAUFFEUR"
          : "CHAUFFEUR"
        : "DELIVERY";
    void action(
      "driver",
      `/admin/bookings/${params.id}/driver-assignment`,
      {
        method: "POST",
        body: JSON.stringify({
          driverId,
          assignmentType,
          notes: "Coordinate with the customer before departure.",
        }),
      },
      "Driver assigned and notified by email.",
    );
  }

  function saveAgreement(event: React.FormEvent) {
    event.preventDefault();
    void action(
      "agreement",
      `/admin/bookings/${params.id}/agreement`,
      {
        method: "PUT",
        body: JSON.stringify({ termsVersion, termsSnapshot: terms }),
      },
      "Agreement prepared for customer signature.",
    );
  }

  function recordInspection(event: React.FormEvent) {
    event.preventDefault();
    const assignedVehicle =
      booking?.vehicleAssignments?.find((item) => item.status === "ACTIVE")?.vehicle;
    const isElectric = assignedVehicle?.fuelType === "ELECTRIC";
    void action(
      "inspection",
      `/admin/bookings/${params.id}/${inspectionType}-inspection`,
      {
        method: "POST",
        body: JSON.stringify({
          odometerKm: Number(odometer),
          ...(isElectric
            ? { batteryPercentage: Number(energy) }
            : { fuelPercentage: Number(energy) }),
          conditionNotes,
          evidence: evidence
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        }),
      },
      `${statusLabel(inspectionType)} inspection recorded.`,
    );
  }

  function recordOfflinePayment(event: React.FormEvent) {
    event.preventDefault();
    void action(
      "payment",
      `/admin/bookings/${params.id}/offline-payment`,
      {
        method: "POST",
        body: JSON.stringify({
          method: "BANK_TRANSFER",
          reference: offlineReference,
          note: "Recorded by operations staff",
        }),
      },
      "Offline payment recorded and booking confirmed.",
    );
  }

  if (!booking) {
    return <div className="center-screen">{error || "Loading booking operation…"}</div>;
  }

  const profile = booking.user.customerProfile;
  const assignedVehicle = booking.vehicleAssignments?.find(
    (item) => item.status === "ACTIVE",
  )?.vehicle;
  const paymentSucceeded = booking.payments.some((item) => item.status === "SUCCEEDED");

  return (
    <main>
      <SiteHeader compact />
      <section className="detail-page admin-detail">
        <Link className="back-link" href="/admin">← Operations dashboard</Link>
        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        <div className="detail-heading">
          <div>
            <p className="eyebrow">{booking.reference}</p>
            <h1>{booking.category.name}</h1>
            <p>{formatDateTime(booking.pickupAt)} → {formatDateTime(booking.returnAt)}</p>
          </div>
          <span className={`status status-large status-${booking.status.toLowerCase()}`}>
            {statusLabel(booking.status)}
          </span>
        </div>

        <div className="operations-progress">
          {["Payment", "Vehicle", "Agreement", "Checkout", "Return"].map((step, index) => {
            const complete = [
              paymentSucceeded,
              Boolean(assignedVehicle),
              booking.agreement?.status === "SIGNED",
              booking.status === "ACTIVE" || booking.status === "RETURN_INSPECTION" || booking.status === "COMPLETED",
              booking.status === "COMPLETED",
            ][index];
            return (
              <div className={complete ? "complete" : ""} key={step}>
                <span>{complete ? "✓" : index + 1}</span>
                <strong>{step}</strong>
              </div>
            );
          })}
        </div>

        <div className="detail-grid">
          <section className="panel">
            <p className="eyebrow">Customer</p>
            <h2>{profile ? `${profile.firstName} ${profile.lastName}` : booking.user.email}</h2>
            <div className="summary-list">
              <div><span>Email</span><strong>{booking.user.email}</strong></div>
              {profile?.phone && <div><span>Phone</span><strong>{profile.phone}</strong></div>}
              {profile?.nationality && <div><span>Nationality</span><strong>{profile.nationality}</strong></div>}
              <div><span>Service</span><strong>{statusLabel(booking.serviceType)}</strong></div>
              <div><span>Delivery</span><strong>{booking.deliveryZone?.name ?? "Collect at office"}</strong></div>
            </div>
          </section>
          <section className="panel">
            <p className="eyebrow">Payment summary</p>
            <div className="summary-list">
              <div><span>Rental</span><strong>{formatMoney(booking.rentalAmount, booking.currency)}</strong></div>
              {Number(booking.driverAmount) > 0 && <div><span>Driver</span><strong>{formatMoney(booking.driverAmount, booking.currency)}</strong></div>}
              <div><span>Tax</span><strong>{formatMoney(booking.taxAmount, booking.currency)}</strong></div>
              <div><span>Deposit</span><strong>{formatMoney(booking.securityDeposit, booking.currency)}</strong></div>
              <div className="summary-total"><span>Paid total</span><strong>{formatMoney(booking.totalAmount, booking.currency)}</strong></div>
            </div>
            {!paymentSucceeded && (
              <form className="inline-form" onSubmit={recordOfflinePayment}>
                <input
                  minLength={2}
                  onChange={(event) => setOfflineReference(event.target.value)}
                  placeholder="Bank transfer reference"
                  required
                  value={offlineReference}
                />
                <button className="button button-dark" disabled={busy === "payment"} type="submit">Record payment</button>
              </form>
            )}
          </section>
        </div>

        <div className="operations-grid">
          <section className="panel operation-card">
            <span className="operation-number">01</span>
            <p className="eyebrow">Exact vehicle</p>
            <h2>{assignedVehicle ? `${assignedVehicle.make} ${assignedVehicle.model}` : "Assign a vehicle"}</h2>
            {assignedVehicle ? (
              <p>{assignedVehicle.registrationNumber} · {statusLabel(assignedVehicle.fuelType)}</p>
            ) : (
              <>
                <select onChange={(event) => setVehicleId(event.target.value)} value={vehicleId}>
                  <option value="">Choose an available vehicle</option>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.make} {vehicle.model} · {vehicle.registrationNumber}
                    </option>
                  ))}
                </select>
                <button className="button button-primary" disabled={!vehicleId || busy === "vehicle"} onClick={assignVehicle} type="button">
                  Assign and prepare
                </button>
              </>
            )}
          </section>

          <section className="panel operation-card">
            <span className="operation-number">02</span>
            <p className="eyebrow">Driver</p>
            <h2>{booking.driverAssignments?.[0]?.driver.email ?? "Assign manually"}</h2>
            {booking.driverAssignments?.[0] ? (
              <p>{statusLabel(booking.driverAssignments[0].status)} · {statusLabel(booking.driverAssignments[0].assignmentType)}</p>
            ) : booking.serviceType === "CHAUFFEUR" || booking.deliveryZone ? (
              <>
                <select onChange={(event) => setDriverId(event.target.value)} value={driverId}>
                  <option value="">Choose an available driver</option>
                  {drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>{driver.email}</option>
                  ))}
                </select>
                <button className="button button-dark" disabled={!driverId || busy === "driver"} onClick={assignDriver} type="button">
                  Assign driver
                </button>
              </>
            ) : (
              <p className="muted">No driver needed for office self-drive collection.</p>
            )}
          </section>
        </div>

        <section className="panel agreement-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">03 · Rental agreement</p>
              <h2>{booking.agreement ? statusLabel(booking.agreement.status) : "Prepare terms"}</h2>
            </div>
            {booking.agreement && (
              <span className={`status status-${booking.agreement.status.toLowerCase()}`}>
                {statusLabel(booking.agreement.status)}
              </span>
            )}
          </div>
          {booking.agreement?.status === "SIGNED" ? (
            <p className="signed-note">
              Signed by {booking.agreement.customerSignatureName} on{" "}
              {booking.agreement.signedAt && formatDateTime(booking.agreement.signedAt)}
            </p>
          ) : (
            <form className="agreement-editor" onSubmit={saveAgreement}>
              <label>
                Terms version
                <input required value={termsVersion} onChange={(event) => setTermsVersion(event.target.value)} />
              </label>
              <label>
                Agreement text
                <textarea minLength={100} required rows={14} value={terms} onChange={(event) => setTerms(event.target.value)} />
              </label>
              <button className="button button-dark" disabled={busy === "agreement"} type="submit">
                Send for customer signature
              </button>
            </form>
          )}
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">04 · Condition record</p>
              <h2>{inspectionType === "checkout" ? "Checkout inspection" : "Return inspection"}</h2>
            </div>
            <span className="role-pill">Mobile-friendly</span>
          </div>
          <form className="inspection-form" onSubmit={recordInspection}>
            <label>
              Inspection stage
              <select value={inspectionType} onChange={(event) => setInspectionType(event.target.value as "checkout" | "return")}>
                <option value="checkout">Checkout</option>
                <option value="return">Return</option>
              </select>
            </label>
            <label>
              Odometer (km)
              <input min={0} required step="0.1" type="number" value={odometer} onChange={(event) => setOdometer(event.target.value)} />
            </label>
            <label>
              {assignedVehicle?.fuelType === "ELECTRIC" ? "Battery level %" : "Fuel level %"}
              <input min={0} max={100} required type="number" value={energy} onChange={(event) => setEnergy(event.target.value)} />
            </label>
            <label className="span-2">
              Condition notes
              <textarea required rows={3} value={conditionNotes} onChange={(event) => setConditionNotes(event.target.value)} />
            </label>
            <label className="span-2">
              Evidence references
              <input required value={evidence} onChange={(event) => setEvidence(event.target.value)} />
              <small>Comma-separated secure file references or staff record identifiers.</small>
            </label>
            <button className="button button-primary span-2" disabled={!assignedVehicle || busy === "inspection"} type="submit">
              Record {inspectionType} inspection
            </button>
          </form>
          {booking.inspections && booking.inspections.length > 0 && (
            <div className="inspection-history">
              {booking.inspections.map((inspection) => (
                <div key={inspection.id}>
                  <strong>{statusLabel(inspection.inspectionType)}</strong>
                  <span>{inspection.odometerKm} km</span>
                  <span>{inspection.batteryPercentage ?? inspection.fuelPercentage}%</span>
                  <small>{formatDateTime(inspection.completedAt)}</small>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="completion-bar">
          <div>
            <p className="eyebrow">Final operation</p>
            <h2>{booking.status === "ACTIVE" ? "Customer returned the vehicle?" : "Ready to hand over?"}</h2>
            <p>
              {booking.status === "ACTIVE"
                ? "Record the return inspection before completing the rental."
                : "Vehicle, signed agreement, and checkout inspection are required."}
            </p>
          </div>
          {booking.status === "ACTIVE" || booking.status === "RETURN_INSPECTION" ? (
            <button
              className="button button-primary"
              disabled={booking.status !== "RETURN_INSPECTION" || busy === "return"}
              onClick={() =>
                void action(
                  "return",
                  `/admin/bookings/${params.id}/complete-return`,
                  { method: "POST" },
                  "Rental completed and vehicle returned to available inventory.",
                )
              }
              type="button"
            >
              Complete return
            </button>
          ) : booking.status !== "COMPLETED" ? (
            <button
              className="button button-primary"
              disabled={busy === "checkout"}
              onClick={() =>
                void action(
                  "checkout",
                  `/admin/bookings/${params.id}/complete-checkout`,
                  { method: "POST" },
                  "Checkout complete. Rental is now active.",
                )
              }
              type="button"
            >
              Complete checkout
            </button>
          ) : (
            <span className="status status-large status-completed">Completed</span>
          )}
        </section>
      </section>
    </main>
  );
}
