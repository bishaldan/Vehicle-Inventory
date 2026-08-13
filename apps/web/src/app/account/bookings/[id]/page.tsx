"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import { apiFetch, formatDateTime, formatMoney, statusLabel } from "@/lib/api";

type BookingDetail = {
  id: string;
  reference: string;
  status: string;
  currency: string;
  serviceType: string;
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
  payments: { id: string; status: string; provider: string; paidAt?: string }[];
};

type Agreement = {
  id: string;
  status: string;
  termsVersion: string;
  termsSnapshot: string;
  customerSignatureName?: string;
  signedAt?: string;
};

export default function CustomerBookingDetail() {
  const params = useParams<{ id: string }>();
  const { loading, session } = useAuth();
  const router = useRouter();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [signatureName, setSignatureName] = useState("");
  const [signatureData, setSignatureData] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!session) return;
    try {
      const detail = await apiFetch<BookingDetail>(
        `/bookings/${params.id}`,
        {},
        session.accessToken,
      );
      setBooking(detail);
      const rentalAgreement = await apiFetch<Agreement>(
        `/bookings/${params.id}/agreement`,
        {},
        session.accessToken,
      ).catch(() => null);
      setAgreement(rentalAgreement);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load booking");
    }
  }, [session, params.id]);

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace(`/auth/login?next=/account/bookings/${params.id}`);
    else void load();
  }, [loading, session, router, params.id, load]);

  async function sign(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    try {
      await apiFetch(
        `/bookings/${params.id}/agreement/sign`,
        {
          method: "POST",
          body: JSON.stringify({
            accepted: true,
            signatureName,
            signatureData: signatureData || `typed:${signatureName}`,
          }),
        },
        session.accessToken,
      );
      setMessage("Rental agreement signed successfully.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign agreement");
    }
  }

  if (!booking) return <div className="center-screen">{error || "Loading booking…"}</div>;

  return (
    <main>
      <SiteHeader compact />
      <section className="detail-page">
        <Link className="back-link" href="/account?view=bookings">← All bookings</Link>
        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}
        <div className="detail-heading">
          <div>
            <p className="eyebrow">{booking.reference}</p>
            <h1>{booking.category.name}</h1>
            <p>{formatDateTime(booking.pickupAt)} → {formatDateTime(booking.returnAt)}</p>
          </div>
          <span className={`status status-large status-${booking.status.toLowerCase()}`}>{statusLabel(booking.status)}</span>
        </div>
        <div className="detail-grid">
          <section className="panel">
            <h2>Rental summary</h2>
            <div className="summary-list">
              <div><span>Service</span><strong>{statusLabel(booking.serviceType)}</strong></div>
              <div><span>Delivery</span><strong>{booking.deliveryZone?.name ?? "Rental office"}</strong></div>
              <div><span>Vehicle rental</span><strong>{formatMoney(booking.rentalAmount, booking.currency)}</strong></div>
              {Number(booking.driverAmount) > 0 && <div><span>Driver</span><strong>{formatMoney(booking.driverAmount, booking.currency)}</strong></div>}
              {Number(booking.deliveryAmount) > 0 && <div><span>Delivery fee</span><strong>{formatMoney(booking.deliveryAmount, booking.currency)}</strong></div>}
              <div><span>Tax</span><strong>{formatMoney(booking.taxAmount, booking.currency)}</strong></div>
              {Number(booking.securityDeposit) > 0 && <div><span>Refundable deposit</span><strong>{formatMoney(booking.securityDeposit, booking.currency)}</strong></div>}
              <div className="summary-total"><span>Total</span><strong>{formatMoney(booking.totalAmount, booking.currency)}</strong></div>
            </div>
          </section>
          <section className="panel">
            <h2>Payment</h2>
            {booking.payments.map((payment) => (
              <div className="payment-record" key={payment.id}>
                <span className={`status status-${payment.status.toLowerCase()}`}>{statusLabel(payment.status)}</span>
                <strong>{statusLabel(payment.provider)}</strong>
                <small>{payment.paidAt ? formatDateTime(payment.paidAt) : "Awaiting confirmation"}</small>
              </div>
            ))}
          </section>
        </div>
        <section className="panel agreement-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Rental agreement</p><h2>{agreement ? `Terms ${agreement.termsVersion}` : "Not prepared yet"}</h2></div>
            {agreement && <span className={`status status-${agreement.status.toLowerCase()}`}>{statusLabel(agreement.status)}</span>}
          </div>
          {agreement ? (
            <>
              <div className="agreement-copy">{agreement.termsSnapshot}</div>
              {agreement.status === "PENDING_SIGNATURE" ? (
                <form className="signature-form" onSubmit={sign}>
                  <label>Full legal name<input required value={signatureName} onChange={(event) => setSignatureName(event.target.value)} /></label>
                  <label>Drawn signature data or confirmation<input placeholder="Type your signature or use the mobile signature pad" value={signatureData} onChange={(event) => setSignatureData(event.target.value)} /></label>
                  <label className="checkbox-label"><input required type="checkbox" /> I have read and accept this rental agreement.</label>
                  <button className="button button-dark" type="submit">Sign agreement</button>
                </form>
              ) : (
                <p className="signed-note">Signed by {agreement.customerSignatureName} on {agreement.signedAt && formatDateTime(agreement.signedAt)}</p>
              )}
            </>
          ) : (
            <p className="muted">Staff will prepare the agreement after assigning your vehicle.</p>
          )}
        </section>
      </section>
    </main>
  );
}
