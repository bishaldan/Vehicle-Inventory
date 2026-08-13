import Link from "next/link";

export default function PaymentSuccessPage() {
  return (
    <main className="outcome-page">
      <div className="outcome-icon">✓</div>
      <p className="eyebrow">Payment received</p>
      <h1>Your booking is being confirmed.</h1>
      <p>The verified payment callback confirms the booking automatically. You can review the latest status in your account.</p>
      <Link className="button button-primary" href="/account?view=bookings">View my bookings</Link>
    </main>
  );
}
