"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import {
  apiFetch,
  formatDateTime,
  formatMoney,
  statusLabel,
} from "@/lib/api";

type Eligibility = {
  profileComplete: boolean;
  identityVerified?: boolean;
  drivingLicenceVerified?: boolean;
  chauffeurEligible: boolean;
  selfDriveEligible: boolean;
  reasons: string[];
};

type Profile = {
  customerType: "NEPALI" | "FOREIGN";
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  nationality: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  licenceFirstIssuedAt?: string;
};

type DocumentRecord = {
  id: string;
  documentType: string;
  originalName: string;
  status: string;
  reviewNotes?: string;
  expiryDate?: string;
  createdAt: string;
};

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
  deliveryZone?: { name: string };
  payments: { status: string; provider: string; paidAt?: string }[];
};

const blankProfile: Profile = {
  customerType: "NEPALI",
  firstName: "",
  lastName: "",
  phone: "",
  dateOfBirth: "",
  nationality: "Nepal",
  address: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  licenceFirstIssuedAt: "",
};

export default function AccountPage() {
  const { loading: authLoading, session, user } = useAuth();
  const router = useRouter();
  const [view, setView] = useState("overview");
  const [profile, setProfile] = useState<Profile>(blankProfile);
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const [profileResponse, documentResponse, bookingResponse] =
        await Promise.all([
          apiFetch<{ profile: Profile | null; eligibility: Eligibility }>(
            "/customers/me/profile",
            {},
            session.accessToken,
          ),
          apiFetch<DocumentRecord[]>(
            "/customers/me/documents",
            {},
            session.accessToken,
          ),
          apiFetch<Booking[]>("/bookings", {}, session.accessToken),
        ]);
      if (profileResponse.profile) {
        setProfile({
          ...blankProfile,
          ...profileResponse.profile,
          dateOfBirth: profileResponse.profile.dateOfBirth.slice(0, 10),
          licenceFirstIssuedAt:
            profileResponse.profile.licenceFirstIssuedAt?.slice(0, 10) ?? "",
        });
      }
      setEligibility(profileResponse.eligibility);
      setDocuments(documentResponse);
      setBookings(bookingResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load account");
    }
  }, [session]);

  useEffect(() => {
    if (authLoading) return;
    if (!session) router.replace("/auth/login?next=/account");
    else if (user?.role !== "CUSTOMER") router.replace("/dashboard");
    else void load();
  }, [authLoading, session, user, router, load]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("view");
    if (requested) setView(requested);
  }, []);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(
        "/customers/me/profile",
        {
          method: "PUT",
          body: JSON.stringify({
            ...profile,
            licenceFirstIssuedAt: profile.licenceFirstIssuedAt || undefined,
            address: profile.address || undefined,
            emergencyContactName: profile.emergencyContactName || undefined,
            emergencyContactPhone: profile.emergencyContactPhone || undefined,
          }),
        },
        session.accessToken,
      );
      setMessage("Profile saved successfully.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  async function uploadDocument(
    documentType: string,
    file: File,
    expiryDate?: string,
  ) {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const intent = await apiFetch<{
        document: DocumentRecord;
        upload: {
          method: string;
          url: string;
          headers: Record<string, string>;
        };
      }>(
        "/customers/me/documents/upload-intent",
        {
          method: "POST",
          body: JSON.stringify({
            documentType,
            originalName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            expiryDate: expiryDate || undefined,
          }),
        },
        session.accessToken,
      );
      const upload = await fetch(intent.upload.url, {
        method: intent.upload.method,
        headers: intent.upload.headers,
        body: file,
      });
      if (!upload.ok) throw new Error("Private file upload failed");
      await apiFetch(
        `/customers/me/documents/${intent.document.id}/complete`,
        { method: "POST" },
        session.accessToken,
      );
      setMessage("Document uploaded securely and sent for staff review.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Document upload failed");
    } finally {
      setBusy(false);
    }
  }

  if (authLoading || !session) {
    return <div className="center-screen">Loading your account…</div>;
  }

  const activeBookings = bookings.filter(
    (booking) => !["COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"].includes(booking.status),
  );

  return (
    <main>
      <SiteHeader compact />
      <section className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <div>
            <p className="eyebrow">Customer portal</p>
            <h2>{profile.firstName || user?.email.split("@")[0]}</h2>
            <span className="role-pill">Customer</span>
          </div>
          <nav className="side-nav">
            {[
              ["overview", "Overview"],
              ["bookings", "My bookings"],
              ["profile", "Profile & eligibility"],
              ["documents", "Documents"],
            ].map(([key, label]) => (
              <button
                className={view === key ? "active" : ""}
                key={key}
                onClick={() => setView(key)}
                type="button"
              >
                {label}
              </button>
            ))}
          </nav>
          <Link className="button button-primary" href="/">
            Book another vehicle
          </Link>
        </aside>
        <div className="dashboard-main">
          {message && <div className="alert alert-success">{message}</div>}
          {error && <div className="alert alert-error">{error}</div>}

          {view === "overview" && (
            <>
              <div className="dashboard-heading">
                <div>
                  <p className="eyebrow">Account overview</p>
                  <h1>Your next journey starts here.</h1>
                </div>
                <Link className="button button-dark" href="/">
                  Find a vehicle
                </Link>
              </div>
              <div className="stat-grid">
                <article><span>Upcoming or active</span><strong>{activeBookings.length}</strong><small>bookings</small></article>
                <article><span>Documents</span><strong>{documents.filter((item) => item.status === "VERIFIED").length}/{documents.length}</strong><small>verified</small></article>
                <article><span>Self-drive</span><strong>{eligibility?.selfDriveEligible ? "Ready" : "Action needed"}</strong><small>eligibility</small></article>
              </div>
              {!eligibility?.selfDriveEligible && (
                <div className="callout">
                  <div>
                    <p className="eyebrow">Complete before self-drive payment</p>
                    <h2>Finish your verification.</h2>
                    <p>{eligibility?.reasons?.join(" · ")}</p>
                  </div>
                  <button className="button button-outline" onClick={() => setView("profile")} type="button">
                    Review setup
                  </button>
                </div>
              )}
              <BookingList bookings={activeBookings.slice(0, 3)} onRefresh={load} token={session.accessToken} />
            </>
          )}

          {view === "bookings" && (
            <>
              <div className="dashboard-heading">
                <div><p className="eyebrow">Rental history</p><h1>My bookings</h1></div>
              </div>
              <BookingList bookings={bookings} onRefresh={load} token={session.accessToken} />
            </>
          )}

          {view === "profile" && (
            <>
              <div className="dashboard-heading">
                <div><p className="eyebrow">Identity and contact</p><h1>Customer profile</h1></div>
              </div>
              <form className="panel form-panel" onSubmit={saveProfile}>
                <div className="form-grid form-grid-wide">
                  <label>Customer type<select value={profile.customerType} onChange={(event) => setProfile({ ...profile, customerType: event.target.value as Profile["customerType"], nationality: event.target.value === "NEPALI" ? "Nepal" : profile.nationality })}><option value="NEPALI">Nepali</option><option value="FOREIGN">Foreign visitor</option></select></label>
                  <label>Nationality<input required value={profile.nationality} onChange={(event) => setProfile({ ...profile, nationality: event.target.value })} /></label>
                  <label>First name<input required value={profile.firstName} onChange={(event) => setProfile({ ...profile, firstName: event.target.value })} /></label>
                  <label>Last name<input required value={profile.lastName} onChange={(event) => setProfile({ ...profile, lastName: event.target.value })} /></label>
                  <label>Phone<input required value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} /></label>
                  <label>Date of birth<input required type="date" value={profile.dateOfBirth} onChange={(event) => setProfile({ ...profile, dateOfBirth: event.target.value })} /></label>
                  <label>Driving licence first issued<input type="date" value={profile.licenceFirstIssuedAt} onChange={(event) => setProfile({ ...profile, licenceFirstIssuedAt: event.target.value })} /></label>
                  <label>Emergency contact name<input value={profile.emergencyContactName} onChange={(event) => setProfile({ ...profile, emergencyContactName: event.target.value })} /></label>
                  <label>Emergency contact phone<input value={profile.emergencyContactPhone} onChange={(event) => setProfile({ ...profile, emergencyContactPhone: event.target.value })} /></label>
                  <label className="full-field">Address<textarea value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} /></label>
                </div>
                <button className="button button-dark" disabled={busy} type="submit">{busy ? "Saving…" : "Save profile"}</button>
              </form>
            </>
          )}

          {view === "documents" && (
            <>
              <div className="dashboard-heading">
                <div><p className="eyebrow">Private verification</p><h1>Documents</h1></div>
              </div>
              <DocumentUploader
                busy={busy}
                customerType={profile.customerType}
                onUpload={uploadDocument}
              />
              <div className="table-panel">
                <table>
                  <thead><tr><th>Document</th><th>File</th><th>Status</th><th>Submitted</th></tr></thead>
                  <tbody>
                    {documents.map((document) => (
                      <tr key={document.id}>
                        <td>{statusLabel(document.documentType)}</td>
                        <td>{document.originalName}</td>
                        <td><span className={`status status-${document.status.toLowerCase()}`}>{statusLabel(document.status)}</span>{document.reviewNotes && <small className="table-note">{document.reviewNotes}</small>}</td>
                        <td>{formatDateTime(document.createdAt)}</td>
                      </tr>
                    ))}
                    {documents.length === 0 && <tr><td colSpan={4}>No documents uploaded yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function DocumentUploader({
  customerType,
  busy,
  onUpload,
}: {
  customerType: string;
  busy: boolean;
  onUpload(type: string, file: File, expiry?: string): Promise<void>;
}) {
  const [type, setType] = useState(
    customerType === "NEPALI" ? "CITIZENSHIP" : "PASSPORT",
  );
  const [file, setFile] = useState<File | null>(null);
  const [expiry, setExpiry] = useState("");
  return (
    <form
      className="panel upload-panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (file) void onUpload(type, file, expiry);
      }}
    >
      <label>Document type<select value={type} onChange={(event) => setType(event.target.value)}>{(customerType === "NEPALI" ? ["CITIZENSHIP", "NATIONAL_ID", "DRIVING_LICENSE"] : ["PASSPORT", "VISA", "DRIVING_LICENSE", "INTERNATIONAL_DRIVING_PERMIT"]).map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}</select></label>
      <label>Expiry date (if applicable)<input type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} /></label>
      <label>PDF, JPEG, or PNG<input accept=".pdf,image/jpeg,image/png" required type="file" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
      <button className="button button-dark" disabled={busy || !file} type="submit">Upload securely</button>
    </form>
  );
}

