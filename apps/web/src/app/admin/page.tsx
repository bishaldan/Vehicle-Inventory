"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import {
  apiFetch,
  formatDateTime,
  formatMoney,
  statusLabel,
} from "@/lib/api";

type Booking = {
  id: string;
  reference: string;
  status: string;
  serviceType: string;
  currency: string;
  pickupAt: string;
  returnAt: string;
  totalAmount: string;
  category: { name: string };
  user: {
    email: string;
    customerProfile?: { firstName: string; lastName: string; phone: string };
  };
};

type Vehicle = {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  manufactureYear: number;
  fuelType: string;
  status: string;
  category: { name: string; slug: string };
};

type DocumentRecord = {
  id: string;
  documentType: string;
  originalName: string;
  status: string;
  createdAt: string;
  user: {
    email: string;
    customerProfile?: { firstName: string; lastName: string };
  };
};

type NoShowRequest = {
  id: string;
  status: string;
  submittedAt: string;
  notes: string;
  booking: { id: string; reference: string; user: { email: string } };
};

type Refund = {
  id: string;
  status: string;
  amount: string;
  currency: string;
  booking: { id: string; reference: string };
};

type ReportSummary = {
  range: { from: string; to: string };
  revenueByCurrency: {
    currency: string;
    amount: string;
    paymentCount: number;
  }[];
  bookingStatus: { status: string; count: number }[];
  vehicleStatus: { status: string; count: number }[];
  attention: {
    pendingDocuments: number;
    pendingRefunds: number;
    pendingNoShows: number;
  };
  newCustomers: number;
};

type AuditEvent = {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  createdAt: string;
  actor?: { email: string; role: string };
};

const views = [
  ["overview", "Overview"],
  ["bookings", "Bookings"],
  ["fleet", "Fleet"],
  ["documents", "Documents"],
  ["exceptions", "Exceptions"],
  ["reports", "Reports & audit"],
] as const;

