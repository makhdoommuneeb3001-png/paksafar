// Travellers selector — max 30 people, +/- buttons AND a typed number.
// The old 8-person cap bug must NEVER come back: MAX is a constant here
// and is also enforced server-side.
export const MAX_TRAVELLERS = 30;

export default function TravellersSelector({ value, onChange, label }) {
  const set = (n) => {
    const v = Math.max(1, Math.min(MAX_TRAVELLERS, Number.isNaN(n) ? 1 : Math.floor(n)));
    onChange(v);
  };
  return (
    <div>
      <label className="label">{label || 'Travellers'} <span className="font-normal text-slate-400">(1–{MAX_TRAVELLERS})</span></label>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => set(value - 1)} disabled={value <= 1} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-300 text-xl font-bold text-brand-800 transition hover:border-brand-600 hover:bg-brand-50 disabled:opacity-40" aria-label="Fewer travellers">−</button>
        <input
          type="number" min="1" max={MAX_TRAVELLERS} value={value}
          onChange={(e) => set(Number(e.target.value))}
          className="input !w-20 !px-2 text-center text-lg font-bold"
          aria-label="Number of travellers"
        />
        <button type="button" onClick={() => set(value + 1)} disabled={value >= MAX_TRAVELLERS} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-slate-300 text-xl font-bold text-brand-800 transition hover:border-brand-600 hover:bg-brand-50 disabled:opacity-40" aria-label="More travellers">+</button>
        <span className="text-sm text-slate-500">{value >= 4 ? '✓ 10% group discount applied' : '4+ travellers = 10% off'}</span>
      </div>
    </div>
  );
}
