import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import TripCard from '../components/TripCard';
import { SkeletonCard } from '../components/Skeleton';
import { pkr } from '../lib/format';

const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir', 'Islamabad Capital Territory'];
const INTERESTS = ['Mountains', 'Lakes', 'Culture', 'Beach', 'History', 'Food', 'Rivers', 'Hiking', 'Desert', 'City', 'Valleys', 'Forests', 'Nature'];

export default function Trips() {
  const { t, liveTick, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const [trips, setTrips] = useState(null);
  const [saved, setSaved] = useState(new Set());
  const [maxPrice, setMaxPrice] = useState(60000);

  const q = params.get('q') || '';
  const province = params.get('province') || '';
  const sort = params.get('sort') || '';
  const interest = params.get('interest') || '';
  const days = params.get('days') || '';

  const setParam = (key, val) => {
    const next = new URLSearchParams(params);
    if (val) next.set(key, val); else next.delete(key);
    setParams(next);
  };

  useEffect(() => {
    setTrips(null);
    const query = {};
    if (q) query.q = q;
    if (province) query.province = province;
    if (sort) query.sort = sort;
    if (interest) query.interest = interest;
    if (days) query.days = days;
    query.maxPrice = maxPrice;
    apiClient.trips(query).then((d) => setTrips(d.trips)).catch(() => setTrips([]));
  }, [q, province, sort, interest, days, maxPrice, liveTick]);

  useEffect(() => {
    if (localStorage.getItem('paksafar_token')) apiClient.me().then(({ user }) => setSaved(new Set(user.wishlist || []))).catch(() => {});
  }, []);

  const toggleSave = async (id) => {
    try {
      const { saved: s } = await apiClient.toggleWishlist(id);
      setSaved((prev) => { const n = new Set(prev); if (s) n.add(id); else n.delete(id); return n; });
      toast(s ? 'Trip saved to your wishlist.' : 'Trip removed from wishlist.');
    } catch { toast('Please log in to save trips.', 'drop'); }
  };

  const hasFilters = q || province || interest || days || maxPrice < 60000 || sort;

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />All of Pakistan</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">{t('allTrips')}</h1>
      <p className="mt-1 text-slate-600">Real trips across Pakistan — live prices in PKR, live seat availability.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* FILTERS */}
        <aside className="card h-fit p-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold">Filters</h2>
            {hasFilters && <button onClick={() => { setParams({}); setMaxPrice(60000); }} className="text-sm font-semibold text-brand-700 hover:underline">{t('clearFilters')}</button>}
          </div>
          <div className="mt-4 space-y-5">
            <div>
              <label className="label">{t('search')}</label>
              <input value={q} onChange={(e) => setParam('q', e.target.value)} placeholder="Hunza, Swat, beach…" className="input" />
            </div>
            <div>
              <label className="label">{t('province')}</label>
              <select value={province} onChange={(e) => setParam('province', e.target.value)} className="input">
                <option value="">All provinces</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="label">{t('budget')}: up to <b>{pkr(maxPrice)}</b></label>
              <input type="range" min="5000" max="60000" step="1000" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="w-full accent-terracotta-600" />
              <div className="flex justify-between text-xs text-slate-500"><span>PKR 5,000</span><span>PKR 60,000</span></div>
            </div>
            <div>
              <label className="label">{t('duration')}</label>
              <div className="flex flex-wrap gap-2">
                {['', '1', '2', '3', '4', '5', '6'].map((d) => (
                  <button key={d || 'all'} onClick={() => setParam('days', d)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${days === d ? 'bg-terracotta-600 text-white' : 'bg-sand-100 text-slate-700 hover:bg-sand-200'}`}>{d ? `${d} day${d === '1' ? '' : 's'}` : 'Any'}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">{t('interest')}</label>
              <div className="flex flex-wrap gap-2">
                {INTERESTS.map((i) => (
                  <button key={i} onClick={() => setParam('interest', interest === i ? '' : i)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${interest === i ? 'bg-terracotta-600 text-white' : 'bg-sand-100 text-slate-700 hover:bg-sand-200'}`}>{i}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">{t('sort')}</label>
              <select value={sort} onChange={(e) => setParam('sort', e.target.value)} className="input">
                <option value="">Recommended</option>
                <option value="price-asc">{t('priceLowHigh')}</option>
                <option value="price-desc">{t('priceHighLow')}</option>
                <option value="rating">{t('topRated')}</option>
                <option value="shortest">{t('shortest')}</option>
              </select>
            </div>
          </div>
        </aside>

        {/* RESULTS */}
        <div>
          <p className="mb-4 text-sm font-medium text-slate-600">{trips ? `${trips.length} trip${trips.length === 1 ? '' : 's'} found` : t('loading')}</p>
          {!trips ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}</div>
          ) : trips.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-4xl">🔍</p>
              <p className="mt-3 font-display font-bold text-slate-900">{t('noTrips')}</p>
              <button onClick={() => { setParams({}); setMaxPrice(60000); }} className="btn-primary mt-5">{t('clearFilters')}</button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {trips.map((trip) => <TripCard key={trip.id} trip={trip} onToggleSave={toggleSave} saved={saved.has(trip.id)} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
