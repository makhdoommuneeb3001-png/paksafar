import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { pkr } from '../lib/format';
import { imgProps } from '../lib/format';
import Reveal from './Reveal';

// Trip card — PRICING IS PROMINENT: directly under the title, big and bold,
// with the old price struck through + a "Price Dropped" badge when applicable.
// (Jaka's fix: pricing was shown at the bottom — never again.)
export default function TripCard({ trip, onToggleSave, saved }) {
  const { t } = useApp();
  const dropped = trip.previous_price && trip.previous_price > trip.price;
  const pct = dropped ? Math.round((1 - trip.price / trip.previous_price) * 100) : 0;
  const lowSeats = trip.seats_left <= 5;
  return (
    <Reveal className="h-full">
    <article className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
      <div className="sun-strip-thin" />
      <Link to={`/trips/${trip.slug || trip.id}`} className="relative block overflow-hidden">
        <img {...imgProps((trip.images || [])[0], trip.name)} className="h-52 w-full object-cover transition duration-500 group-hover:scale-105 sm:h-56" />
        <span className="absolute left-3 top-3 chip !bg-white/95 shadow">{trip.province}</span>
        {trip.deal_of_week && <span className="absolute right-3 top-3 rounded-full bg-sun-400 px-3 py-1 text-xs font-bold text-brand-950 shadow">{t('dealOfWeek')}</span>}
        {dropped && <span className="absolute bottom-3 left-3 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white shadow">▼ {t('priceDropped')} −{pct}%</span>}
      </Link>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/trips/${trip.slug || trip.id}`} className="font-display text-lg font-bold leading-snug text-slate-900 hover:text-brand-800">{trip.name}</Link>
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-sun-100 px-2 py-1 text-sm font-bold text-brand-900">★ {Number(trip.rating).toFixed(1)}</span>
        </div>
        {/* PRICE — right under the title, never at the bottom */}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
          {dropped && <span className="text-sm font-medium text-slate-400 line-through">{pkr(trip.previous_price)}</span>}
          <span className="price text-2xl tracking-tight">{pkr(trip.price)}</span>
          <span className="text-sm font-medium text-slate-500">{t('perPerson')}</span>
        </div>
        <p className="mt-1 text-sm text-slate-500">{trip.days} {trip.days === 1 ? t('day') : t('days')} • {t('bestSeason')}: {trip.best_season}{trip.distance_from_islamabad_km != null && <> • 🛣️ ~{Number(trip.distance_from_islamabad_km).toLocaleString('en-PK')} {t('distanceFromIslamabad')}</>}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(trip.interests || []).slice(0, 3).map((i) => <span key={i} className="chip">{i}</span>)}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className={`text-sm font-semibold ${lowSeats ? 'text-red-600' : 'text-slate-600'}`}>
            {lowSeats ? `🔥 ${t('onlySeatsLeft', { n: trip.seats_left })}` : `${trip.seats_left} ${t('seatsLeft')}`}
          </span>
          <div className="flex items-center gap-2">
            {onToggleSave && (
              <button onClick={() => onToggleSave(trip.id)} aria-label="Save trip" className={`grid h-9 w-9 place-items-center rounded-full border transition ${saved ? 'border-red-200 bg-red-50 text-red-500' : 'border-slate-200 text-slate-500 hover:border-red-200 hover:text-red-500'}`}>
                <span className={saved ? 'anim-pop inline-block' : ''}>{saved ? '♥' : '♡'}</span>
              </button>
            )}
            <Link to={`/trips/${trip.slug || trip.id}`} className="rounded-full bg-sun-400 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sun-500">{t('viewDetails')}</Link>
          </div>
        </div>
      </div>
    </article>
    </Reveal>
  );
}
