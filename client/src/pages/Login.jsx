import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
// Shared animated auth shell — Jaka's navy + yellow identity: a deep-navy
// night sky, a big bright-yellow sun, drifting stars, mountain silhouettes,
// and the white form card layered on top like the previews in the reference.
export function AuthShell({ children, title, subtitle }) {
  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden overflow-x-clip bg-brand-950 px-4 py-10 text-white">
      <div className="anim-sky absolute inset-0 bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700" />
      <div className="anim-sun pointer-events-none absolute right-[10%] top-[10%] hidden h-20 w-20 rounded-full bg-sun-400 shadow-[0_0_80px_30px_rgba(253,228,40,0.35)] sm:block" />
      <div className="pointer-events-none absolute inset-x-0 top-8 select-none opacity-60">
        <div className="anim-drift whitespace-nowrap text-2xl text-sun-300">✦&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;✦&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;✦&nbsp;&nbsp;&nbsp;&nbsp;✦</div>
        <div className="anim-drift-slow mt-10 whitespace-nowrap text-xl text-sun-300/70">✦&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;✦&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;✦&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;✦</div>
      </div>
      <div className="anim-mountains pointer-events-none absolute inset-x-0 bottom-0 select-none text-center text-[24vw] leading-none opacity-20 sm:text-[16vw]">⛰️🏔️⛰️</div>
      <div className="relative w-full max-w-md">
        <div className="card card-layered anim-fade-up overflow-hidden p-6 text-slate-800 shadow-lift sm:p-8">
          <div className="sun-strip-thin -mx-6 -mt-6 sm:-mx-8 sm:-mt-8" />
          <div className="pt-6 text-center">
            <span className="inline-grid h-14 w-14 place-items-center rounded-3xl bg-gradient-to-br from-sun-300 to-sun-400 text-3xl shadow-soft">⛰️</span>
            <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-brand-900">{title}</h1>
            <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-sun-400" />
            <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
          </div>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-4 text-center text-xs text-white/60">Protected by JWT encryption • Your data stays yours.</p>
      </div>
    </div>
  );
}

export function SuccessCheck() {
  return (
    <svg className="mx-auto h-16 w-16" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="32" r="30" stroke="#0A223C" strokeWidth="4" className="opacity-30" />
      <path d="M20 33 L28 41 L44 24" stroke="#0A223C" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" strokeDashoffset="60" style={{ animation: 'drawCheck 0.6s ease forwards 0.1s' }} />
    </svg>
  );
}

export default function Login() {
  const { login, toast } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Please enter a valid email address.'); return; }
    if (password.length < 6) { setErr('Password must be at least 6 characters.'); return; }
    setBusy(true);
    try {
      const u = await login(email.trim().toLowerCase(), password);
      setDone(true);
      toast(`Welcome back, ${u.name.split(' ')[0]}!`);
      setTimeout(() => navigate(u.role === 'admin' ? '/admin' : '/dashboard'), 900);
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Login failed. Please try again.');
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Welcome back!" subtitle="You are logged in — taking you to your dashboard…">
        <SuccessCheck />
        <p className="mt-4 text-center font-display font-bold text-brand-800">Logged in successfully ✓</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to manage your trips, bookings and price alerts.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {err && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
        <div>
          <label className="label" htmlFor="email">Email address</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className={`input ${err && !email.includes('@') ? 'input-error' : ''}`} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input id="password" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" className="input pr-12" />
            <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand-700">{showPw ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full !py-3.5 text-base">
          {busy ? <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : 'Log in →'}
        </button>
        <button type="button" className="btn-outline w-full !py-3" onClick={() => toast('Google login is coming soon — please use email for now.')}>Continue with Google</button>
        <p className="text-center text-sm text-slate-600">
          New to PakSafar? <Link to="/signup" className="font-bold text-brand-700 hover:underline">Create an account</Link>
        </p>
        <p className="text-center text-xs text-slate-400">Demo admin: admin@paksafar.pk / Admin123! (change after first login)</p>
      </form>
    </AuthShell>
  );
}
