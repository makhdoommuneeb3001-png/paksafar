import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import TravellersSelector from '../components/TravellersSelector';
import TripCard from '../components/TripCard';
import Reveal from '../components/Reveal';
import { pkr } from '../lib/format';

// Smart Trip Planner (Tripora-style): pick province, days, travellers, budget,
// travel style and interests -> a day-by-day plan built from REAL trips in the
// database, with a live budget breakdown and a "Make it cheaper" option.
const STYLES = ['Family', 'Solo', 'Couple', 'Friends', 'Adventure'];
const INTERESTS = ['Mountains', 'Lakes', 'Culture', 'Beach', 'History', 'Food', 'Hiking', 'Rivers'];

export default function Planner() {
  const { t, toast } = useApp();
  const [province, setProvince] = useState('');
  const [days, setDays] = useState(4);
  const [travellers, setTravellers] = useState(2);
  const [budget, setBudget] = useState(40000);
  const [style, setStyle] = useState('Family');
  const [interest, setInterest] = useState('Mountains');
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cheaper, setCheaper] = useState(false);

  const build = async () => {
    setBusy(true);
    try {
      const { trips } = await apiClient.trips({ province: province || undefined, interest: interest || undefined });
      if (!trips.length) { toast('No trips match that combination — try another province or interest.', 'drop'); setPlan(null); setBusy(false); return; }
      const sorted = [...trips].sort((a, b) => a.price - b.price);
      const pick = cheaper ? sorted[0] : sorted.find((x) => x.price <= budget) || sorted[0];
      const perDay = Math.round(pick.price / Math.max(1, pick.days));
      const estTotal = perDay * days * travellers;
      const over = estTotal > budget * travellers;
      const itinerary = [];
      for (let d = 1; d <= days; d++) {
        const src = (pick.itinerary || [])[Math.min(d - 1, (pick.itinerary || []).length - 1)];
        itinerary.push({ day: d, title: src ? src.title : `${pick.name} — Day ${d}`, activities: src ? src.activities : ['Explore the area with your guide', 'Local food and photography stops'] });
      }
      setPlan({ trip: pick, itinerary, perDay, estTotal, over, transport: Math.round(estTotal * 0.35), hotel: Math.round(estTotal * 0.4), food: Math.round(estTotal * 0.15), activities: Math.round(estTotal * 0.1) });
    } catch { toast('Could not build a plan — please try again.', 'drop'); }
    setBusy(false);
  };

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />AI trip builder</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">Smart Trip Planner</h1>
      <p className="mt-1 max-w-2xl text-slate-600">Tell us how you travel — we build a day-by-day plan from real trips in Pakistan, with a live PKR budget breakdown.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="card h-fit p-5 sm:p-6 lg:sticky lg:top-24">
          <div className="space-y-5">
            <div>
              <label className="label">Province / region</label>
              <select value={province} onChange={(e) => setProvince(e.target.value)} className="input">
                <option value="">Anywhere in Pakistan</option>
                {['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir', 'Islamabad Capital Territory'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Days: <b>{days}</b></label>
              <input type="range" min="1" max="10" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full accent-terracotta-600" />
            </div>
            <TravellersSelector value={travellers} onChange={setTravellers} label="Travellers" />
            <div>
              <label className="label">Budget per person: <b>{pkr(budget)}</b></label>
              <input type="range" min="5000" max="60000" step="1000" value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full accent-terracotta-600" />
            </div>
            <div>
              <label className="label">Travel style</label>
              <div className="flex flex-wrap gap-2">{STYLES.map((s) => <button key={s} type="button" onClick={() => setStyle(s)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${style === s ? 'bg-terracotta-600 text-white' : 'bg-sand-100 text-slate-700 hover:bg-sand-200'}`}>{s}</button>)}</div>
            </div>
            <div>
              <label className="label">Interests</label>
              <div className="flex flex-wrap gap-2">{INTERESTS.map((s) => <button key={s} type="button" onClick={() => setInterest(s)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${interest === s ? 'bg-terracotta-600 text-white' : 'bg-sand-100 text-slate-700 hover:bg-sand-200'}`}>{s}</button>)}</div>
            </div>
            <button onClick={build} disabled={busy} className="btn-primary w-full !py-3.5">{busy ? 'Building your plan…' : '✨ Build my plan'}</button>
          </div>
        </div>

        <div>
          {!plan && (
            <div className="card p-10 text-center">
              <p className="text-5xl">🗺️</p>
              <p className="mt-3 font-display text-lg font-bold">Your plan will appear here</p>
              <p className="mt-1 text-sm text-slate-500">Pick your province, days, travellers and budget — then hit “Build my plan”.</p>
            </div>
          )}
          {plan && (
            <Reveal className="space-y-6">
              <div className="card overflow-hidden">
                <div className="bg-brand-800 p-5 text-white">
                  <p className="text-xs font-bold uppercase tracking-wide text-brand-200">Your {style} plan • {days} days • {travellers} travellers • {interest}</p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold">Based on: {plan.trip.name}</h2>
                  <p className="mt-1 text-sm text-white/85">{plan.trip.province} • {plan.trip.best_season}</p>
                </div>
                <div className="p-5">
                  <h3 className="font-display font-bold">💰 Budget breakdown {plan.over && <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">Over budget — try “Make it cheaper”</span>}</h3>
                  <div className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><span>🚐 Transport (35%)</span><b>{pkr(plan.transport)}</b></div>
                    <div className="flex justify-between"><span>🏨 Hotels (40%)</span><b>{pkr(plan.hotel)}</b></div>
                    <div className="flex justify-between"><span>🍲 Food (15%)</span><b>{pkr(plan.food)}</b></div>
                    <div className="flex justify-between"><span>🎟️ Activities (10%)</span><b>{pkr(plan.activities)}</b></div>
                    <div className="flex justify-between border-t border-slate-100 pt-2 font-display text-base font-bold"><span>Estimated total</span><span className="text-terracotta-600">{pkr(plan.estTotal)}</span></div>
                    <p className="text-right text-xs text-slate-500">{pkr(Math.round(plan.estTotal / travellers))} per person</p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button onClick={() => { setCheaper(!cheaper); setTimeout(build, 0); }} className="btn-outline !px-4 !py-2 text-sm">{cheaper ? '✓ Cheapest option shown' : '💸 Make it cheaper'}</button>
                    <Link to={`/trips/${plan.trip.slug || plan.trip.id}`} className="btn-primary !px-5 !py-2.5 text-sm">View &amp; book this trip →</Link>
                  </div>
                </div>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold">🗓️ Day-by-day plan</h3>
                <ol className="mt-4 space-y-4">
                  {plan.itinerary.map((d) => (
                    <li key={d.day} className="flex gap-4">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-700 font-display font-bold text-white">{d.day}</span>
                      <div className="card flex-1 p-4">
                        <h4 className="font-display font-bold">{d.title}</h4>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] text-slate-600">{d.activities.map((a, i) => <li key={i}>{a}</li>)}</ul>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold">More trips like this</h3>
                <div className="mt-4"><TripCard trip={plan.trip} /></div>
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </div>
  );
}
