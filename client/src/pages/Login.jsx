import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
// Shared animated auth shell — v3 "Alpine Slate & Warm Ochre": a calm
// deep-navy night sky, one soft ochre sun, a single subtle mountain
// silhouette, and the white form card on top. No scattered stars or emoji
// mountains above the card — the mountain badge inside the card is the
// one clean brand mark.
export function AuthShell({ children, title, subtitle }) {
  return (
    <div className="relative flex min-h-[calc(100vh-68px)] items-center justify-center overflow-hidden overflow-x-clip bg-brand-950 px-4 py-10 text-white">
      <div className="anim-sky absolute inset-0 bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700" />
      <div className="anim-sun pointer-events-none absolute right-[10%] top-[10%] hidden h-20 w-20 rounded-full bg-sun-400 shadow-[0_0_80px_30px_rgba(224,168,46,0.28)] sm:block" />
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full opacity-[0.16]" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120 L180 40 L340 110 L520 25 L700 105 L880 45 L1060 115 L1240 55 L1440 110 L1440 120 Z" fill="#FFFFFF" />
        <path d="M0 120 L240 70 L420 115 L640 60 L860 118 L1080 75 L1280 115 L1440 85 L1440 120 Z" fill="#E0A82E" opacity="0.45" />
      </svg>
      <div className="relative w-full max-w-md">
        <div className="card card-layered anim-fade-up overflow-hidden p-6 text-slate-800 shadow-lift sm:p-8">
          <div className="pt-6 text-center">
            <span className="inline-grid h-14 w-14 place-items-center rounded-3xl bg-gradient-to-br from-sun-300 to-sun-400 text-3xl shadow-soft">⛰️</span>
            <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-brand-900">{title}</h1>
            <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-sun-400" />
            <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
          </div>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function SuccessCheck() {
  return (
    <svg className="mx-auto h-16 w-16" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="32" r="30" stroke="#0B192C" strokeWidth="4" className="opacity-30" />
      <path d="M20 33 L28 41 L44 24" stroke="#0B192C" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="60" strokeDashoffset="60" style={{ animation: 'drawCheck 0.6s ease forwards 0.1s' }} />
    </svg>
  );
}

export default function Login() {
  const { login, login2fa, toast, user, authReady } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  // Where to return after login — set by pages that require an account
  // (e.g. /book/:id sends { from: { pathname, state } } so the picked
  // date/travellers survive the login). Falls back to dashboard/admin.
  const from = location.state?.from;
  const goNext = (u) => {
    if (from?.pathname) navigate(from.pathname, { state: from.state, replace: true });
    else navigate(u.role === 'admin' ? '/admin' : '/dashboard');
  };
  // Already logged in (e.g. bounced here by a page refresh while the session
  // was still loading) — go straight on instead of showing the login form again.
  useEffect(() => { if (authReady && user) goNext(user); }, [user, authReady, navigate, from]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  // Admin 2FA second step: shown only when the server answers requires2fa.
  const [step, setStep] = useState('login');
  const [code, setCode] = useState('');
  const [tempToken, setTempToken] = useState('');
  const [mustChange, setMustChange] = useState(false);

  const finishLogin = (r) => {
    const u = r.user;
    if (r.mustChangePassword) {
      setMustChange(true);
      toast('Please change your password now — the admin panel stays locked until you do.');
    } else {
      toast(`Welcome back, ${u.name.split(' ')[0]}!`);
    }
    setDone(true);
    setTimeout(() => {
      if (r.mustChangePassword) navigate('/dashboard', { replace: true });
      else goNext(u);
    }, 900);
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Please enter a valid email address.'); return; }
    if (password.length < 6) { setErr('Password must be at least 6 characters.'); return; }
    setBusy(true);
    try {
      const r = await login(email.trim().toLowerCase(), password);
      if (r.requires2fa) {
        // Password was right, but this admin has 2FA on — ask for the code.
        setTempToken(r.tempToken);
        setStep('2fa');
        setBusy(false);
        return;
      }
      finishLogin(r);
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Login failed. Please try again.');
      setBusy(false);
    }
  };

  const submit2fa = async (e) => {
    e.preventDefault();
    setErr('');
    if (!/^\d{6}$/.test(code.trim())) { setErr('Enter the 6-digit code from your authenticator app.'); return; }
    setBusy(true);
    try {
      const r = await login2fa(tempToken, code.trim());
      finishLogin(r);
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Verification failed. Please try again.');
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Welcome back!" subtitle={mustChange ? 'You are logged in — please change your password first…' : from?.pathname ? 'You are logged in — taking you back to your booking…' : 'You are logged in — taking you to your dashboard…'}>
        <SuccessCheck />
        <p className="mt-4 text-center font-display font-bold text-brand-800">Logged in successfully ✓</p>
      </AuthShell>
    );
  }

  if (step === '2fa') {
    return (
      <AuthShell title="Two-factor authentication" subtitle="Your admin account has 2FA on — enter the 6-digit code from your authenticator app.">
        <form onSubmit={submit2fa} noValidate className="space-y-4">
          {err && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
          <div>
            <label className="label" htmlFor="code">6-digit code</label>
            <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="123456" className="input text-center text-2xl font-bold tracking-[0.5em]" />
          </div>
          <button type="submit" disabled={busy} className="btn-primary w-full !py-3.5 text-base">
            {busy ? <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : 'Verify code →'}
          </button>
          <p className="text-center text-sm text-slate-600">
            Wrong password? <button type="button" onClick={() => { setStep('login'); setCode(''); setTempToken(''); }} className="font-bold text-brand-700 hover:underline">Back to login</button>
          </p>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Welcome back" subtitle={from?.pathname?.startsWith('/book/') ? 'Log in or create an account to book this trip.' : 'Log in to manage your trips, bookings and price alerts.'}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {err && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
        <div>
          <label className="label" htmlFor="email">Email address</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className={`input ${err && !email.includes('@') ? 'input-error' : ''}`} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input id="password" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" className="input pr-16" />
            <button type="button" onClick={() => setShowPw(!showPw)} className="-mr-1 px-2 py-2 absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand-700">{showPw ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full !py-3.5 text-base">
          {busy ? <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : 'Log in →'}
        </button>
        <button type="button" className="btn-soft w-full !py-3" onClick={() => toast('Google login is coming soon — please use email for now.')}>Continue with Google</button>
        <p className="text-center text-sm text-slate-600">
          New to PakSafar? <Link to="/signup" state={location.state} className="font-bold text-brand-700 hover:underline">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  );
}
