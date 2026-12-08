import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { AuthShell, SuccessCheck } from './Login';

export default function Signup() {
  const { signup, toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  // Where to return after signup — forwarded from /login when a page that
  // requires an account (e.g. /book/:id) sent the user here.
  const from = location.state?.from;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // Password policy (matches the server): min 8 characters, at least one
  // letter and one number.
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const strength = password.length === 0 ? 0 : (password.length < 8 || !hasLetter || !hasNumber) ? 1 : password.length < 12 ? 2 : 3;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (name.trim().length < 2) { setErr('Please enter your full name.'); return; }
    if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('Please enter a valid email address.'); return; }
    if (password.length < 8 || !hasLetter || !hasNumber) { setErr('Password must be at least 8 characters with at least one letter and one number.'); return; }
    if (password !== confirm) { setErr('Passwords do not match.'); return; }
    setBusy(true);
    try {
      await signup({ name: name.trim(), email: email.trim().toLowerCase(), password, phone });
      setDone(true);
      toast(`Welcome to PakSafar, ${name.trim().split(' ')[0]}!`);
      setTimeout(() => { if (from?.pathname) navigate(from.pathname, { state: from.state, replace: true }); else navigate('/dashboard'); }, 900);
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Signup failed. Please try again.');
      setBusy(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Account created!" subtitle={from?.pathname ? 'Welcome to PakSafar — taking you back to your booking…' : 'Welcome to PakSafar — taking you to your dashboard…'}>
        <SuccessCheck />
        <p className="mt-4 text-center font-display font-bold text-brand-800">Your account is ready ✓</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your account" subtitle={from?.pathname?.startsWith('/book/') ? 'Create your account to book this trip — it takes a minute.' : 'Join PakSafar — save trips, get price-drop alerts and book in PKR.'}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {err && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{err}</p>}
        <div>
          <label className="label" htmlFor="name">Full name</label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ali Ahmed" autoComplete="name" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="email">Email address</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Phone (optional)</label>
          <input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03XX-XXXXXXX" autoComplete="tel" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <div className="relative">
            <input id="password" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters, one letter + one number" autoComplete="new-password" className="input pr-16" />
            <button type="button" onClick={() => setShowPw(!showPw)} className="-mr-1 px-2 py-2 absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-brand-700">{showPw ? 'Hide' : 'Show'}</button>
          </div>
          {password.length > 0 && (
            <div className="mt-2 flex gap-1">
              {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= strength ? (strength === 1 ? 'bg-red-400' : strength === 2 ? 'bg-sun-400' : 'bg-brand-500') : 'bg-slate-200'}`} />)}
            </div>
          )}
          {password.length > 0 && <p className="mt-1 text-xs text-slate-500">{strength === 1 ? 'Weak — use 8+ characters with at least one letter and one number.' : strength === 2 ? 'Good password.' : 'Strong password. Nice!'}</p>}
        </div>
        <div>
          <label className="label" htmlFor="confirm">Confirm password</label>
          <input id="confirm" type={showPw ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat your password" autoComplete="new-password" className="input" />
        </div>
        <button type="submit" disabled={busy} className="btn-primary w-full !py-3.5 text-base">
          {busy ? <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : 'Create account →'}
        </button>
        <p className="text-center text-sm text-slate-600">
          Already have an account? <Link to="/login" state={location.state} className="font-bold text-brand-700 hover:underline">Log in</Link>
        </p>
      </form>
    </AuthShell>
  );
}