function BookingList({
  bookings,
  token,
  onRefresh,
}: {
  bookings: Booking[];
  token: string;
  onRefresh(): Promise<void>;
}) {
  const [error, setError] = useState("");
  async function requestCancellation(booking: Booking) {
    const reason = window.prompt("Why would you like to cancel this booking?");
    if (!reason) return;
    try {
      await apiFetch(
        `/bookings/${booking.id}/cancellation-requests`,
        { method: "POST", body: JSON.stringify({ reason }) },
        token,
      );
      await onRefresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Cancellation request failed");
    }
  }
  return (
    <div className="booking-list">
      {error && <div className="alert alert-error">{error}</div>}
      {bookings.map((booking) => (
        <article className="booking-row" key={booking.id}>
          <div className="booking-date"><strong>{new Date(booking.pickupAt).getDate()}</strong><span>{new Date(booking.pickupAt).toLocaleString("en", { month: "short" })}</span></div>
          <div className="booking-info">
            <span className={`status status-${booking.status.toLowerCase()}`}>{statusLabel(booking.status)}</span>
            <h3><Link href={`/account/bookings/${booking.id}`}>{booking.category.name}</Link></h3>
            <p>{booking.reference} · {statusLabel(booking.serviceType)}</p>
            <small>{formatDateTime(booking.pickupAt)} → {formatDateTime(booking.returnAt)}</small>
          </div>
          <div className="booking-total"><span>Total</span><strong>{formatMoney(booking.totalAmount, booking.currency)}</strong>{["CONFIRMED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(booking.status) && <button className="text-link danger-link" onClick={() => void requestCancellation(booking)} type="button">Request cancellation</button>}</div>
        </article>
      ))}
      {bookings.length === 0 && <div className="empty-state"><h2>No bookings yet</h2><p>Search available categories to begin.</p><Link className="button button-primary" href="/">Find a vehicle</Link></div>}
    </div>
  );
}
