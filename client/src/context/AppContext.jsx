import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { apiClient, ensureCsrfToken } from '../lib/api';
import { STRINGS } from '../i18n';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

// Realtime backend: Supabase Realtime Broadcast (same topics the API
// publishes — see server/src/lib/realtime.js). When the public keys are not
// configured (local dev without .env) realtime is silently off and the site
// still works — pages refetch on navigation instead.
// NOTE: read via a dynamic key. Vite inlines import.meta.env.* statically at
// build time, so a direct `import.meta.env.VITE_SUPABASE_URL` access would
// let the minifier delete this whole realtime block whenever the var is unset
// at build time. Dynamic access keeps the code in the bundle either way.
const getEnv = (k) => import.meta.env[k];
const SUPABASE_URL = getEnv('VITE_SUPABASE_URL') || '';
const SUPABASE_ANON_KEY = getEnv('VITE_SUPABASE_ANON_KEY') || '';
const supabase = (SUPABASE_URL && SUPABASE_ANON_KEY) ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false); // true once the stored token has been checked (prevents redirecting to /login on refresh while the session is still loading)
  const [lang, setLang] = useState(() => localStorage.getItem('paksafar_lang') || 'en');
  const [toasts, setToasts] = useState([]);
  const [liveTick, setLiveTick] = useState(0); // bump on any realtime event -> pages refetch

  const t = useCallback((key, vars) => {
    let s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.en[key] || key;
    if (vars) Object.entries(vars).forEach(([k, v]) => { s = s.replace(`{${k}}`, v); });
    return s;
  }, [lang]);

  const toast = useCallback((msg, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((arr) => [...arr, { id, msg, kind }]);
    setTimeout(() => setToasts((arr) => arr.filter((x) => x.id !== id)), 5000);
  }, []);

  const refreshUser = useCallback(async () => {
    // Session rides in the httpOnly cookie now — no localStorage token to
    // check. /api/auth/me answers 200 when the cookie is valid, 401 when not.
    try { const { user: u } = await apiClient.me(); setUser(u); return u; }
    catch { setUser(null); return null; }
  }, []);

  useEffect(() => { refreshUser().finally(() => setAuthReady(true)); }, [refreshUser]);

  // Warm the CSRF token on load so the first POST (login/signup/booking)
  // already carries its `x-csrf-token` header. Failure is silent — the
  // axios interceptor retries lazily before the first mutating request.
  useEffect(() => { ensureCsrfToken().catch(() => {}); }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    localStorage.setItem('paksafar_lang', lang);
  }, [lang]);

  // ---- realtime: Supabase Realtime Broadcast ----
  useEffect(() => {
    if (!supabase) return undefined;
    const bump = () => setLiveTick((x) => x + 1);
    const channel = supabase.channel('paksafar');
    channel
      .on('broadcast', { event: 'seats:update' }, () => { bump(); })
      .on('broadcast', { event: 'trip:changed' }, () => bump())
      .on('broadcast', { event: 'booking:changed' }, () => { bump(); if (user) toast('Your booking status was updated.', 'ok'); })
      .on('broadcast', { event: 'price:dropped' }, (msg) => { const p = msg.payload || {}; bump(); toast(`Price dropped on ${p.trip_name}: now ${(p.newPrice || 0).toLocaleString('en-PK')} PKR (was ${(p.oldPrice || 0).toLocaleString('en-PK')})`, 'drop'); })
      .on('broadcast', { event: 'review:added' }, () => bump())
      .on('broadcast', { event: 'admin:changed' }, () => bump())
      .subscribe();
    // Per-user events (booking confirmations, price-alert triggers) arrive
    // on a private channel; the global handler above already toasts for
    // booking:changed, so this one only bumps to avoid a double toast.
    let userChannel = null;
    if (user) {
      userChannel = supabase.channel('user-' + user.id);
      userChannel
        .on('broadcast', { event: 'booking:changed' }, () => bump())
        .on('broadcast', { event: 'alert:triggered' }, (msg) => { const p = msg.payload || {}; bump(); toast(`Good news! ${p.trip_name} dropped to PKR ${(p.newPrice || 0).toLocaleString('en-PK')} — below your alert of PKR ${(p.target || 0).toLocaleString('en-PK')}.`, 'drop'); })
        .subscribe();
    }
    return () => {
      supabase.removeChannel(channel);
      if (userChannel) supabase.removeChannel(userChannel);
    };
  }, [user, toast]);

  // Login returns one of:
  //   { user, mustChangePassword }            — normal login
  //   { requires2fa: true, tempToken }        — admin with 2FA: finish with login2fa()
  // The session cookie is set by the server; nothing is stored in localStorage.
  const login = useCallback(async (email, password) => {
    const data = await apiClient.login({ email, password });
    if (data.requires2fa) return { requires2fa: true, tempToken: data.tempToken };
    setUser(data.user);
    return { user: data.user, mustChangePassword: !!data.mustChangePassword };
  }, []);
  const login2fa = useCallback(async (tempToken, code) => {
    const data = await apiClient.login2fa({ tempToken, code });
    setUser(data.user);
    return { user: data.user, mustChangePassword: !!data.mustChangePassword };
  }, []);
  const signup = useCallback(async (body) => {
    const { user: u } = await apiClient.signup(body);
    setUser(u);
    return u;
  }, []);
  const logout = useCallback(async () => {
    try { await apiClient.logout(); } catch { /* cookie may already be gone */ }
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, authReady, lang, setLang, t, toast, toasts, login, login2fa, signup, logout, refreshUser, liveTick }), [user, authReady, lang, t, toast, toasts, login, login2fa, signup, logout, refreshUser, liveTick]);
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
