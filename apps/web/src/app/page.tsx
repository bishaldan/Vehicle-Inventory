import Link from "next/link";
import Image from "next/image";
import { SearchForm } from "@/components/search-form";
import { SiteHeader } from "@/components/site-header";

const categories = [
  {
    number: "01",
    name: "City sedans",
    detail: "Comfortable, efficient travel for Kathmandu and highway journeys.",
    meta: "2–5 passengers",
    image: "/images/vehicles/city-sedan.jpg",
    alt: "White city sedan overlooking Kathmandu Valley",
  },
  {
    number: "02",
    name: "Adventure SUVs",
    detail: "More space and confidence for families, luggage, and longer routes.",
    meta: "5–7 passengers",
    image: "/images/vehicles/adventure-suv.jpg",
    alt: "Green adventure SUV on a Nepal mountain road",
  },
  {
    number: "03",
    name: "Electric vehicles",
    detail: "Modern crossovers including BYD Atto 3 and Tata Nexon EV examples.",
    meta: "BYD-style electric SUV",
    image: "/images/vehicles/electric-compact.jpg",
    alt: "Red electric crossover similar to a BYD Atto 3 near Kathmandu",
  },
  {
    number: "04",
    name: "Tourist vans",
    detail: "Professional group travel for airport transfers and multi-day tours.",
    meta: "7–12 passengers",
    image: "/images/vehicles/tourist-van.jpg",
    alt: "White tourist van at a traditional Nepal hotel",
  },
];

export default function Home() {
  return (
    <main>
      <SiteHeader />
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Explore Nepal your way</p>
          <h1>A reliable ride for every road ahead.</h1>
          <p className="hero-description">
            Self-drive freedom or a professional chauffeur, with transparent
            pricing, unlimited kilometres, verified vehicles, and 24-hour support.
          </p>
          <div className="trust-row">
            <span>24/7 service</span>
            <span>Unlimited kilometres</span>
            <span>Secure online payment</span>
          </div>
        </div>
        <SearchForm />
      </section>

      <section className="section" id="vehicles">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Built for your itinerary</p>
            <h2>Choose a category, then we prepare the right vehicle.</h2>
          </div>
          <p>
            Staff select the best available vehicle based on condition,
            location, fuel or charge level, and preparation status.
          </p>
        </div>
        <div className="category-grid">
          {categories.map((category, index) => (
            <article className={`category-card category-${index + 1}`} key={category.name}>
              <div className="category-photo">
                <Image
                  alt={category.alt}
                  fill
                  sizes="(max-width: 780px) 100vw, (max-width: 1150px) 50vw, 25vw"
                  src={category.image}
                />
                <span className="category-number">{category.number}</span>
              </div>
              <div className="category-content">
                <p>{category.meta}</p>
                <h3>{category.name}</h3>
                <span>{category.detail}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="feature-band">
        <div>
          <p className="eyebrow">Clear policies</p>
          <h2>No mileage surprises.</h2>
        </div>
        <div className="feature-list">
          <article>
            <strong>Full-to-full</strong>
            <span>Fuel vehicles leave and return with a full tank.</span>
          </article>
          <article>
            <strong>Recorded EV charge</strong>
            <span>Battery level is documented at checkout and return.</span>
          </article>
          <article>
            <strong>One office return</strong>
            <span>Delivery is available; every rental returns to the office.</span>
          </article>
        </div>
      </section>

      <section className="process-section" id="process">
        <div>
          <p className="eyebrow">Simple from search to return</p>
          <h2>Book with clarity.</h2>
          <Link className="text-link" href="/auth/register">
            Create your customer account →
          </Link>
        </div>
        <ol>
          <li>
            <span>01</span>
            <div>
              <h3>Choose your journey</h3>
              <p>Select dates, service, delivery, and your preferred category.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <h3>Verify and pay</h3>
              <p>Complete your profile, verify documents, and pay in NPR or USD.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <h3>Sign and travel</h3>
              <p>Review the agreement and inspection before beginning your trip.</p>
            </div>
          </li>
        </ol>
      </section>

      <footer>
        <div className="brand">
          <span className="brand-mark">UR</span>
          <span>Ujwal Rental</span>
        </div>
        <p>Temporary project identity · Nepal · Service available 24/7</p>
      </footer>
    </main>
  );
}
