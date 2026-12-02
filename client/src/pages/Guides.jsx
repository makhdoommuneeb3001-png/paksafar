import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import { pkr, imgProps } from '../lib/format';
import Reveal from '../components/Reveal';

export default function Guides() {
  const { liveTick } = useApp();
  const [guides, setGuides] = useState(null);
  const [region, setRegion] = useState('');
  useEffect(() => {
    apiClient.guides().then((d) => setGuides(d.guides)).catch(() => setGuides([]));
  }, [liveTick]);
  const regions = [...new Set((guides || []).map((g) => g.region))];
  const list = (guides || []).filter((g) => !region || g.region === region);
  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />Verified locals</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">Local Guide Marketplace</h1>
      <p className="mt-1 max-w-2xl text-slate-600">Verified local guides across Pakistan — real people, real reviews, per-day PKR rates. Book a guide with your trip.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button onClick={() => setRegion('')} className={`rounded-full px-4 py-2 text-sm font-semibold ${!region ? 'bg-terracotta-600 text-white' : 'bg-white text-slate-700 shadow-soft'}`}>All regions</button>
        {regions.map((r) => (
          <button key={r} onClick={() => setRegion(r)} className={`rounded-full px-4 py-2 text-sm font-semibold ${region === r ? 'bg-terracotta-600 text-white' : 'bg-white text-slate-700 shadow-soft'}`}>{r}</button>
        ))}
      </div>
      {!guides ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-64 w-full" />)}</div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((g) => (
            <Reveal key={g.id} className="h-full">
            <article className="card h-full overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
              <div className="truck-strip-thin" />
              <img {...imgProps(g.photo, g.name)} className="h-48 w-full object-cover transition duration-500 hover:scale-105" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-bold">{g.name} {g.verified && <span title="Verified guide" className="text-brand-600">✓</span>}</h3>
                  <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-sm font-bold text-amber-700">★ {Number(g.rating).toFixed(1)}</span>
                </div>
                <p className="mt-1 text-sm text-slate-500">📍 {g.region} • 🗣️ {(g.languages || []).join(', ')}</p>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{g.bio}</p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <p><span className="price text-xl">{pkr(g.rate_per_day)}</span> <span className="text-sm text-slate-500">/ day</span></p>
                  <Link to="/trips" className="rounded-full bg-terracotta-600 px-4 py-2 text-sm font-semibold text-white hover:bg-terracotta-700">Book with a trip</Link>
                </div>
              </div>
            </article>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
