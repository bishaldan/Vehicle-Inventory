"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import { apiFetch, formatDateTime, statusLabel } from "@/lib/api";

type Assignment = {
  id: string;
  status: string;
  assignmentType: string;
  assignedAt: string;
  waitStartedAt?: string;
  notes?: string;
  booking: {
    id: string;
    reference: string;
    status: string;
    pickupAt: string;
    returnAt: string;
    serviceType: string;
    deliveryAddress?: string;
    category: { name: string };
    deliveryZone?: { name: string };
    user: {
      email: string;
      customerProfile?: {
        firstName: string;
        lastName: string;
        phone: string;
        address?: string;
      };
    };
    vehicleAssignments: {
      vehicle: {
        registrationNumber: string;
        make: string;
        model: string;
        color: string;
      };
    }[];
  };
};

const nextStatus: Record<string, { status: string; label: string }> = {
  ASSIGNED: { status: "EN_ROUTE", label: "Start journey to pickup" },
  EN_ROUTE: { status: "ARRIVED", label: "Mark arrived" },
  ARRIVED: { status: "WAITING", label: "Start waiting" },
  WAITING: { status: "TRIP_ACTIVE", label: "Customer met — start trip" },
  TRIP_ACTIVE: { status: "COMPLETED", label: "Complete assignment" },
};

