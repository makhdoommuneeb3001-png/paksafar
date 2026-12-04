import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { jsPDF } from 'jspdf';
import { apiClient } from '../lib/api';
import { useApp } from '../context/AppContext';
import TravellersSelector from '../components/TravellersSelector';
import { pkr } from '../lib/format';
import Reveal from '../components/Reveal';

let stripePromise = null;

function CardPay({ amount, onPaid, onError, disabled }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    if (!stripe || !elements) return;
    setBusy(true);
    try {
      const { clientSecret } = await apiClient.cardIntent(amount);
      const card = elements.getElement(CardElement);
      const res = await stripe.confirmCardPayment(clientSecret, { payment_method: { card } });
      if (res.error) { onError(res.error.message); setBusy(false); return; }
      if (res.paymentIntent && res.paymentIntent.status === 'succeeded') onPaid(res.paymentIntent.id);
      else { onError('Payment did not complete. Status: ' + (res.paymentIntent ? res.paymentIntent.status : 'unknown')); setBusy(false); }
    } catch (e) { onError(e.response?.data?.error || e.message || 'Card payment failed.'); setBusy(false); }
  };
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-300 bg-white p-3"><CardElement options={{ style: { base: { fontSize: '16px' } } }} /></div>
      <p className="text-xs text-slate-500">Stripe TEST mode — use test card 4242 4242 4242 4242, any future date, any CVC. No real money is charged.</p>
      <button type="button" onClick={pay} disabled={busy || disabled || !stripe} className="btn-primary w-full !py-3.5">Pay {pkr(amount)} with card</button>
    </div>
  );
}

