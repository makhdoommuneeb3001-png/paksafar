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
      <div className="mt-10 text-center">
        <Link to="/trips" className="btn-primary">Browse trips →</Link>
      </div>
    </div>
  );
}