export default function DriverDashboard() {
  const { loading: authLoading, session, user } = useAuth();
  const router = useRouter();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [tracking, setTracking] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const rows = await apiFetch<Assignment[]>(
        "/driver/assignments",
        {},
        session.accessToken,
      );
      setAssignments(rows);
      setSelected((current) => current || rows.find((item) => !["COMPLETED", "CANCELLED"].includes(item.status))?.id || rows[0]?.id || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load assignments");
    }
  }, [session]);

  useEffect(() => {
    if (authLoading) return;
    if (!session) router.replace("/auth/login?next=/driver");
    else if (user?.role !== "DRIVER") router.replace("/dashboard");
    else void load();
  }, [authLoading, session, user, router, load]);

  const assignment = useMemo(
    () => assignments.find((item) => item.id === selected) ?? null,
    [assignments, selected],
  );

  async function updateStatus(status: string) {
    if (!session || !assignment) return;
    setBusy("status");
    setError("");
    try {
      await apiFetch(
        `/driver/assignments/${assignment.id}/status`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        session.accessToken,
      );
      setMessage(`Assignment updated to ${statusLabel(status)}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update status");
    } finally {
      setBusy("");
    }
  }

  async function sendLocation(showMessage = true) {
    if (!session || !assignment) return;
    if (!navigator.geolocation) {
      setError("Location is not available on this device.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await apiFetch(
            `/driver/assignments/${assignment.id}/locations`,
            {
              method: "POST",
              body: JSON.stringify({
                latitude: Number(position.coords.latitude.toFixed(6)),
                longitude: Number(position.coords.longitude.toFixed(6)),
                accuracyMetres: Number(position.coords.accuracy.toFixed(2)),
                recordedAt: new Date().toISOString(),
              }),
            },
            session.accessToken,
          );
          if (showMessage) setMessage("Current location shared with operations.");
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : "Location update failed");
        }
      },
      (locationError) => setError(locationError.message),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  useEffect(() => {
    if (!tracking) return;
    void sendLocation(false);
    const interval = window.setInterval(() => void sendLocation(false), 60_000);
    return () => window.clearInterval(interval);
    // sendLocation deliberately follows the currently selected assignment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking, selected]);

  async function recordContact(channel: string) {
    if (!session || !assignment) return;
    const outcome = window.prompt("What happened when you contacted the customer?");
    if (!outcome) return;
    try {
      await apiFetch(
        `/driver/assignments/${assignment.id}/contact-attempts`,
        {
          method: "POST",
          body: JSON.stringify({ channel, outcome }),
        },
        session.accessToken,
      );
      setMessage(`${statusLabel(channel)} contact attempt recorded.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not record contact");
    }
  }

  async function requestNoShow() {
    if (!session || !assignment) return;
    const notes = window.prompt(
      "Describe the three-hour wait and contact attempts for administrator review:",
    );
    if (!notes) return;
    setBusy("no-show");
    try {
      await apiFetch(
        `/driver/assignments/${assignment.id}/no-show-request`,
        { method: "POST", body: JSON.stringify({ notes }) },
        session.accessToken,
      );
      setMessage("No-show cancellation sent to the administrator for review.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not submit request");
    } finally {
      setBusy("");
    }
  }

  if (authLoading || !session) return <div className="center-screen">Opening driver workspace…</div>;

  const profile = assignment?.booking.user.customerProfile;
  const vehicle = assignment?.booking.vehicleAssignments[0]?.vehicle;
  const next = assignment ? nextStatus[assignment.status] : undefined;
  const waitedMs = assignment?.waitStartedAt
    ? Date.now() - new Date(assignment.waitStartedAt).getTime()
    : 0;
  const canRequestNoShow = assignment?.status === "WAITING" && waitedMs >= 3 * 3_600_000;

  return (
    <main className="driver-shell">
      <SiteHeader compact />
      <section className="driver-layout">
        <aside className="driver-list">
          <div>
            <p className="eyebrow">Driver mobile</p>
            <h1>My assignments</h1>
          </div>
          {assignments.map((item) => (
            <button
              className={item.id === selected ? "driver-list-item active" : "driver-list-item"}
              key={item.id}
              onClick={() => setSelected(item.id)}
              type="button"
            >
              <span>{item.booking.reference}</span>
              <strong>{item.booking.category.name}</strong>
              <small>{formatDateTime(item.booking.pickupAt)}</small>
              <em>{statusLabel(item.status)}</em>
            </button>
          ))}
          {assignments.length === 0 && <p className="muted">No assignments yet.</p>}
        </aside>

        <div className="driver-main">
          {message && <div className="alert alert-success">{message}</div>}
          {error && <div className="alert alert-error">{error}</div>}
          {assignment ? (
            <>
              <div className="driver-heading">
                <div>
                  <p className="eyebrow">{statusLabel(assignment.assignmentType)}</p>
                  <h1>{assignment.booking.reference}</h1>
                </div>
                <span className={`status status-large status-${assignment.status.toLowerCase()}`}>
                  {statusLabel(assignment.status)}
                </span>
              </div>

              <section className="driver-journey">
                <div>
                  <span>Pickup</span>
                  <strong>{formatDateTime(assignment.booking.pickupAt)}</strong>
                  <p>{assignment.booking.deliveryZone?.name ?? "Rental office"}</p>
                </div>
                <i>→</i>
                <div>
                  <span>Return</span>
                  <strong>{formatDateTime(assignment.booking.returnAt)}</strong>
                  <p>Rental office</p>
                </div>
              </section>

              <div className="driver-card-grid">
                <section className="panel">
                  <p className="eyebrow">Customer</p>
                  <h2>{profile ? `${profile.firstName} ${profile.lastName}` : assignment.booking.user.email}</h2>
                  <p>{profile?.phone ?? assignment.booking.user.email}</p>
                  <div className="action-row">
                    {profile?.phone && (
                      <a className="button button-dark" href={`tel:${profile.phone}`}>Call customer</a>
                    )}
                    {profile?.phone && (
                      <a className="button button-outline" href={`https://wa.me/${profile.phone.replace(/\\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>
                    )}
                  </div>
                </section>
                <section className="panel">
                  <p className="eyebrow">Assigned vehicle</p>
                  {vehicle ? (
                    <>
                      <h2>{vehicle.make} {vehicle.model}</h2>
                      <p>{vehicle.color} · {vehicle.registrationNumber}</p>
                    </>
                  ) : (
                    <p className="muted">Staff has not assigned the vehicle yet.</p>
                  )}
                </section>
              </div>

              <section className="panel driver-actions">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">Live operation</p>
                    <h2>Update the journey</h2>
                  </div>
                  <label className="tracking-toggle">
                    <input
                      checked={tracking}
                      disabled={!["EN_ROUTE", "ARRIVED", "WAITING", "TRIP_ACTIVE"].includes(assignment.status)}
                      onChange={(event) => setTracking(event.target.checked)}
                      type="checkbox"
                    />
                    <span>Live tracking</span>
                  </label>
                </div>
                {next && (
                  <button
                    className="button button-primary button-wide"
                    disabled={busy === "status"}
                    onClick={() => void updateStatus(next.status)}
                    type="button"
                  >
                    {busy === "status" ? "Updating…" : next.label}
                  </button>
                )}
                <button className="button button-outline button-wide" onClick={() => void sendLocation()} type="button">
                  Share current location
                </button>
                {assignment.status === "WAITING" && (
                  <div className="wait-box">
                    <strong>Customer not present?</strong>
                    <p>Record contact attempts. After three hours, request administrator cancellation.</p>
                    <div className="action-row">
                      <button className="button button-outline" onClick={() => void recordContact("PHONE")} type="button">Record phone call</button>
                      <button className="button button-outline" onClick={() => void recordContact("WHATSAPP")} type="button">Record WhatsApp</button>
                      <button
                        className="button button-danger"
                        disabled={!canRequestNoShow || busy === "no-show"}
                        onClick={() => void requestNoShow()}
                        type="button"
                      >
                        {canRequestNoShow ? "Request no-show cancellation" : "Available after 3 hours"}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="empty-state">
              <h2>You are all caught up.</h2>
              <p>New assignments will appear here when staff selects you.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
