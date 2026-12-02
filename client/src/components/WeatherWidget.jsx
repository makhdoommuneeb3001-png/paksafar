import { useEffect, useState } from 'react';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';

export default function WeatherWidget({ lat, lng, name, bestSeason }) {
  const { t } = useApp();
  const [w, setW] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    if (!lat || !lng) { setLoading(false); return; }
    apiClient.weather(lat, lng, name).then((d) => { if (alive) { setW(d); setLoading(false); } }).catch(() => { if (alive) { setW({ available: false }); setLoading(false); } });
    return () => { alive = false; };
  }, [lat, lng, name]);
  if (loading) return <div className="skeleton h-24 w-full" />;
  if (!w || !w.available) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p className="font-display font-bold text-amber-800">🌤️ {t('weather')}</p>
        <p className="mt-1 text-sm text-amber-700">Weather is currently unavailable — we never show fake weather. Best season: <b>{bestSeason}</b>.</p>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-mountain-600 to-brand-700 p-4 text-white shadow-soft">
      <span className="text-4xl">🌤️</span>
      <div>
        <p className="font-display text-2xl font-bold">{w.temp}°C <span className="text-base font-medium text-white/80">in {w.name}</span></p>
        <p className="text-sm text-white/85 capitalize">{w.description} • Feels like {w.feelsLike}°C • Humidity {w.humidity}%</p>
        <p className="mt-1 text-xs font-semibold text-amber-200">Best season: {bestSeason}</p>
      </div>
    </div>
  );
}
