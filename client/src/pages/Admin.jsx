import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import { pkr, formatDate } from '../lib/format';

// Field configs for the generic admin editor. Types: text | number | textarea | select | checkbox | json
const FIELDS = {
  trips: [
    { k: 'name', label: 'Trip name', type: 'text' }, { k: 'slug', label: 'Slug', type: 'text' },
    { k: 'province', label: 'Province', type: 'select', options: ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir', 'Islamabad Capital Territory'] },
    { k: 'location_id', label: 'Location ID', type: 'text' },
    { k: 'days', label: 'Days', type: 'number' }, { k: 'price', label: 'Price (PKR)', type: 'number' },
    { k: 'previous_price', label: 'Previous price (PKR, for price-drop badge)', type: 'number' },
    { k: 'best_season', label: 'Best season', type: 'text' },
    { k: 'seats_left', label: 'Seats left (live)', type: 'number' },
    { k: 'road_status', label: 'Road / season status', type: 'text' },
    { k: 'pickup', label: 'Pickup point', type: 'text' },
    { k: 'deal_of_week', label: 'Deal of the week', type: 'checkbox' },
    { k: 'free_cancellation', label: 'Free cancellation', type: 'checkbox' },
    { k: 'images', label: 'Images (one URL per line)', type: 'json' },
    { k: 'interests', label: 'Interests (comma separated)', type: 'csv' },
    { k: 'highlights', label: 'Highlights (one per line)', type: 'json' },
    { k: 'included', label: 'Included (one per line)', type: 'json' },
    { k: 'excluded', label: 'Excluded (one per line)', type: 'json' },
  ],
  locations: [
    { k: 'name', label: 'Location name', type: 'text' },
    { k: 'province', label: 'Province', type: 'select', options: ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir', 'Islamabad Capital Territory'] },
    { k: 'description', label: 'Description', type: 'textarea' },
    { k: 'image', label: 'Image URL', type: 'text' },
    { k: 'lat', label: 'Latitude', type: 'number' }, { k: 'lng', label: 'Longitude', type: 'number' },
    { k: 'best_season', label: 'Best season', type: 'text' },
    { k: 'tags', label: 'Tags (comma separated)', type: 'csv' },
  ],
  bookings: [
    { k: 'travel_date', label: 'Travel date', type: 'text' }, { k: 'travellers', label: 'Travellers', type: 'number' },
    { k: 'amount', label: 'Amount (PKR)', type: 'number' },
    { k: 'status', label: 'Status', type: 'select', options: ['Payment Pending', 'Confirmed', 'Cancelled'] },
    { k: 'payment_method', label: 'Payment method', type: 'text' },
    { k: 'transaction_id', label: 'Transaction ID', type: 'text' },
  ],
  users: [
    { k: 'name', label: 'Name', type: 'text' }, { k: 'email', label: 'Email', type: 'text' },
    { k: 'phone', label: 'Phone', type: 'text' },
    { k: 'role', label: 'Role', type: 'select', options: ['user', 'admin'] },
    { k: 'blocked', label: 'Blocked', type: 'checkbox' },
    { k: 'password', label: 'New password (leave blank to keep)', type: 'text' },
  ],
  reviews: [
    { k: 'user_name', label: 'Reviewer', type: 'text' }, { k: 'rating', label: 'Rating (1-5)', type: 'number' },
    { k: 'text', label: 'Review text', type: 'textarea' }, { k: 'approved', label: 'Approved', type: 'checkbox' },
  ],
  guides: [
    { k: 'name', label: 'Guide name', type: 'text' }, { k: 'region', label: 'Region', type: 'text' },
    { k: 'photo', label: 'Photo URL', type: 'text' }, { k: 'rate_per_day', label: 'Rate per day (PKR)', type: 'number' },
    { k: 'rating', label: 'Rating', type: 'number' }, { k: 'verified', label: 'Verified', type: 'checkbox' },
    { k: 'languages', label: 'Languages (comma separated)', type: 'csv' },
    { k: 'bio', label: 'Bio', type: 'textarea' },
  ],
  promo_codes: [
    { k: 'code', label: 'Code', type: 'text' }, { k: 'discount_pct', label: 'Discount %', type: 'number' },
    { k: 'expiry', label: 'Expiry (YYYY-MM-DD)', type: 'text' }, { k: 'active', label: 'Active', type: 'checkbox' },
  ],
  group_departures: [
    { k: 'trip_id', label: 'Trip ID', type: 'text' }, { k: 'travel_date', label: 'Travel date', type: 'text' },
    { k: 'people_joined', label: 'People joined', type: 'number' },
  ],
  price_alerts: [
    { k: 'target_price', label: 'Target price (PKR)', type: 'number' },
    { k: 'status', label: 'Status', type: 'select', options: ['active', 'triggered'] },
  ],
};

const COLLECTIONS = [
  { key: 'trips', label: 'Trips' }, { key: 'locations', label: 'Locations' }, { key: 'bookings', label: 'Bookings' },
  { key: 'users', label: 'Users' }, { key: 'reviews', label: 'Reviews' }, { key: 'guides', label: 'Guides' },
  { key: 'promo_codes', label: 'Promo Codes' }, { key: 'group_departures', label: 'Group Departures' },
  { key: 'price_alerts', label: 'Price Alerts' },
];

function fieldToInput(f, item) {
  const v = item[f.k];
  if (f.type === 'json') return Array.isArray(v) ? v.join('\n') : (v || '');
  if (f.type === 'csv') return Array.isArray(v) ? v.join(', ') : (v || '');
  if (f.type === 'checkbox') return Boolean(v);
  return v ?? '';
}
function inputToField(f, raw) {
  if (f.type === 'number') return raw === '' || raw === null ? null : Number(raw);
  if (f.type === 'checkbox') return Boolean(raw);
  if (f.type === 'json') return String(raw || '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (f.type === 'csv') return String(raw || '').split(',').map((s) => s.trim()).filter(Boolean);
  return raw;
}

export default function Admin() {
  const { user, toast, liveTick } = useApp();
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [col, setCol] = useState('trips');
  const [items, setItems] = useState(null);
  const [trashMode, setTrashMode] = useState(false);
  const [editing, setEditing] = useState(null); // {item|null, values}
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user && user.role !== 'admin') navigate('/'); else if (!user) navigate('/login'); }, [user, navigate]);
  useEffect(() => { if (user?.role === 'admin') apiClient.adminOverview().then(setOverview).catch(() => {}); }, [user, liveTick]);
  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    setItems(null);
    apiClient.adminList(col, trashMode).then((d) => setItems(d.items)).catch(() => setItems([]));
  }, [col, trashMode, user, liveTick]);

  if (!user || user.role !== 'admin') return null;

  const reload = () => apiClient.adminList(col, trashMode).then((d) => setItems(d.items)).catch(() => {});

  const startEdit = (item) => {
    const values = {};
    FIELDS[col].forEach((f) => { values[f.k] = fieldToInput(f, item || {}); });
    setEditing({ item, values });
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {};
      FIELDS[col].forEach((f) => { const v = inputToField(f, editing.values[f.k]); if (v !== '' && v !== null && v !== undefined) body[f.k] = v; });
      if (editing.item) await apiClient.adminUpdate(col, editing.item.id, body);
      else await apiClient.adminCreate(col, body);
      toast(editing.item ? 'Updated.' : 'Created.');
      setEditing(null);
      reload();
    } catch (err) { toast(err.response?.data?.error || 'Save failed.', 'drop'); }
    setBusy(false);
  };
  const doTrash = async (id) => { if (!window.confirm('Move this to trash? You can restore it later.')) return; await apiClient.adminTrash(col, id); toast('Moved to trash.'); reload(); };
  const doRestore = async (id) => { await apiClient.adminRestore(col, id); toast('Restored.'); reload(); };
  const doDelete = async (id) => { if (!window.confirm('PERMANENTLY delete this? This cannot be undone.')) return; await apiClient.adminDelete(col, id); toast('Permanently deleted.'); reload(); };
  const confirmBooking = async (id) => { await apiClient.adminConfirmBooking(id); toast('Booking confirmed — the traveller sees it live.'); reload(); };

  const label = (item) => item.name || item.trip_name || item.booking_code || item.code || item.email || item.user_name || item.id;
  const sub = (item) => {
    if (col === 'trips') return `${item.province} • ${item.days} days • ${pkr(item.price)}${item.previous_price ? ` (was ${pkr(item.previous_price)})` : ''} • ${item.seats_left} seats left`;
    if (col === 'bookings') return `${item.trip_name} • ${formatDate(item.travel_date)} • ${item.travellers} travellers • ${pkr(item.amount)} • ${item.payment_method} ${item.transaction_id ? `• TXN ${item.transaction_id}` : ''}`;
    if (col === 'users') return `${item.email} • ${item.role}${item.blocked ? ' • BLOCKED' : ''}`;
    if (col === 'reviews') return `Trip ${item.trip_id} • ★${item.rating} • ${item.approved ? 'approved' : 'hidden'}`;
    if (col === 'locations') return `${item.province} • ${item.best_season}`;
    if (col === 'guides') return `${item.region} • ${pkr(item.rate_per_day)}/day • ★${item.rating}${item.verified ? ' • verified' : ''}`;
    if (col === 'promo_codes') return `${item.discount_pct}% off • expires ${item.expiry} • used ${item.usage_count}x • ${item.active ? 'active' : 'inactive'}`;
    if (col === 'group_departures') return `${item.trip_id} • ${formatDate(item.travel_date)} • ${item.people_joined}/${item.max_size} joined`;
    if (col === 'price_alerts') return `Trip ${item.trip_id} • target ${pkr(item.target_price)} • ${item.status}`;
    return item.id;
  };

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-extrabold text-slate-900">Admin Dashboard</h1>
      <p className="mt-1 text-slate-600">Manage everything — trips, locations, bookings, users, reviews. Changes go live instantly.</p>

      {/* OVERVIEW */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            { k: 'Trips', v: overview.totals.trips }, { k: 'Bookings', v: overview.totals.bookings },
            { k: 'Users', v: overview.totals.users }, { k: 'Pending payments', v: overview.totals.pendingPayments },
            { k: 'Revenue (Confirmed)', v: pkr(overview.totals.revenue) },
          ].map((s) => (
            <div key={s.k} className="card p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{s.k}</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-brand-800">{s.v}</p>
            </div>
          ))}
        </div>
      )}

      {/* COLLECTION TABS */}
      <div className="mt-8 flex gap-2 overflow-x-auto pb-2">
        {COLLECTIONS.map((c) => (
          <button key={c.key} onClick={() => { setCol(c.key); setTrashMode(false); }} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${col === c.key ? 'bg-sun-400 text-brand-950' : 'bg-white text-slate-700 shadow-soft hover:bg-brand-50'}`}>{c.label}</button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{COLLECTIONS.find((c) => c.key === col).label} {trashMode && '(Trash)'}</h2>
        <div className="flex gap-2">
          <button onClick={() => setTrashMode(!trashMode)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${trashMode ? 'bg-red-600 text-white' : 'bg-white text-slate-700 shadow-soft hover:bg-red-50 hover:text-red-700'}`}>🗑️ {trashMode ? 'Back to live items' : 'View trash'}</button>
          {!trashMode && <button onClick={() => startEdit(null)} className="btn-primary !px-4 !py-2 text-sm">+ Add new</button>}
        </div>
      </div>

      {/* LIST */}
      <div className="mt-4 space-y-3">
        {!items ? <div className="skeleton h-32 w-full" />
          : items.length === 0 ? (
            <div className="card p-10 text-center text-slate-500">{trashMode ? 'Trash is empty — nothing deleted.' : 'Nothing here yet. Click “Add new” to create one.'}</div>
          ) : items.map((item) => (
            <div key={item.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-display font-bold text-slate-900">{label(item)}</p>
                <p className="mt-0.5 text-sm text-slate-600">{sub(item)}</p>
                <p className="mt-0.5 font-mono text-xs text-slate-400">{item.id}{item.deleted_at ? ` • deleted ${formatDate(item.deleted_at)}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {col === 'bookings' && item.status === 'Payment Pending' && !trashMode && (
                  <button onClick={() => confirmBooking(item.id)} className="rounded-full bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">✓ Confirm payment</button>
                )}
                {!trashMode && <button onClick={() => startEdit(item)} className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">Edit</button>}
                {!trashMode && <button onClick={() => doTrash(item.id)} className="rounded-full bg-sun-100 px-4 py-2 text-sm font-semibold text-brand-900 hover:bg-sun-200">🗑️ Trash</button>}
                {trashMode && <button onClick={() => doRestore(item.id)} className="rounded-full bg-brand-100 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-200">↩ Restore</button>}
                {trashMode && <button onClick={() => doDelete(item.id)} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete forever</button>}
              </div>
            </div>
          ))}
      </div>

      {/* EDITOR MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={() => setEditing(null)}>
          <form onSubmit={saveEdit} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-lift sm:rounded-3xl sm:p-6">
            <h3 className="font-display text-xl font-bold">{editing.item ? `Edit — ${label(editing.item)}` : `Add new ${COLLECTIONS.find((c) => c.key === col).label.slice(0, -1)}`}</h3>
            {col === 'trips' && <p className="mt-1 text-sm text-brand-900">⚠️ Lowering the price here records price history, shows the “Price Dropped” badge, and notifies users with alerts.</p>}
            {col === 'trips' && <p className="mt-1 text-sm text-slate-500">⭐ Rating &amp; review count are calculated automatically from real traveller reviews — manage them in the Reviews tab. Group size and total seats are fixed at 30 for every trip.</p>}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {FIELDS[col].map((f) => (
                <div key={f.k} className={f.type === 'textarea' || f.type === 'json' ? 'sm:col-span-2' : ''}>
                  <label className="label">{f.label}</label>
                  {f.type === 'select' ? (
                    <select value={editing.values[f.k] ?? ''} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.k]: e.target.value } })} className="input">
                      <option value="">—</option>
                      {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.type === 'checkbox' ? (
                    <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={Boolean(editing.values[f.k])} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.k]: e.target.checked } })} className="h-5 w-5 accent-sun-500" /> Yes</label>
                  ) : f.type === 'textarea' || f.type === 'json' ? (
                    <textarea rows={3} value={editing.values[f.k] ?? ''} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.k]: e.target.value } })} className="input" />
                  ) : (
                    <input type={f.type === 'number' ? 'number' : 'text'} value={editing.values[f.k] ?? ''} onChange={(e) => setEditing({ ...editing, values: { ...editing.values, [f.k]: e.target.value } })} className="input" />
                  )}
                </div>
              ))}
            </div>
            <div className="mt-6 flex gap-3">
              <button type="submit" disabled={busy} className="btn-primary flex-1">{busy ? 'Saving…' : 'Save'}</button>
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost">Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
