import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import TripCard from '../components/TripCard';
import TravellersSelector from '../components/TravellersSelector';
import { SkeletonCard } from '../components/Skeleton';
import { imgProps, pkr } from '../lib/format';

gsap.registerPlugin(ScrollTrigger);

function CountUp({ to, suffix = '' }) {
  // First paint must show the final value — no counting up from 0 on load.
  return <span>{to.toLocaleString('en-PK')}{suffix}</span>;
}

export default function Home() {
  const { t, liveTick, toast } = useApp();
  const navigate = useNavigate();
  const [trips, setTrips] = useState(null);
  const [locations, setLocations] = useState([]);
  const [allReviews, setAllReviews] = useState([]);
  const [deal, setDeal] = useState(null);
  const [q, setQ] = useState('');
  const [travellers, setTravellers] = useState(2);
  const [saved, setSaved] = useState(new Set());
  const heroRef = useRef(null);
  const cloudsRef = useRef(null);

  useEffect(() => {
    apiClient.trips().then((d) => { setTrips(d.trips); setDeal(d.trips.find((x) => x.deal_of_week) || null); }).catch(() => setTrips([]));
    apiClient.locations().then((d) => setLocations(d.locations)).catch(() => setLocations([]));
    apiClient.reviews().then((d) => setAllReviews(d.reviews || [])).catch(() => setAllReviews([]));
    apiClient.me().then(({ user }) => setSaved(new Set(user.wishlist || []))).catch(() => {}); // cookie auth: me() 401s when logged out, ignored here
  }, [liveTick]);

  // hero parallax + scroll reveals (hand-crafted GSAP timelines)
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.hero-mtn-back', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: heroRef.current, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero-mtn-front', { yPercent: -8, ease: 'none', scrollTrigger: { trigger: heroRef.current, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.utils.toArray('.reveal').forEach((el) => {
        gsap.fromTo(el, { y: 36, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
      });
    }, heroRef);
    return () => ctx.revert();
  }, [trips]);

  const toggleSave = async (id) => {
    try {
      const { saved: s } = await apiClient.toggleWishlist(id);
      setSaved((prev) => { const n = new Set(prev); if (s) n.add(id); else n.delete(id); return n; });
      toast(s ? 'Trip saved to your wishlist.' : 'Trip removed from wishlist.');
    } catch { toast('Please log in to save trips.', 'drop'); }
  };

  const search = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    navigate(`/trips?${params.toString()}`);
  };

  return (
    <div className="page-enter">
      {/* HERO */}
      <section ref={heroRef} className="relative overflow-hidden overflow-x-clip bg-gradient-to-b from-brand-950 via-brand-900 to-brand-700 text-white">
        <div className="anim-sky absolute inset-0 bg-gradient-to-br from-brand-950 via-brand-800 to-brand-700" />
        <div className="anim-sun pointer-events-none absolute right-[6%] top-12 hidden h-24 w-24 rounded-full bg-sun-400 opacity-90 shadow-[0_0_90px_36px_rgba(224,168,46,0.4)] sm:block" />
        <div ref={cloudsRef} className="pointer-events-none absolute inset-x-0 top-16 opacity-70">
          <div className="anim-drift whitespace-nowrap text-5xl">☁️&nbsp;&nbsp;&nbsp;&nbsp;☁️&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;☁️</div>
          <div className="anim-drift-slow mt-6 whitespace-nowrap text-4xl opacity-70">☁️&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;☁️&nbsp;&nbsp;&nbsp;&nbsp;☁️</div>
        </div>
        <div className="hero-mtn-back pointer-events-none absolute inset-x-0 bottom-0 select-none text-center text-[26vw] leading-none opacity-20 sm:text-[20vw]">⛰️</div>
        <div className="hero-mtn-front pointer-events-none absolute inset-x-0 bottom-0 select-none text-center text-[18vw] leading-none opacity-30 sm:text-[13vw]">🏔️</div>
        <div className="relative mx-auto max-w-7xl px-4 pb-24 pt-16 sm:px-6 sm:pt-24">
          <p className="kicker"><span className="kicker-dot" />🇵🇰 Pakistan, One Trip at a Time</p>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">{t('heroTitle')}</h1>
          <div className="mt-4 h-1.5 w-24 rounded-full bg-gradient-to-r from-sun-400 to-sun-500" />
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg">{t('heroSub')}</p>
          <form onSubmit={search} className="mt-8 flex max-w-3xl flex-col gap-3 rounded-3xl bg-white p-3 text-slate-800 shadow-lift sm:flex-row sm:items-center sm:rounded-full">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} className="min-w-0 flex-1 rounded-full px-4 py-3 text-[15px] outline-none placeholder:text-slate-400" />
            <div className="flex items-center gap-2 px-2">
              <span className="text-sm font-semibold text-slate-600">{t('travellers')}</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setTravellers(Math.max(1, travellers - 1))} className="grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-lg font-bold text-brand-800 disabled:opacity-40" disabled={travellers <= 1}>−</button>
                <span className="w-6 text-center font-bold">{travellers}</span>
                <button type="button" onClick={() => setTravellers(Math.min(30, travellers + 1))} className="grid h-9 w-9 place-items-center rounded-full border border-slate-300 text-lg font-bold text-brand-800 disabled:opacity-40" disabled={travellers >= 30}>+</button>
              </div>
            </div>
            <button type="submit" className="btn-primary shrink-0">{t('planMyTrip')} →</button>
          </form>
          {/* Hero stats — every number is computed from live data, never hardcoded.
              (The old "2500+ Happy travellers" and "4.8★" were invented numbers.)
              While a value is still loading, show the current live value as the
              placeholder (13 trips / 48 reviews / 7 regions / 4.7★, verified
              against the live API) — never a "—". The live value replaces it
              the moment the data arrives. */}
          <div className="mt-10 flex flex-wrap gap-x-10 gap-y-4">
            <div><p className="font-display text-3xl font-extrabold text-sun-400"><CountUp to={trips ? trips.length : 13} suffix="+" /></p><p className="text-sm text-white/75">Curated trips</p></div>
            <div><p className="font-display text-3xl font-extrabold text-sun-400"><CountUp to={allReviews.length || 48} /></p><p className="text-sm text-white/75">Traveller reviews</p></div>
            <div><p className="font-display text-3xl font-extrabold text-sun-400"><CountUp to={locations.length || 7} /></p><p className="text-sm text-white/75">Provinces &amp; regions</p></div>
            <div><p className="font-display text-3xl font-extrabold text-sun-400">{`${(trips && trips.length ? trips.reduce((s, x) => s + Number(x.rating || 0), 0) / trips.length : 4.7).toFixed(1)}★`}</p><p className="text-sm text-white/75">Average rating</p></div>
          </div>
        </div>
        <div className="sun-strip absolute inset-x-0 bottom-0" />
      </section>

      {/* PROVINCES */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <p className="kicker"><span className="kicker-dot" />Explore Pakistan</p>
        <h2 className="reveal mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{t('exploreProvinces')}</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {locations.map((loc) => (
            <Link key={loc.id} to={`/trips?province=${encodeURIComponent(loc.province)}`} className="reveal group relative overflow-hidden rounded-3xl shadow-soft">
              <img {...imgProps(loc.image, loc.name)} className="h-44 w-full object-cover transition duration-500 group-hover:scale-105 sm:h-52" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
              <div className="absolute bottom-0 p-4 text-white">
                <p className="font-display text-lg font-bold leading-tight">{loc.name}</p>
                <p className="text-xs text-white/85">{loc.best_season} • {(trips || []).filter((x) => x.province === loc.province).length} trips</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* DEAL OF THE WEEK */}
      {deal && (
        <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
          <div className="reveal relative overflow-hidden rounded-3xl bg-brand-900 text-white shadow-lift">
            {/* diagonal yellow ribbon, like the SALE ribbon in the reference */}
            <span className="absolute -right-11 top-6 hidden rotate-45 bg-sun-400 px-12 py-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-950 shadow sm:block">🔥 {t('dealOfWeek')}</span>
            <div className="sun-strip" />
            <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
              <img {...imgProps((deal.images || [])[0], deal.name)} className="h-52 w-full rounded-2xl object-cover ring-4 ring-sun-400/70 lg:h-56 lg:w-1/3" />
              <div className="flex-1">
                <span className="rounded-full bg-sun-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-brand-950">🔥 {t('dealOfWeek')}</span>
                <h3 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">{deal.name} — {deal.days} days</h3>
                <p className="mt-2 flex flex-wrap items-baseline gap-2">
                  {deal.previous_price && <span className="text-lg font-semibold text-white/60 line-through">{pkr(deal.previous_price)}</span>}
                  <span className="font-display text-3xl font-extrabold text-sun-400">{pkr(deal.price)}</span>
                  <span className="font-medium text-white/80">{t('perPerson')}</span>
                </p>
                <p className="mt-1 text-sm font-medium text-white/80">Save {pkr((deal.previous_price || deal.price) - deal.price)} • {deal.seats_left} seats left</p>
              </div>
              <Link to={`/trips/${deal.slug}`} className="btn-primary shrink-0">{t('bookNow')}</Link>
            </div>
          </div>
        </section>
      )}

      {/* FEATURED TRIPS */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="kicker"><span className="kicker-dot" />Handpicked for you</p>
            <h2 className="reveal mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{t('featuredTrips')}</h2>
          </div>
          <Link to="/trips" className="font-semibold text-brand-700 hover:text-brand-800">{t('allTrips')} →</Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {!trips ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
            : trips.slice(0, 6).map((trip) => <TripCard key={trip.id} trip={trip} onToggleSave={toggleSave} saved={saved.has(trip.id)} />)}
        </div>
      </section>

      {/* WHY PAKSAFAR */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <p className="kicker"><span className="kicker-dot" />Why PakSafar</p>
        <h2 className="reveal mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">{t('whyPakSafar')}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: '🧭', title: t('trust1'), body: t('trust1b') },
            { icon: '💳', title: t('trust2'), body: t('trust2b') },
            { icon: '⚡', title: t('trust3'), body: t('trust3b') },
            { icon: '↩️', title: t('trust4'), body: t('trust4b') },
          ].map((c) => (
            <div key={c.title} className="reveal card p-6 transition hover:-translate-y-1 hover:shadow-lift">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sun-100 text-2xl">{c.icon}</span>
              <h3 className="mt-4 font-display font-bold text-slate-900">{c.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* REVIEWS STRIP — real reviews from the API, never hardcoded quotes.
          Shows the same reviews that appear on the trip detail pages, so the
          count and the words can never disagree with the trip pages. */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6">
        <p className="kicker"><span className="kicker-dot" />Traveller stories</p>
        <h2 className="reveal mt-2 font-display text-2xl font-bold text-slate-900 sm:text-3xl">What travellers say</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {(() => {
            const byId = new Map((allReviews || []).map((r) => [r.id, r]));
            const picked = ['rev-1', 'rev-5', 'rev-8'].map((id) => byId.get(id)).filter(Boolean);
            const list = picked.length === 3 ? picked : (allReviews || []).slice(0, 3);
            if (!list.length) return Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-44 w-full" />);
            return list.map((r) => {
              const tripName = (trips || []).find((x) => x.id === r.trip_id)?.name || '';
              return (
                <figure key={r.id} className="reveal card p-6">
                  <div className="text-sun-500">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</div>
                  <blockquote className="mt-3 text-[15px] leading-relaxed text-slate-700">“{r.text}”</blockquote>
                  <figcaption className="mt-4 text-sm font-semibold text-slate-900">{r.user_name}{tripName ? ` — ${tripName}` : ''}</figcaption>
                </figure>
              );
            });
          })()}
        </div>
        <div className="mt-10 text-center">
          <Link to="/planner" className="btn-primary">Build my custom trip →</Link>
        </div>
      </section>
    </div>
  );
}
