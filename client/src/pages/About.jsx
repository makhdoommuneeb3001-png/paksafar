import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import Reveal from '../components/Reveal';

export default function About() {
  const { t } = useApp();
  return (
    <div className="page-enter mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />Our story</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">About PakSafar</h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-700">
        PakSafar — “Pakistan, One Trip at a Time” — is Pakistan’s own trip planning and booking website.
        We cover every province: Punjab, Sindh, Khyber Pakhtunkhwa, Balochistan, Gilgit-Baltistan,
        Azad Jammu &amp; Kashmir, and Islamabad. Every trip is priced in PKR, every guide is a verified
        local, and you can pay the way Pakistan pays — JazzCash, Easypaisa, bank transfer or card.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Reveal className="h-full"><div className="card h-full p-5 hover-lift"><p className="text-3xl">🇵🇰</p><h3 className="mt-2 font-display font-bold">Pakistan only</h3><p className="mt-1 text-sm text-slate-600">No international noise — every trip, every guide, every rupee is about Pakistan.</p></div></Reveal>
        <Reveal className="h-full" delay={0.1}><div className="card h-full p-5 hover-lift"><p className="text-3xl">💳</p><h3 className="mt-2 font-display font-bold">Pay your way</h3><p className="mt-1 text-sm text-slate-600">JazzCash, Easypaisa, bank transfer and card — with live booking status you can watch update.</p></div></Reveal>
        <Reveal className="h-full" delay={0.2}><div className="card h-full p-5 hover-lift"><p className="text-3xl">🧭</p><h3 className="mt-2 font-display font-bold">Real local guides</h3><p className="mt-1 text-sm text-slate-600">Verified guides from the valleys themselves, with ratings and per-day PKR rates.</p></div></Reveal>
      </div>

      {/* HOW OUR DATA WORKS — answers the questions Sir asked about the project */}
      <div className="mt-10">
        <h2 className="font-display text-2xl font-extrabold text-slate-900">How our data works</h2>
        <div className="mt-4 space-y-4">
          <div className="card p-5">
            <h3 className="font-display font-bold">📡 Live from our API, not hardcoded</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Trips, prices, seats, reviews and locations all come from our live API and database. What you see on this site is what the database says right now — prices and seats update the moment a booking is made. The only numbers that are ever placeholders are the ones shown for a split second while the live data loads, and they are replaced by real values immediately.</p>
          </div>
          <div className="card p-5">
            <h3 className="font-display font-bold">🛣️ Distances are calculated, never guessed</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Every trip stores its real latitude and longitude. The distance from Islamabad shown on each trip is computed from those coordinates with the Haversine formula (straight-line distance) — no hardcoded numbers anywhere. If a location has no coordinates, we show no distance at all rather than a fake one. Road distance is longer than the straight-line figure.</p>
          </div>
          <div className="card p-5">
            <h3 className="font-display font-bold">💳 Fair split payments — overpayment is blocked</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">A booking's total is split equally between travellers (if a rupee is left over, the first traveller takes it — the split always adds up exactly). Each traveller pays only their own share, and the server rejects any payment above that share — for example, PKR 6,000 against a PKR 5,000 share is refused, and the total paid can never exceed the booking total. Every payment is recorded per person with its method and transaction ID, and the admin verifies each one before the booking is confirmed.</p>
          </div>
        </div>
      </div>

      <div className="mt-10 text-center">
        <Link to="/trips" className="btn-primary">Browse trips →</Link>
      </div>
    </div>
  );
}
