import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import { pkr, formatDate, imgProps } from '../lib/format';

export default function Dashboard() {
  const { user, t, toast, liveTick, authReady } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState('bookings');
  const [bookings, setBookings] = useState(null);
  const [wishlist, setWishlist] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [profile, setProfile] = useState({ name: '', phone: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const [msg, setMsg] = useState('');
  // Pay-your-share form (per-person split payments)
  const [payFor, setPayFor] = useState(null); // booking id with the form open
  const [payForm, setPayForm] = useState({ traveller_index: 0, amount: '', method: 'jazzcash', transaction_id: '' });
  const [payErr, setPayErr] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  useEffect(() => { if (!authReady) return; if (!user) navigate('/login'); }, [user, authReady, navigate]);
  useEffect(() => {
    if (!user) return;
    setProfile({ name: user.name, phone: user.phone || '' });
    apiClient.myBookings().then((d) => setBookings(d.bookings)).catch(() => setBookings([]));
    apiClient.wishlist().then((d) => setWishlist(d.wishlist)).catch(() => {});
    apiClient.myAlerts().then((d) => setAlerts(d.alerts)).catch(() => {});
  }, [user, liveTick]);

  if (!authReady) return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><div className="skeleton h-40 w-full" /></div>;
  if (!user) return null;

  const cancel = async (id) => {
    if (!window.confirm('Cancel this booking? Seats will be released and the amount refunded as per the free-cancellation policy.')) return;
    try { await apiClient.cancelBooking(id); toast('Booking cancelled.'); } catch (e) { toast(e.response?.data?.error || 'Could not cancel.', 'drop'); }
  };
  const downloadPdf = (b) => {
    const doc = new jsPDF();
    doc.setFontSize(20); doc.text('PakSafar — Booking Confirmation', 14, 20);
    doc.setFontSize(12);
    doc.text(`Booking ID: ${b.booking_code}`, 14, 32);
    doc.text(`Trip: ${b.trip_name}`, 14, 42);
    doc.text(`Travel date: ${b.travel_date}`, 14, 52);
    doc.text(`Travellers: ${b.travellers}`, 14, 62);
    doc.text(`Total: PKR ${b.amount.toLocaleString('en-PK')}`, 14, 72);
    doc.text(`Payment: ${b.payment_method} — Status: ${b.status}`, 14, 82);
    doc.save(`PakSafar-${b.booking_code}.pdf`);
  };
  const saveProfile = async (e) => {
    e.preventDefault();
    try { const { user: u } = await apiClient.updateProfile(profile); setMsg('Profile saved.'); toast('Profile saved.'); } catch { setMsg('Could not save profile.'); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    try { await apiClient.changePassword({ currentPassword: pw.current, newPassword: pw.next }); setMsg('Password changed.'); setPw({ current: '', next: '' }); } catch (err) { setMsg(err.response?.data?.error || 'Could not change password.'); }
  };

  const statusColor = (s) => s === 'Confirmed' ? 'bg-brand-100 text-brand-800' : s === 'Cancelled' ? 'bg-red-100 text-red-800' : s === 'Partially Paid' ? 'bg-amber-100 text-amber-800' : 'bg-sun-100 text-brand-900';

  const openPay = (b) => {
    const first = (b.payment_summary?.shares || []).find((s) => s.remaining > 0);
    if (!first) return;
    setPayForm({ traveller_index: first.index, amount: first.remaining, method: 'jazzcash', transaction_id: '' });
    setPayErr('');
    setPayFor(b.id);
  };
  const submitPayment = async (b) => {
    setPayErr('');
    const amount = Number(payForm.amount);
    if (!amount || amount <= 0) { setPayErr('Enter an amount greater than 0.'); return; }
    setPayBusy(true);
    try {
      const res = await apiClient.addBookingPayment(b.id, { traveller_index: payForm.traveller_index, amount, method: payForm.method, transaction_id: payForm.transaction_id.trim() });
      setBookings(bookings.map((x) => x.id === b.id ? { ...x, ...res.booking, payment_summary: res.payment_summary } : x));
      setPayFor(null);
      toast('Payment recorded — pending admin verification.');
    } catch (e) { setPayErr(e.response?.data?.error || 'Could not record payment.'); }
    setPayBusy(false);
  };

  const tabs = [
    { key: 'bookings', label: t('myBookings') },
    { key: 'wishlist', label: t('myWishlist') },
    { key: 'alerts', label: t('myAlerts') },
    { key: 'profile', label: t('profile') },
  ];

  return (
    <div className="page-enter mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />My dashboard</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900">Hello, {user.name.split(' ')[0]} 👋</h1>
      <p className="mt-1 text-slate-600">Your trips, bookings and alerts — all live.</p>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tb) => (
          <button key={tb.key} onClick={() => setTab(tb.key)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === tb.key ? 'bg-sun-400 text-brand-950' : 'bg-white text-slate-700 shadow-soft hover:bg-brand-50'}`}>{tb.label}</button>
        ))}
      </div>

      {tab === 'bookings' && (
        <div className="mt-5 space-y-4">
          {!bookings ? <div className="skeleton h-40 w-full" />
            : bookings.length === 0 ? (
              <div className="card p-10 text-center"><p className="text-4xl">🧳</p><p className="mt-3 font-display font-bold">No bookings yet</p><p className="mt-1 text-sm text-slate-500">Your trips will appear here with live status.</p><Link to="/trips" className="btn-primary mt-5">Browse trips</Link></div>
            ) : bookings.map((b) => (
              <article key={b.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                <img {...imgProps(b.trip_image, b.trip_name)} className="h-36 w-full rounded-2xl object-cover sm:h-32 sm:w-48" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold">{b.trip_name}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusColor(b.status)}`}>{b.status === 'Confirmed' ? t('confirmed') : b.status === 'Cancelled' ? t('cancelled') : b.status === 'Partially Paid' ? t('partiallyPaid') : t('paymentPending')}</span>
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">● LIVE</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{formatDate(b.travel_date)} • {b.travellers} traveller{b.travellers > 1 ? 's' : ''} • {b.payment_method} • <span className="font-mono">{b.booking_code}</span></p>
                  <p className="mt-1 font-display text-xl font-extrabold text-brand-800">{pkr(b.amount)}</p>
                  {/* PER-PERSON PAYMENT STATUS — live from the server */}
                  {b.payment_summary && (
                    <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm">
                      <p className="font-semibold text-slate-800">Paid {pkr(b.payment_summary.totalPaid)} of {pkr(b.amount)} • Remaining {pkr(b.payment_summary.balance)}</p>
                      <div className="mt-2 space-y-1">
                        {b.payment_summary.shares.map((s) => (
                          <p key={s.index} className="flex justify-between gap-2 text-slate-600">
                            <span>{s.name} — share {pkr(s.share)}</span>
                            <span className={s.remaining === 0 ? 'font-semibold text-brand-700' : ''}>{s.remaining === 0 ? '✓ Paid' : `${pkr(s.paid)} paid • ${pkr(s.remaining)} left`}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* PAY YOUR SHARE — strict: the server rejects anything above the remaining share */}
                  {b.status !== 'Cancelled' && b.payment_summary && b.payment_summary.balance > 0 && (
                    <div className="mt-3">
                      <button onClick={() => payFor === b.id ? setPayFor(null) : openPay(b)} className="rounded-full bg-sun-400 px-4 py-2 text-sm font-semibold text-brand-950 hover:bg-sun-500">💳 {payFor === b.id ? 'Close payment form' : 'Pay your share'}</button>
                      {payFor === b.id && (
                        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                          <label className="label">Who is paying?</label>
                          <select value={payForm.traveller_index} onChange={(e) => { const idx = Number(e.target.value); const share = b.payment_summary.shares[idx]; setPayForm({ ...payForm, traveller_index: idx, amount: share.remaining }); }} className="input">
                            {b.payment_summary.shares.filter((s) => s.remaining > 0).map((s) => <option key={s.index} value={s.index}>{s.name} — {pkr(s.remaining)} remaining</option>)}
                          </select>
                          <label className="label mt-3">Amount (PKR) — cannot exceed the remaining share</label>
                          <input type="number" min="1" max={b.payment_summary.shares[payForm.traveller_index]?.remaining || 0} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="input" />
                          <label className="label mt-3">Method</label>
                          <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="input">
                            <option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="bank">Bank Transfer</option>
                          </select>
                          <label className="label mt-3">Transaction ID / reference</label>
                          <input value={payForm.transaction_id} onChange={(e) => setPayForm({ ...payForm, transaction_id: e.target.value })} className="input" placeholder="e.g. 9XK2…" />
                          {payErr && <p className="mt-2 text-sm font-medium text-red-600">{payErr}</p>}
                          <button onClick={() => submitPayment(b)} disabled={payBusy} className="btn-primary mt-3 w-full">{payBusy ? 'Recording…' : `Record payment — ${pkr(Number(payForm.amount) || 0)}`}</button>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => downloadPdf(b)} className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200">⬇ {t('downloadPdf')}</button>
                    <a className="rounded-full bg-brand-100 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-200" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`My PakSafar booking ${b.booking_code}: ${b.trip_name}, ${b.travel_date}.`)}`}>{t('shareWhatsapp')}</a>
                    {b.status !== 'Cancelled' && <button onClick={() => cancel(b.id)} className="rounded-full bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100">{t('cancelBooking')}</button>}
                  </div>
                </div>
              </article>
            ))}
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {wishlist.length === 0 && <p className="text-slate-500">No saved trips yet — tap the heart on any trip to save it here.</p>}
          {wishlist.map((trip) => (
            <article key={trip.id} className="card overflow-hidden">
              <img {...imgProps((trip.images || [])[0], trip.name)} className="h-44 w-full object-cover" />
              <div className="p-4">
                <h3 className="font-display font-bold">{trip.name}</h3>
                <p className="mt-1 font-display text-xl font-extrabold text-brand-800">{pkr(trip.price)} <span className="text-sm font-medium text-slate-500">per person</span></p>
                <Link to={`/trips/${trip.slug || trip.id}`} className="btn-primary mt-3 !px-4 !py-2 text-sm">View trip</Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'alerts' && (
        <div className="mt-5 space-y-3">
          {alerts.length === 0 && <p className="text-slate-500">No price alerts yet — set one from any trip page and we will notify you when the price drops.</p>}
          {alerts.map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-display font-bold">{a.trip?.name || 'Trip'}</p>
                <p className="text-sm text-slate-600">Alert when price falls below <b>{pkr(a.target_price)}</b> — current: <b>{a.trip ? pkr(a.trip.price) : '—'}</b></p>
                <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${a.status === 'triggered' ? 'bg-brand-100 text-brand-800' : 'bg-sun-100 text-brand-900'}`}>{a.status === 'triggered' ? '✓ Triggered — price dropped!' : 'Active'}</span>
              </div>
              <button onClick={async () => { await apiClient.removeAlert(a.id); setAlerts(alerts.filter((x) => x.id !== a.id)); }} className="rounded-full bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100">Remove</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'profile' && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <form onSubmit={saveProfile} className="card p-5 sm:p-6">
            <h2 className="font-display font-bold">Profile settings</h2>
            <div className="mt-4 space-y-4">
              <div><label className="label">Full name</label><input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="input" /></div>
              <div><label className="label">Phone</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="input" /></div>
              <div><label className="label">Email</label><input value={user.email} disabled className="input opacity-60" /></div>
              <button className="btn-primary">Save profile</button>
            </div>
          </form>
          <form onSubmit={changePw} className="card p-5 sm:p-6">
            <h2 className="font-display font-bold">Change password</h2>
            <div className="mt-4 space-y-4">
              <div><label className="label">Current password</label><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className="input" /></div>
              <div><label className="label">New password</label><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className="input" /></div>
              <button className="btn-primary">Change password</button>
            </div>
          </form>
          {msg && <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 lg:col-span-2">{msg}</p>}
        </div>
      )}
    </div>
  );
}
