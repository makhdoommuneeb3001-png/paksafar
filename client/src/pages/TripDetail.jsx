import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import MapView from '../components/MapView';
import WeatherWidget from '../components/WeatherWidget';
import BudgetCalculator from '../components/BudgetCalculator';
import TravellersSelector, { MAX_TRAVELLERS } from '../components/TravellersSelector';
import TripCard from '../components/TripCard';
import Reveal from '../components/Reveal';
import { SkeletonText } from '../components/Skeleton';
import { imgProps, pkr, formatDate } from '../lib/format';

export default function TripDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, user, toast, liveTick } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [imgIdx, setImgIdx] = useState(0);
  const [saved, setSaved] = useState(false);
  const [similar, setSimilar] = useState([]);
  const [travellers, setTravellers] = useState(2);
  const [date, setDate] = useState('');
  const [alertPrice, setAlertPrice] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [joined, setJoined] = useState(new Set());

  useEffect(() => {
    setLoading(true);
    setData(null);
    apiClient.trip(id).then((d) => { setData(d); setLoading(false); }).catch(() => { setError('Trip not found. It may have been removed.'); setLoading(false); });
  }, [id, liveTick]);

  useEffect(() => {
    if (!data) return;
    apiClient.trips({ province: data.trip.province }).then((d) => setSimilar(d.trips.filter((x) => x.id !== data.trip.id).slice(0, 3))).catch(() => {});
    if (user) apiClient.me().then(({ user: u }) => setSaved((u.wishlist || []).includes(data.trip.id))).catch(() => {});
  }, [data, user]);
  const trip = data?.trip;
  const dropped = trip && trip.previous_price && trip.previous_price > trip.price;
  const priceCalc = useMemo(() => {
    if (!trip) return null;
    const subtotal = trip.price * travellers;
    const discount = travellers >= 4 ? Math.round(subtotal * 0.1) : 0;
    return { subtotal, discount, total: subtotal - discount };
  }, [trip, travellers]);

  const toggleSave = async () => {
    if (!user) { toast('Please log in to save trips.', 'drop'); navigate('/login'); return; }
    const { saved: s } = await apiClient.toggleWishlist(trip.id);
    setSaved(s);
    toast(s ? 'Trip saved to your wishlist.' : 'Trip removed from wishlist.');
  };
  const setAlert = async () => {
    if (!user) { toast('Please log in to set a price alert.', 'drop'); navigate('/login'); return; }
    const target = Number(alertPrice);
    if (!target || target >= trip.price) { toast(`Alert price must be below the current price (${pkr(trip.price)}).`, 'drop'); return; }
    try { await apiClient.addAlert({ trip_id: trip.id, target_price: target }); toast(t('alertSet')); setAlertPrice(''); }
    catch (e) { toast(e.response?.data?.error || 'Could not set the alert.', 'drop'); }
  };
  const submitReview = async (e) => {
    e.preventDefault();
    if (!user) { toast('Please log in to write a review.', 'drop'); navigate('/login'); return; }
    if (!reviewText.trim()) { toast('Please write something about the trip.', 'drop'); return; }
    await apiClient.addReview({ trip_id: trip.id, rating: reviewRating, text: reviewText.trim() });
    setReviewText('');
    toast('Thank you! Your review was posted.');
  };
  const joinDep = async (depId) => {
    if (!user) { toast('Please log in to join a group.', 'drop'); navigate('/login'); return; }
    try { await apiClient.joinDeparture(depId); setJoined((s) => new Set(s).add(depId)); toast('You joined the group departure!'); }
    catch (err) { toast(err.response?.data?.error || 'Could not join.', 'drop'); }
  };
  const share = (kind) => {
    const url = window.location.href;
    if (kind === 'whatsapp') window.open(`https://wa.me/?text=${encodeURIComponent(`${trip.name} — ${pkr(trip.price)} per person on PakSafar: ${url}`)}`, '_blank');
    else if (navigator.share) navigator.share({ title: trip.name, url }).catch(() => {});
    else { navigator.clipboard.writeText(url); toast('Link copied to clipboard.'); }
  };

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><SkeletonText lines={8} /></div>;
  if (error || !trip) return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center">
      <p className="text-5xl">🧭</p>
      <h1 className="mt-4 font-display text-2xl font-bold">Trip not found</h1>
      <p className="mt-2 text-slate-600">{error || 'This trip may have been removed by the admin.'}</p>
      <Link to="/trips" className="btn-primary mt-6">Browse all trips</Link>
    </div>
  );

  const images = trip.images && trip.images.length ? trip.images : [];
  const lowSeats = trip.seats_left <= 5;

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* breadcrumb */}
      <nav className="text-sm text-slate-500"><Link to="/" className="hover:text-brand-700">Home</Link> / <Link to="/trips" className="hover:text-brand-700">Trips</Link> / <span className="font-semibold text-slate-800">{trip.name}</span></nav>

      {/* TITLE + PRICE ROW — price is prominent, right under the title (never at the bottom) */}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">{trip.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
            <span>📍 {trip.province}</span><span>★ {Number(trip.rating).toFixed(1)} ({trip.reviews_count} {t('reviews')})</span><span>🗓️ {trip.days} {trip.days === 1 ? t('day') : t('days')}</span><span>🌤️ {t('bestSeason')}: {trip.best_season}</span>{trip.distance_from_islamabad_km != null && <span>🛣️ ~{Number(trip.distance_from_islamabad_km).toLocaleString('en-PK')} {t('distanceFromIslamabad')}</span>}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={toggleSave} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${saved ? 'border-red-200 bg-red-50 text-red-600' : 'border-slate-300 bg-white text-slate-700 hover:border-red-300 hover:text-red-500'}`}>{saved ? '♥ ' + t('saved') : '♡ ' + t('save')}</button>
          <button onClick={() => share('whatsapp')} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-700">↗ {t('share')}</button>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* LEFT COLUMN */}
        <Reveal className="min-w-0">
          {/* gallery */}
          <div>
            <img {...imgProps(images[imgIdx], trip.name)} className="h-72 w-full rounded-3xl object-cover shadow-soft sm:h-96" />
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {images.map((src, i) => (
                  <button key={i} onClick={() => setImgIdx(i)} className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition ${i === imgIdx ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                    <img {...imgProps(src, `${trip.name} ${i + 1}`)} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* quick facts */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { k: '⏱️ Duration', v: `${trip.days} ${trip.days === 1 ? 'day' : 'days'}` },
              { k: '👥 Group size', v: `Max ${MAX_TRAVELLERS} people` },
              { k: '🗣️ Languages', v: (trip.languages || []).join(', ') },
              { k: '🚐 Pickup', v: trip.pickup || 'Islamabad' },
            ].map((f) => (
              <div key={f.k} className="card p-3.5"><p className="text-xs font-semibold text-slate-500">{f.k}</p><p className="mt-1 text-sm font-bold text-slate-900">{f.v}</p></div>
            ))}
          </div>
          {trip.free_cancellation && <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3.5 py-1.5 text-sm font-semibold text-brand-800">✓ {t('freeCancellation')} — full refund up to 24 hours before departure</p>}

          {/* description */}
          {trip.description && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">{t('aboutTrip')}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-700">{trip.description}</p>
            </section>
          )}

          {/* highlights */}
          {trip.highlights?.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">{t('highlights')}</h2>
              <div className="mt-3 flex flex-wrap gap-2">{trip.highlights.map((h) => <span key={h} className="chip !px-4 !py-2 !text-sm">✦ {h}</span>)}</div>
            </section>
          )}

          {/* itinerary */}
          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">{t('itinerary')}</h2>
            <ol className="mt-4 space-y-4">
              {(trip.itinerary || []).map((d) => (
                <li key={d.day} className="flex gap-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-700 font-display font-bold text-white">{d.day}</span>
                  <div className="card flex-1 p-4">
                    <h3 className="font-display font-bold text-slate-900">{d.title}</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-relaxed text-slate-600">{(d.activities || []).map((a, i) => <li key={i}>{a}</li>)}</ul>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* included / excluded */}
          <section className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="card p-5">
              <h3 className="font-display font-bold text-brand-800">✓ {t('included')}</h3>
              <ul className="mt-3 space-y-2 text-[15px] text-slate-700">{(trip.included || []).map((x) => <li key={x}>• {x}</li>)}</ul>
            </div>
            <div className="card p-5">
              <h3 className="font-display font-bold text-slate-800">✕ {t('excluded')}</h3>
              <ul className="mt-3 space-y-2 text-[15px] text-slate-700">{(trip.excluded || []).map((x) => <li key={x}>• {x}</li>)}</ul>
            </div>
          </section>

          {/* map + weather */}
          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">Trip map &amp; route</h2>
            <div className="mt-3"><MapView center={trip.coordinates} stops={trip.stops} /></div>
            {trip.distance_from_islamabad_km != null && (
              <p className="mt-3 rounded-xl bg-brand-50 px-4 py-2.5 text-sm text-brand-900">🛣️ <b>~{Number(trip.distance_from_islamabad_km).toLocaleString('en-PK')} km from Islamabad</b> — straight-line distance, calculated by the API from this trip's stored coordinates. Road distance is longer.</p>
            )}
            <div className="mt-4"><WeatherWidget lat={trip.coordinates?.lat} lng={trip.coordinates?.lng} name={trip.name} bestSeason={trip.best_season} /></div>
            {trip.road_status && (
              <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 p-4">
                <p className="font-display font-bold text-brand-800">🛣️ {t('roadStatus')}</p>
                <p className="mt-1 text-sm leading-relaxed text-brand-700">{trip.road_status}</p>
              </div>
            )}
          </section>

          {/* culture + emergency */}
          <section className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="card p-5">
              <h3 className="font-display font-bold text-slate-900">🍲 {t('cultureTips')}</h3>
              <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-slate-700">{(trip.culture_tips || []).map((x) => <li key={x}>• {x}</li>)}</ul>
            </div>
            <div className="card border-red-100 bg-red-50/60 p-5">
              <h3 className="font-display font-bold text-red-800">🚨 {t('emergency')}</h3>
              <ul className="mt-3 space-y-2 text-[15px] text-slate-700">
                <li>🏥 {trip.emergency?.hospital}</li>
                <li>🚓 Police: {trip.emergency?.police}</li>
                <li>📞 Helpline: {trip.emergency?.helpline}</li>
              </ul>
            </div>
          </section>

          {/* Trip Buddy */}
          {data.departures?.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">👥 Trip Buddy — join a group &amp; split the cost</h2>
              <div className="mt-3 space-y-3">
                {data.departures.map((dep) => {
                  const perPerson = Math.round(trip.price * (dep.people_joined / (dep.people_joined + 1)));
                  return (
                    <div key={dep.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-display font-bold">{formatDate(dep.travel_date)}</p>
                        <p className="text-sm text-slate-600">{dep.people_joined} / {dep.max_size} {t('peopleJoined')} — join and pay about <b>{pkr(perPerson)}</b> {t('perPersonNow')}</p>
                      </div>
                      <button onClick={() => joinDep(dep.id)} disabled={joined.has(dep.id) || dep.people_joined >= dep.max_size} className="btn-primary !px-5 !py-2.5 text-sm disabled:opacity-50">
                        {joined.has(dep.id) ? '✓ Joined' : t('joinGroup')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* budget calculator */}
          <section className="mt-8"><BudgetCalculator basePrice={trip.price} days={trip.days} /></section>

          {/* reviews */}
          <section className="mt-8">
            <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">{t('reviewsTitle')} ({trip.reviews_count})</h2>
            <div className="mt-4 space-y-3">
              {(data.reviews || []).length === 0 && <p className="text-slate-500">No reviews yet — be the first to share your experience.</p>}
              {(data.reviews || []).map((r) => (
                <article key={r.id} className="card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display font-bold">{r.user_name}</p>
                    <span className="text-sun-500">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{r.text}</p>
                  <p className="mt-2 text-xs text-slate-400">{formatDate(r.created_at)}</p>
                </article>
              ))}
            </div>
            <form onSubmit={submitReview} className="card mt-4 p-4">
              <h3 className="font-display font-bold">{t('writeReview')}</h3>
              <div className="mt-3 flex gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} type="button" onClick={() => setReviewRating(s)} className={`text-2xl ${s <= reviewRating ? 'text-sun-500' : 'text-slate-300'}`}>★</button>
                ))}
              </div>
              <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={3} placeholder="How was the trip?" className="input mt-3" />
              <button type="submit" className="btn-primary mt-3 !px-5 !py-2.5 text-sm">Post review</button>
            </form>
          </section>

          {/* FAQ */}
          {trip.faqs?.length > 0 && (
            <section className="mt-8">
              <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">{t('faq')}</h2>
              <div className="mt-3 space-y-3">
                {trip.faqs.map((f, i) => (
                  <details key={i} className="card p-4">
                    <summary className="cursor-pointer font-display font-semibold text-slate-900">{f.q}</summary>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </Reveal>

        {/* RIGHT COLUMN — STICKY BOOKING CARD, PRICE AT THE TOP */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 p-5 pb-4">
              {dropped && <span className="mb-2 inline-block rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">▼ {t('priceDropped')} — save {pkr(trip.previous_price - trip.price)}</span>}
              <div className="flex flex-wrap items-baseline gap-x-2">
                {dropped && <span className="text-base font-medium text-slate-400 line-through">{pkr(trip.previous_price)}</span>}
                <span className="price text-3xl tracking-tight sm:text-4xl">{pkr(trip.price)}</span>
                <span className="text-sm font-medium text-slate-500">{t('perPerson')}</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">{trip.days} {trip.days === 1 ? t('day') : t('days')} • {t('bestSeason')}: {trip.best_season}</p>
              <p className={`mt-2 text-sm font-bold ${lowSeats ? 'text-red-600' : 'text-brand-700'}`}>
                {lowSeats ? `🔥 ${t('onlySeatsLeft', { n: trip.seats_left })}` : `✓ ${trip.seats_left} ${t('seatsLeft')}`}
              </p>
            </div>
            <div className="space-y-4 p-5">
              <div>
                <label className="label">{t('selectDate')}</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} className="input" />
              </div>
              <TravellersSelector value={travellers} onChange={setTravellers} label={t('travellers')} />
              {priceCalc && (
                <div className="rounded-2xl bg-brand-50 p-4 text-sm">
                  <div className="flex justify-between"><span>{pkr(trip.price)} × {travellers} travellers</span><span className="font-semibold">{pkr(priceCalc.subtotal)}</span></div>
                  {priceCalc.discount > 0 && <div className="mt-1 flex justify-between text-brand-700"><span>Group discount (10%)</span><span className="font-semibold">− {pkr(priceCalc.discount)}</span></div>}
                  <div className="mt-2 flex justify-between border-t border-brand-200 pt-2 font-display text-base font-bold"><span>{t('total')}</span><span className="text-brand-800">{pkr(priceCalc.total)}</span></div>
                </div>
              )}
              <button
                onClick={() => navigate(`/book/${trip.slug || trip.id}`, { state: { date, travellers } })}
                disabled={trip.seats_left < 1}
                className="btn-primary w-full !py-3.5 text-base disabled:opacity-50"
              >
                {trip.seats_left < 1 ? 'Sold out' : `${t('bookNow')} — ${pkr(priceCalc ? priceCalc.total : trip.price)}`}
              </button>
              <p className="text-center text-xs text-slate-500">✓ {t('freeCancellation')} • JazzCash • Easypaisa • Bank • Card</p>
              {/* price alert */}
              <div className="rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-3.5">
                <p className="text-sm font-bold text-brand-900">🔔 {t('setPriceAlert')}</p>
                <div className="mt-2 flex gap-2">
                  <input type="number" value={alertPrice} onChange={(e) => setAlertPrice(e.target.value)} placeholder={`e.g. ${Math.round(trip.price * 0.9)}`} className="input !py-2 text-sm" />
                  <button onClick={setAlert} className="shrink-0 rounded-full bg-sun-400 px-4 py-2 text-sm font-semibold text-white hover:bg-sun-500">Set alert</button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">We notify you when the price falls below your target.</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* similar trips */}
      {similar.length > 0 && (
        <Reveal className="mt-12">
        <section>
          <h2 className="font-display text-2xl font-bold text-slate-900">{t('similarTrips')}</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similar.map((s) => <TripCard key={s.id} trip={s} />)}
          </div>
        </section>
        </Reveal>
      )}
    </div>
  );
}
