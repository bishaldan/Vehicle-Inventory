"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

function defaultDate(offsetHours: number) {
  const date = new Date(Date.now() + offsetHours * 3_600_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function SearchForm({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [serviceType, setServiceType] = useState("SELF_DRIVE");
  const [pickupAt, setPickupAt] = useState(defaultDate(4));
  const [returnAt, setReturnAt] = useState(defaultDate(52));
  const [currency, setCurrency] = useState("NPR");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const query = new URLSearchParams({
      pickupAt: new Date(pickupAt).toISOString(),
      returnAt: new Date(returnAt).toISOString(),
      serviceType,
      currency,
    });
    router.push(`/search?${query}`);
  }

  return (
    <form className={`booking-card ${dark ? "booking-card-dark" : ""}`} onSubmit={submit}>
      <div className="booking-heading">
        <div>
          <p className="eyebrow">Start your journey</p>
          <h2>Find your vehicle</h2>
        </div>
        <span className="live-badge">Available 24/7</span>
      </div>
      <fieldset className="service-switch">
        <legend className="sr-only">Rental service</legend>
        {[
          ["SELF_DRIVE", "Self-drive"],
          ["CHAUFFEUR", "With chauffeur"],
        ].map(([value, label]) => (
          <label key={value}>
            <input
              checked={serviceType === value}
              name="service"
              onChange={() => setServiceType(value)}
              type="radio"
              value={value}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="form-grid">
        <label>
          Pickup date & time
          <input
            min={defaultDate(3)}
            onChange={(event) => setPickupAt(event.target.value)}
            required
            type="datetime-local"
            value={pickupAt}
          />
        </label>
        <label>
          Return date & time
          <input
            min={pickupAt}
            onChange={(event) => setReturnAt(event.target.value)}
            required
            type="datetime-local"
            value={returnAt}
          />
        </label>
      </div>
      <label>
        Customer currency
        <select onChange={(event) => setCurrency(event.target.value)} value={currency}>
          <option value="NPR">NPR — Nepali customer</option>
          <option value="USD">USD — Foreign customer</option>
        </select>
      </label>
      <button className="button button-primary" type="submit">
        Search available categories
      </button>
      <p className="booking-note">
        Unlimited kilometres · Return to office · Book at least 3 hours ahead
      </p>
    </form>
  );
}
