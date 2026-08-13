import Link from "next/link";

export default function PaymentCancelledPage() {
  return (
    <main className="outcome-page">
      <div className="outcome-icon outcome-icon-muted">×</div>
      <p className="eyebrow">Payment not completed</p>
      <h1>No confirmed booking was created.</h1>
      <p>Your inventory window will be released. Search again when you are ready to complete payment.</p>
      <Link className="button button-dark" href="/">Search vehicles</Link>
    </main>
  );
}