export default function AdminDashboard() {
  const { loading: authLoading, session, user } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<(typeof views)[number][0]>("overview");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [noShows, setNoShows] = useState<NoShowRequest[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    setError("");
    const token = session.accessToken;
    try {
      const [bookingRows, vehicleRows, documentRows, noShowRows, refundRows] =
        await Promise.all([
          apiFetch<Booking[]>("/admin/bookings", {}, token),
          apiFetch<Vehicle[]>("/admin/vehicles", {}, token),
          apiFetch<DocumentRecord[]>(
            "/admin/customer-documents?status=PENDING_REVIEW",
            {},
            token,
          ),
          apiFetch<NoShowRequest[]>("/admin/no-show-requests", {}, token),
          apiFetch<Refund[]>("/admin/refunds", {}, token),
        ]);
      setBookings(bookingRows);
      setVehicles(vehicleRows);
      setDocuments(documentRows);
      setNoShows(noShowRows);
      setRefunds(refundRows);
      if (user?.role === "ADMIN") {
        const [summary, auditRows] = await Promise.all([
          apiFetch<ReportSummary>("/admin/reports/summary", {}, token),
          apiFetch<AuditEvent[]>("/admin/reports/audit", {}, token),
        ]);
        setReport(summary);
        setAudit(auditRows);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load operations");
    }
  }, [session, user?.role]);

  useEffect(() => {
    if (authLoading) return;
    if (!session) router.replace("/auth/login?next=/admin");
    else if (!["ADMIN", "STAFF"].includes(user?.role ?? "")) {
      router.replace("/dashboard");
    } else void load();
  }, [authLoading, session, user, router, load]);

  const visibleBookings = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return bookings;
    return bookings.filter((booking) =>
      [
        booking.reference,
        booking.status,
        booking.category.name,
        booking.user.email,
        booking.user.customerProfile?.firstName,
        booking.user.customerProfile?.lastName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [bookings, filter]);

  const activeStatuses = new Set([
    "CONFIRMED",
    "PREPARING",
    "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY",
    "ACTIVE",
    "RETURN_INSPECTION",
  ]);
  const activeBookings = bookings.filter((item) => activeStatuses.has(item.status));
  const availableVehicles = vehicles.filter((item) => item.status === "AVAILABLE");
  const pendingNoShows = noShows.filter((item) => item.status === "PENDING");
  const pendingRefunds = refunds.filter((item) =>
    ["PENDING", "PROCESSING"].includes(item.status),
  );

  async function reviewDocument(id: string, status: "VERIFIED" | "REJECTED") {
    if (!session) return;
    const notes =
      status === "REJECTED"
        ? window.prompt("Give the customer a clear reason for rejection:")
        : undefined;
    if (status === "REJECTED" && !notes) return;
    setBusy(id);
    try {
      await apiFetch(
        `/admin/customer-documents/${id}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({ status, reviewNotes: notes }),
        },
        session.accessToken,
      );
      setMessage(`Document ${status === "VERIFIED" ? "verified" : "rejected"}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Review failed");
    } finally {
      setBusy("");
    }
  }

  async function openDocument(id: string) {
    if (!session) return;
    try {
      const download = await apiFetch<{ url: string }>(
        `/admin/customer-documents/${id}/download-url`,
        {},
        session.accessToken,
      );
      window.open(download.url, "_blank", "noopener,noreferrer");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open document");
    }
  }

  async function reviewNoShow(id: string, approved: boolean) {
    if (!session) return;
    const reviewNotes = window.prompt(
      approved ? "Approval notes (optional):" : "Why is this request rejected?",
    );
    if (!approved && !reviewNotes) return;
    setBusy(id);
    try {
      await apiFetch(
        `/admin/no-show-requests/${id}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({ approved, reviewNotes: reviewNotes || undefined }),
        },
        session.accessToken,
      );
      setMessage(`No-show request ${approved ? "approved" : "rejected"}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Review failed");
    } finally {
      setBusy("");
    }
  }

  async function processNotifications() {
    if (!session) return;
    setBusy("notifications");
    try {
      const result = await apiFetch<{ processed: number }>(
        "/admin/notifications/process",
        { method: "POST" },
        session.accessToken,
      );
      setMessage(`Email queue processed${Number.isFinite(result.processed) ? `: ${result.processed} item(s)` : ""}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not process email queue");
    } finally {
      setBusy("");
    }
  }

  if (authLoading || !session) {
    return <div className="center-screen">Opening operations…</div>;
  }

  return (
    <main>
      <SiteHeader compact />
      <section className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <div>
            <p className="eyebrow">Rental operations</p>
            <h2>Control centre</h2>
            <span className="role-pill">{statusLabel(user?.role ?? "staff")}</span>
          </div>
          <nav className="side-nav">
            {views
              .filter(([key]) => key !== "reports" || user?.role === "ADMIN")
              .map(([key, label]) => (
              <button
                className={view === key ? "active" : ""}
                key={key}
                onClick={() => setView(key)}
                type="button"
              >
                {label}
                {key === "documents" && documents.length > 0 && (
                  <span>{documents.length}</span>
                )}
                {key === "exceptions" && pendingNoShows.length > 0 && (
                  <span>{pendingNoShows.length}</span>
                )}
              </button>
              ))}
          </nav>
          {user?.role === "ADMIN" && (
            <Link className="button button-dark" href="/admin/setup">
              System setup
            </Link>
          )}
          <button
            className="button button-outline"
            disabled={busy === "notifications"}
            onClick={() => void processNotifications()}
            type="button"
          >
            {busy === "notifications" ? "Sending…" : "Process email queue"}
          </button>
        </aside>

        <div className="dashboard-main">
          {message && <div className="alert alert-success">{message}</div>}
          {error && <div className="alert alert-error">{error}</div>}

          {view === "overview" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Today at a glance</p>
                  <h1>Keep every journey moving.</h1>
                </div>
                <button className="button button-dark" onClick={() => void load()} type="button">
                  Refresh
                </button>
              </div>
              <div className="stat-grid">
                <article>
                  <span>Active operations</span>
                  <strong>{activeBookings.length}</strong>
                  <small>confirmed through return</small>
                </article>
                <article>
                  <span>Ready fleet</span>
                  <strong>{availableVehicles.length}/{vehicles.length}</strong>
                  <small>vehicles available</small>
                </article>
                <article>
                  <span>Needs attention</span>
                  <strong>{documents.length + pendingNoShows.length + pendingRefunds.length}</strong>
                  <small>documents and exceptions</small>
                </article>
              </div>
              <div className="panel">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">Next departures</p>
                    <h2>Upcoming bookings</h2>
                  </div>
                  <button className="text-button" onClick={() => setView("bookings")} type="button">
                    View all →
                  </button>
                </div>
                <BookingTable bookings={activeBookings.slice(0, 6)} />
              </div>
            </>
          )}

          {view === "bookings" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Bookings</p>
                  <h1>Rental pipeline</h1>
                </div>
                <input
                  className="search-input"
                  onChange={(event) => setFilter(event.target.value)}
                  placeholder="Search reference, customer, status…"
                  value={filter}
                />
              </div>
              <div className="panel">
                <BookingTable bookings={visibleBookings} />
              </div>
            </>
          )}

          {view === "fleet" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Inventory</p>
                  <h1>Vehicle fleet</h1>
                </div>
                <div className="action-row">
                  <span className="role-pill">{vehicles.length} vehicles</span>
                  {user?.role === "ADMIN" && <Link className="button button-dark" href="/admin/setup#fleet">Add vehicle</Link>}
                </div>
              </div>
              <div className="fleet-grid">
                {vehicles.map((vehicle) => (
                  <article className="fleet-card" key={vehicle.id}>
                    <div className="fleet-photo">
                      <img
                        alt={`${vehicle.make} ${vehicle.model}`}
                        src={vehicleCategoryImages[vehicle.category.slug] ?? "/images/vehicles/city-sedan.jpg"}
                      />
                    </div>
                    <div className="fleet-card-top">
                      <span className="vehicle-monogram">
                        {vehicle.make.slice(0, 1)}{vehicle.model.slice(0, 1)}
                      </span>
                      <span className={`status status-${vehicle.status.toLowerCase()}`}>
                        {statusLabel(vehicle.status)}
                      </span>
                    </div>
                    <h2>{vehicle.make} {vehicle.model}</h2>
                    <p>{vehicle.manufactureYear} · {statusLabel(vehicle.fuelType)} · {vehicle.category.name}</p>
                    <strong>{vehicle.registrationNumber}</strong>
                  </article>
                ))}
                {vehicles.length === 0 && (
                  <div className="empty-state">No vehicles have been added yet.</div>
                )}
              </div>
            </>
          )}

          {view === "documents" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Identity and licence checks</p>
                  <h1>Document review</h1>
                </div>
                <span className="role-pill">{documents.length} pending</span>
              </div>
              <div className="review-list">
                {documents.map((document) => (
                  <article className="review-card" key={document.id}>
                    <div>
                      <span className="status status-pending_review">Pending review</span>
                      <h2>{statusLabel(document.documentType)}</h2>
                      <p>
                        {document.user.customerProfile
                          ? `${document.user.customerProfile.firstName} ${document.user.customerProfile.lastName}`
                          : document.user.email}
                      </p>
                      <small>{document.originalName} · {formatDateTime(document.createdAt)}</small>
                    </div>
                    <div className="action-row">
                      <button className="button button-outline" onClick={() => void openDocument(document.id)} type="button">
                        Open file
                      </button>
                      <button disabled={busy === document.id} className="button button-dark" onClick={() => void reviewDocument(document.id, "VERIFIED")} type="button">
                        Verify
                      </button>
                      <button disabled={busy === document.id} className="button button-danger" onClick={() => void reviewDocument(document.id, "REJECTED")} type="button">
                        Reject
                      </button>
                    </div>
                  </article>
                ))}
                {documents.length === 0 && (
                  <div className="empty-state">All customer documents are reviewed.</div>
                )}
              </div>
            </>
          )}

          {view === "exceptions" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Administrator review</p>
                  <h1>Exceptions and refunds</h1>
                </div>
              </div>
              <div className="detail-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>No-show requests</h2>
                    <span className="role-pill">{pendingNoShows.length} pending</span>
                  </div>
                  <div className="review-list compact-list">
                    {noShows.map((request) => (
                      <article className="review-card" key={request.id}>
                        <div>
                          <span className={`status status-${request.status.toLowerCase()}`}>{statusLabel(request.status)}</span>
                          <h3>{request.booking.reference}</h3>
                          <p>{request.booking.user.email}</p>
                          <small>{request.notes}</small>
                        </div>
                        {request.status === "PENDING" && user?.role === "ADMIN" && (
                          <div className="action-row">
                            <button disabled={busy === request.id} className="button button-dark" onClick={() => void reviewNoShow(request.id, true)} type="button">Approve</button>
                            <button disabled={busy === request.id} className="button button-danger" onClick={() => void reviewNoShow(request.id, false)} type="button">Reject</button>
                          </div>
                        )}
                      </article>
                    ))}
                    {noShows.length === 0 && <p className="muted">No no-show requests.</p>}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Refund queue</h2>
                    <span className="role-pill">{pendingRefunds.length} open</span>
                  </div>
                  <div className="summary-list">
                    {refunds.map((refund) => (
                      <div key={refund.id}>
                        <span>
                          <Link href={`/admin/bookings/${refund.booking.id}`}>{refund.booking.reference}</Link>
                          <small className="block">{statusLabel(refund.status)}</small>
                        </span>
                        <strong>{formatMoney(refund.amount, refund.currency)}</strong>
                      </div>
                    ))}
                    {refunds.length === 0 && <p className="muted">No refunds in the queue.</p>}
                  </div>
                </section>
              </div>
            </>
          )}

          {view === "reports" && user?.role === "ADMIN" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Last 30 days</p>
                  <h1>Reports and audit</h1>
                </div>
                <button className="button button-dark" onClick={() => void load()} type="button">
                  Refresh report
                </button>
              </div>
              <div className="stat-grid">
                {["NPR", "USD"].map((currency) => {
                  const revenue = report?.revenueByCurrency.find(
                    (item) => item.currency === currency,
                  );
                  return (
                    <article key={currency}>
                      <span>{currency} payment volume</span>
                      <strong>{formatMoney(revenue?.amount ?? 0, currency)}</strong>
                      <small>{revenue?.paymentCount ?? 0} successful payments</small>
                    </article>
                  );
                })}
                <article>
                  <span>New customers</span>
                  <strong>{report?.newCustomers ?? 0}</strong>
                  <small>profiles created</small>
                </article>
              </div>
              <div className="report-grid">
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Booking status</h2>
                  </div>
                  <div className="metric-list">
                    {report?.bookingStatus.map((item) => (
                      <div key={item.status}>
                        <span>{statusLabel(item.status)}</span>
                        <strong>{item.count}</strong>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Fleet status</h2>
                  </div>
                  <div className="metric-list">
                    {report?.vehicleStatus.map((item) => (
                      <div key={item.status}>
                        <span>{statusLabel(item.status)}</span>
                        <strong>{item.count}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">Traceability</p>
                    <h2>Recent audit events</h2>
                  </div>
                  <span className="role-pill">Up to 500 events</span>
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th></tr>
                    </thead>
                    <tbody>
                      {audit.map((event) => (
                        <tr key={event.id}>
                          <td>{formatDateTime(event.createdAt)}</td>
                          <td>{event.actor?.email ?? "System"}<small>{event.actor && statusLabel(event.actor.role)}</small></td>
                          <td>{statusLabel(event.action)}</td>
                          <td>{event.entityType}<small>{event.entityId ?? "—"}</small></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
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

function BookingTable({ bookings }: { bookings: Booking[] }) {
  if (bookings.length === 0) {
    return <div className="empty-state">No bookings match this view.</div>;
  }

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Booking</th>
            <th>Customer</th>
            <th>Pickup</th>
            <th>Status</th>
            <th>Total</th>
            <th aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {bookings.map((booking) => (
            <tr key={booking.id}>
              <td>
                <strong>{booking.reference}</strong>
                <small>{booking.category.name} · {statusLabel(booking.serviceType)}</small>
              </td>
              <td>
                {booking.user.customerProfile
                  ? `${booking.user.customerProfile.firstName} ${booking.user.customerProfile.lastName}`
                  : booking.user.email}
              </td>
              <td>{formatDateTime(booking.pickupAt)}</td>
              <td>
                <span className={`status status-${booking.status.toLowerCase()}`}>
                  {statusLabel(booking.status)}
                </span>
              </td>
              <td>{formatMoney(booking.totalAmount, booking.currency)}</td>
              <td><Link className="row-link" href={`/admin/bookings/${booking.id}`}>Open →</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