export default function Booking() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authReady, toast } = useApp();
  const [trip, setTrip] = useState(null);
  const [guides, setGuides] = useState([]);
  const [payCfg, setPayCfg] = useState(null);
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(location.state?.date || '');
  const [travellers, setTravellers] = useState(location.state?.travellers || 2);
  const [guideId, setGuideId] = useState('');
  const [promo, setPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [method, setMethod] = useState('jazzcash');
  const [txnId, setTxnId] = useState('');
  const [payNow, setPayNow] = useState(new Set([0])); // traveller indices whose share is paid now
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    apiClient.trip(id).then((d) => setTrip(d.trip)).catch(() => setErr('Trip not found.'));
    apiClient.guides().then((d) => setGuides(d.guides)).catch(() => {});
    apiClient.paymentsConfig().then(setPayCfg).catch(() => {});
  }, [id]);

  // Booking requires an account — send logged-out visitors to log in, then
  // bring them straight back here (with the date/travellers they picked).
  useEffect(() => {
    if (!authReady) return;
    if (!user) navigate('/login', { state: { from: { pathname: location.pathname, state: location.state } }, replace: true });
  }, [user, authReady, navigate, location.pathname]);

  // Pre-fill traveller details from the signed-in account once it loads
  // (on a direct open/refresh the account arrives after the first render).
  useEffect(() => {
    if (user) {
      setName((v) => v || user.name || '');
      setEmail((v) => v || user.email || '');
      setPhone((v) => v || user.phone || '');
    }
  }, [user]);

  const guide = guides.find((g) => g.id === guideId);
  const calc = useMemo(() => {
    if (!trip) return null;
    const subtotal = trip.price * travellers;
    let discount = travellers >= 4 ? Math.round(subtotal * 0.1) : 0;
    if (promoMsg.includes('applied')) discount += Math.round((subtotal - discount) * 0.1);
    const guideCost = guide ? guide.rate_per_day * trip.days : 0;
    return { subtotal, discount, guideCost, total: subtotal - discount + guideCost };
  }, [trip, travellers, guide, promoMsg]);

  const applyPromo = () => {
    if (promo.trim().toUpperCase() === 'PAKSAFAR10') setPromoMsg('✓ Promo applied — 10% off.');
    else setPromoMsg('That code is not valid. Try PAKSAFAR10.');
  };

  // Per-person split (Sir's rule): shares are exact — base = floor(total / n),
  // first `remainder` travellers take one extra rupee. Matches the backend,
  // which rejects any payment above a traveller's share.
  const shares = useMemo(() => {
    if (!calc) return [];
    const base = Math.floor(calc.total / travellers);
    const rem = calc.total - base * travellers;
    return Array.from({ length: travellers }, (_, i) => base + (i < rem ? 1 : 0));
  }, [calc, travellers]);
  const payNowTotal = useMemo(() => shares.filter((_, i) => payNow.has(i)).reduce((a, s) => a + s, 0), [shares, payNow]);
  useEffect(() => { setPayNow(new Set([0])); }, [travellers]);

  const confirmManual = async (txnOverride, paymentsOverride) => {
    setErr('');
    if (!date) { setErr('Please pick a travel date.'); return; }
    if (!name.trim() || !email.trim()) { setErr('Please enter your name and email.'); return; }
    if (travellers < 1 || travellers > 30) { setErr('Travellers must be between 1 and 30.'); return; }
    setBusy(true);
    try {
      // One payment record per selected share — the server validates each
      // against that traveller's share and rejects any overpayment.
      const payments = paymentsOverride !== undefined ? paymentsOverride : [...payNow].sort((a, b) => a - b).map((i) => ({
        traveller_index: i, amount: shares[i], method,
        transaction_id: txnOverride || txnId.trim(),
        traveller_name: i === 0 ? name.trim() : `Traveller ${i + 1}`,
      }));
      const res = await apiClient.createBooking({
        trip_id: trip.id, travel_date: date, travellers, guide_id: guideId || '',
        payment_method: method, transaction_id: txnOverride || txnId.trim(), name: name.trim(), email: email.trim(), phone, promo_code: promo.trim() || undefined,
        payments,
      });
      setDone({ ...res.booking, payment_summary: res.payment_summary, payments: res.payments || [] });
      toast(method === 'card' ? 'Payment confirmed!' : (payments.length ? 'Booking created — payment pending verification.' : 'Booking created — pay your share from your dashboard.'));
    } catch (e) { setErr(e.response?.data?.error || 'Booking failed. Please try again.'); }
    setBusy(false);
  };

  const downloadPdf = () => {
    if (!done || !trip) return;
    const doc = new jsPDF();
    doc.setFontSize(20); doc.text('PakSafar — Booking Confirmation', 14, 20);
    doc.setFontSize(12);
    doc.text(`Booking ID: ${done.booking_code}`, 14, 32);
    doc.text(`Trip: ${trip.name} (${trip.province})`, 14, 42);
    doc.text(`Travel date: ${done.travel_date}`, 14, 52);
    doc.text(`Travellers: ${done.travellers}`, 14, 62);
    doc.text(`Total paid: PKR ${done.amount.toLocaleString('en-PK')}`, 14, 72);
    doc.text(`Payment: ${done.payment_method} — Status: ${done.status}`, 14, 82);
    doc.text('Day-by-day itinerary:', 14, 96);
    (trip.itinerary || []).forEach((d, i) => {
      doc.text(`Day ${d.day}: ${d.title}`, 14, 106 + i * 10);
    });
    doc.text('Thank you for travelling with PakSafar!', 14, 120 + (trip.itinerary || []).length * 10);
    doc.save(`PakSafar-${done.booking_code}.pdf`);
  };

  if (!trip && !err) return <div className="mx-auto max-w-3xl px-4 py-10"><div className="skeleton h-96 w-full" /></div>;
  if (err && !trip) return <div className="mx-auto max-w-3xl px-4 py-16 text-center"><p className="font-display text-xl font-bold">{err}</p><Link to="/trips" className="btn-primary mt-5">Browse trips</Link></div>;
  if (!authReady || !user) return <div className="mx-auto max-w-3xl px-4 py-10"><div className="skeleton h-96 w-full" /></div>;

  if (done) {
    return (
      <div className="page-enter mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="card p-8">
          <p className="text-5xl">🎉</p>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900">Booking {done.status === 'Confirmed' ? 'confirmed!' : 'received!'}</h1>
          <p className="mt-2 text-slate-600">Booking ID: <b className="font-mono text-brand-800">{done.booking_code}</b></p>
          <p className="mt-1 text-slate-600">{trip.name} • {done.travel_date} • {done.travellers} traveller{done.travellers > 1 ? 's' : ''} • <b>{pkr(done.amount)}</b></p>
          {done.status === 'Payment Pending' && (
            <p className="mx-auto mt-4 max-w-md rounded-2xl bg-sun-100 px-4 py-3 text-sm text-brand-900">Your booking is <b>Payment Pending</b> — our team verifies your {done.payment_method} payment (transaction ID: {done.transaction_id || 'not provided yet'}) and confirms it. You will see the live status in your dashboard.</p>
          )}
          {done.status === 'Partially Paid' && done.payment_summary && (
            <p className="mx-auto mt-4 max-w-md rounded-2xl bg-sun-100 px-4 py-3 text-sm text-brand-900">Your booking is <b>Partially Paid</b> — paid now <b>{pkr(done.payment_summary.totalPaid)}</b>, remaining <b>{pkr(done.payment_summary.balance)}</b>. Our team verifies your payment (transaction ID: {done.transaction_id || 'not provided yet'}) and the rest can be paid from your dashboard. Each traveller's share is tracked separately — overpayment is not accepted.</p>
          )}
          {done.status === 'Confirmed' && done.payment_summary && done.payment_summary.totalPaid > 0 && (
            <p className="mx-auto mt-4 max-w-md rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-900">Fully paid — <b>{pkr(done.payment_summary.totalPaid)}</b>. Your booking is confirmed.</p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button onClick={downloadPdf} className="btn-primary">⬇ Download itinerary PDF</button>
            <a className="btn-outline" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`I booked ${trip.name} on PakSafar! Booking ${done.booking_code}, ${done.travel_date}, ${pkr(done.amount)}.`)}`}>Share on WhatsApp</a>
            <Link to="/dashboard" className="btn-ghost">Go to my dashboard →</Link>
          </div>
        </div>
      </div>
    );
  }

  const methods = [
    { key: 'jazzcash', label: 'JazzCash', note: 'Manual / sandbox — pay to the wallet number, enter your transaction ID.' },
    { key: 'easypaisa', label: 'Easypaisa', note: 'Manual / sandbox — pay to the wallet number, enter your transaction ID.' },
    { key: 'bank', label: 'Bank Transfer', note: 'Manual — transfer to the account, enter your transaction reference.' },
    { key: 'card', label: 'Debit / Credit Card', note: 'Stripe TEST mode — test card 4242… No real money is charged.' },
  ];

  return (
    <div className="page-enter mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <p className="kicker"><span className="kicker-dot" />Checkout</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-slate-900">Book: {trip.name}</h1>
      <p className="mt-1 text-slate-600">{trip.province} • {trip.days} days • <b className="text-brand-800">{pkr(trip.price)}</b> per person</p>

      {err && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <Reveal className="space-y-6">
          {/* STEP 1 */}
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">1. Date, travellers &amp; guide</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Travel date</label>
                <input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="input" />
              </div>
              <TravellersSelector value={travellers} onChange={setTravellers} label="Travellers" />
            </div>
            <div className="mt-4">
              <label className="label">Add a local guide (optional)</label>
              <select value={guideId} onChange={(e) => setGuideId(e.target.value)} className="input">
                <option value="">No guide</option>
                {guides.filter((g) => g.region === trip.province || g.region === trip.location_id || true).map((g) => (
                  <option key={g.id} value={g.id}>{g.name} — {g.region} — {pkr(g.rate_per_day)}/day ★{g.rating}</option>
                ))}
              </select>
              {guide && <p className="mt-2 text-sm text-slate-600">{guide.bio}</p>}
            </div>
            <div className="mt-4">
              <label className="label">Promo code</label>
              <div className="flex gap-2">
                <input value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="PAKSAFAR10" className="input" />
                <button type="button" onClick={applyPromo} className="btn-outline shrink-0">Apply</button>
              </div>
              {promoMsg && <p className={`mt-1 text-sm font-medium ${promoMsg.startsWith('✓') ? 'text-brand-700' : 'text-red-600'}`}>{promoMsg}</p>}
            </div>
          </section>

          {/* STEP 2 */}
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">2. Your details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label className="label">Full name</label><input value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Ali Ahmed" /></div>
              <div><label className="label">Phone</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="input" placeholder="03XX-XXXXXXX" /></div>
              <div className="sm:col-span-2"><label className="label">Email</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@example.com" /></div>
            </div>
            <p className="mt-3 text-sm text-slate-500">Booking as <b className="font-semibold text-slate-700">{user.name}</b> ({user.email}) — this booking will appear in your dashboard.</p>
          </section>

          {/* STEP 3 — PAYMENT */}
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold">3. Payment — {calc ? pkr(calc.total) : ''}</h2>

            {/* PER-PERSON SPLIT — Sir's rule: each traveller pays exactly their share; the server rejects any overpayment. */}
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="font-display font-bold text-slate-900">Split by traveller — {calc ? pkr(calc.total) : ''} total</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Each traveller pays exactly their share. Tick the shares you are paying now — the rest can be paid later from your dashboard. The system rejects any payment above a traveller's share.</p>
              <div className="mt-3 space-y-2">
                {shares.map((share, i) => (
                  <label key={i} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <input type="checkbox" checked={payNow.has(i)} onChange={() => setPayNow((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; })} className="h-5 w-5 accent-sun-500" />
                      {i === 0 ? (name.trim() || 'Traveller 1 (you)') : `Traveller ${i + 1}`}
                    </span>
                    <span className="font-display font-bold text-brand-800">{pkr(share)}</span>
                  </label>
                ))}
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-700">Paying now: <b className="text-brand-800">{pkr(payNowTotal)}</b> {calc && payNowTotal < calc.total && <span className="font-normal text-slate-500">• {pkr(calc.total - payNowTotal)} remaining for later</span>}</p>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {methods.map((m) => {
                const cfg = payCfg?.methods?.[m.key];
                const unavailable = m.key === 'card' && cfg && !cfg.configured;
                return (
                  <button key={m.key} type="button" onClick={() => !unavailable && setMethod(m.key)} disabled={unavailable}
                    className={`rounded-2xl border-2 p-4 text-left transition ${method === m.key ? 'border-brand-700 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-400'} ${unavailable ? 'opacity-50' : ''}`}>
                    <p className="font-display font-bold text-slate-900">{m.label} {unavailable && <span className="ml-1 rounded-full bg-sun-100 px-2 py-0.5 text-xs font-bold text-brand-900">needs Stripe keys</span>}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{m.note}</p>
                  </button>
                );
              })}
            </div>

            {method !== 'card' && payCfg && (
              <div className="mt-4 rounded-2xl bg-brand-50 p-4 text-sm">
                {method === 'jazzcash' && <p><b>JazzCash wallet:</b> {payCfg.methods.jazzcash.wallet || '— not provided yet. The admin will share the number after you book.'}</p>}
                {method === 'easypaisa' && <p><b>Easypaisa wallet:</b> {payCfg.methods.easypaisa.wallet || '— not provided yet. The admin will share the number after you book.'}</p>}
                {method === 'bank' && <p><b>Bank account:</b> {payCfg.methods.bank.details || '— not provided yet. The admin will share the details after you book.'}</p>}
                <p className="mt-2 text-slate-600">Pay the selected shares <b>{pkr(payNowTotal)}</b>, then enter your transaction ID below. Your booking stays <b>{payNowTotal > 0 ? 'Partially Paid' : 'Payment Pending'}</b> until the admin verifies it.</p>
                <label className="label mt-3">Transaction ID / reference</label>
                <input value={txnId} onChange={(e) => setTxnId(e.target.value)} placeholder="e.g. 9XK2… (leave blank if you will pay after booking)" className="input" />
                <button onClick={() => confirmManual()} disabled={busy} className="btn-primary mt-4 w-full !py-3.5">{busy ? 'Creating booking…' : payNowTotal > 0 ? `Confirm booking — pay ${pkr(payNowTotal)} now` : 'Book now, pay later'}</button>
                {payNowTotal > 0 && <button type="button" onClick={() => confirmManual(undefined, [])} disabled={busy} className="btn-ghost mt-2 w-full">Book now, pay later instead</button>}
              </div>
            )}

            {method === 'card' && (
              <div className="mt-4">
                {payCfg?.methods?.card?.configured ? (
                  payNowTotal > 0 ? (
                    <Elements stripe={stripePromise || (stripePromise = loadStripe(payCfg.methods.card.publishableKey))}>
                      <CardPay amount={payNowTotal} disabled={busy} onPaid={(pi) => { confirmManual(pi); }} onError={(m) => setErr(m)} />
                    </Elements>
                  ) : (
                    <div>
                      <p className="rounded-2xl bg-sun-100 px-4 py-3 text-sm text-brand-900">No shares selected to pay by card — tick a share above, or book now and pay later from your dashboard.</p>
                      <button onClick={() => confirmManual(undefined, [])} disabled={busy} className="btn-primary mt-3 w-full !py-3.5">{busy ? 'Creating booking…' : 'Book now, pay later'}</button>
                    </div>
                  )
                ) : (
                  <p className="rounded-2xl bg-sun-100 px-4 py-3 text-sm text-brand-900">Card payment is not set up yet — Stripe test keys are missing. Please use JazzCash, Easypaisa or bank transfer.</p>
                )}
              </div>
            )}
          </section>
        </Reveal>

        {/* SUMMARY */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card overflow-hidden">
            <img {...(trip.images && trip.images[0] ? { src: trip.images[0], alt: trip.name, loading: 'lazy', onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#0B192C"/></svg>'); } } : {})} className="h-44 w-full object-cover" />
            <div className="p-5">
              <h3 className="font-display text-lg font-bold">{trip.name}</h3>
              <p className="text-sm text-slate-500">{trip.province} • {trip.days} days</p>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between"><span>{pkr(trip.price)} × {travellers} travellers</span><span className="font-semibold">{pkr(calc.subtotal)}</span></div>
                {calc.discount > 0 && <div className="flex justify-between text-brand-700"><span>Discounts (group + promo)</span><span className="font-semibold">− {pkr(calc.discount)}</span></div>}
                {calc.guideCost > 0 && <div className="flex justify-between"><span>Guide ({guide.name})</span><span className="font-semibold">{pkr(calc.guideCost)}</span></div>}
                <div className="flex justify-between border-t border-slate-100 pt-2 font-display text-base font-bold"><span>Total</span><span className="text-brand-800">{pkr(calc.total)}</span></div>
                <p className="text-right text-xs text-slate-500">{pkr(Math.round(calc.total / travellers))} per person</p>
              </div>
              <p className={`mt-3 text-sm font-semibold ${trip.seats_left <= 5 ? 'text-red-600' : 'text-brand-700'}`}>{trip.seats_left} seats left — live</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
