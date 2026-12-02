import { useMemo, useState } from 'react';
import TravellersSelector from './TravellersSelector';
import { pkr } from '../lib/format';
import { useApp } from '../context/AppContext';

// PKR Budget Calculator — sliders for travellers, hotel class, days -> live total + per-person split.
export default function BudgetCalculator({ basePrice, days: tripDays }) {
  const { t } = useApp();
  const [travellers, setTravellers] = useState(2);
  const [hotel, setHotel] = useState('standard'); // standard | deluxe | luxury
  const [days, setDays] = useState(tripDays || 3);
  const calc = useMemo(() => {
    const perDay = basePrice / Math.max(1, tripDays || 1);
    const hotelMult = hotel === 'standard' ? 1 : hotel === 'deluxe' ? 1.25 : 1.6;
    const subtotal = Math.round(perDay * days * hotelMult) * travellers;
    const discount = travellers >= 4 ? Math.round(subtotal * 0.1) : 0;
    const total = subtotal - discount;
    return { subtotal, discount, total, perPerson: Math.round(total / travellers) };
  }, [travellers, hotel, days, basePrice, tripDays]);
  return (
    <div className="card p-5 sm:p-6">
      <h3 className="font-display text-lg font-bold text-slate-900">🧮 {t('budgetCalculator')}</h3>
      <div className="mt-4 space-y-5">
        <TravellersSelector value={travellers} onChange={setTravellers} label={t('travellers')} />
        <div>
          <label className="label">Hotel class</label>
          <div className="grid grid-cols-3 gap-2">
            {['standard', 'deluxe', 'luxury'].map((h) => (
              <button key={h} type="button" onClick={() => setHotel(h)} className={`rounded-xl border px-2 py-2.5 text-sm font-semibold capitalize transition ${hotel === h ? 'border-terracotta-600 bg-terracotta-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-600'}`}>{h}</button>
            ))}
          </div>
        </div>
        <div>
          <label className="label">Days: <b>{days}</b></label>
          <input type="range" min="1" max="10" value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full accent-terracotta-600" />
          <div className="flex justify-between text-xs text-slate-500"><span>1 day</span><span>10 days</span></div>
        </div>
        <div className="rounded-2xl bg-sand-100 p-4">
          <div className="flex justify-between text-sm"><span>Subtotal ({travellers} travellers × {days} days)</span><span className="font-semibold">{pkr(calc.subtotal)}</span></div>
          {calc.discount > 0 && <div className="mt-1 flex justify-between text-sm text-brand-700"><span>Group discount (10% — 4+ travellers)</span><span className="font-semibold">− {pkr(calc.discount)}</span></div>}
          <div className="mt-2 flex justify-between border-t border-sand-300 pt-2"><span className="font-display font-bold">Total</span><span className="font-display text-xl font-extrabold text-brand-800">{pkr(calc.total)}</span></div>
          <p className="mt-1 text-right text-sm text-slate-500">{pkr(calc.perPerson)} per person</p>
        </div>
      </div>
    </div>
  );
}
