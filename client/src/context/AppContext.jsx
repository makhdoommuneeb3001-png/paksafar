import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { apiClient } from '../lib/api';
import { STRINGS } from '../i18n';

const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const API_BASE = import.meta.env.VITE_API_URL || '';

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [lang, setLang] = useState(() => localStorage.getItem('paksafar_lang') || 'en');
  const [toasts, setToasts] = useState([]);
  const [liveTick, setLiveTick] = useState(0); // bump on any realtime event -> pages refetch
  const socketRef = useRef(null);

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
    const token = localStorage.getItem('paksafar_token');
    if (!token) { setUser(null); return null; }
    try { const { user: u } = await apiClient.me(); setUser(u); return u; }
    catch { localStorage.removeItem('paksafar_token'); setUser(null); return null; }
  }, []);

  useEffect(() => { refreshUser(); }, [refreshUser]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    localStorage.setItem('paksafar_lang', lang);
  }, [lang]);

  // ---- realtime: Socket.io ----
  useEffect(() => {
    const socket = io(API_BASE || undefined, { query: { userId: user ? user.id : '' }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    const bump = (label) => setLiveTick((x) => x + 1);
    socket.on('connect', () => { /* live */ });
    socket.on('seats:update', (p) => { bump(); });
    socket.on('trip:changed', () => bump());
    socket.on('booking:changed', (p) => { bump(); if (user) toast('Your booking status was updated.', 'ok'); });
    socket.on('price:dropped', (p) => { bump(); toast(`Price dropped on ${p.trip_name}: now ${p.newPrice.toLocaleString('en-PK')} PKR (was ${p.oldPrice.toLocaleString('en-PK')})`, 'drop'); });
    socket.on('alert:triggered', (p) => { bump(); toast(`Good news! ${p.trip_name} dropped to PKR ${p.newPrice.toLocaleString('en-PK')} — below your alert of PKR ${p.target.toLocaleString('en-PK')}.`, 'drop'); });
    socket.on('review:added', () => bump());
    socket.on('admin:changed', () => bump());
    return () => socket.disconnect();
  }, [user, toast]);

  const login = useCallback(async (email, password) => {
    const { token, user: u } = await apiClient.login({ email, password });
    localStorage.setItem('paksafar_token', token);
    setUser(u);
    return u;
  }, []);
  const signup = useCallback(async (body) => {
    const { token, user: u } = await apiClient.signup(body);
    localStorage.setItem('paksafar_token', token);
    setUser(u);
    return u;
  }, []);
  const logout = useCallback(() => {
    localStorage.removeItem('paksafar_token');
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, setUser, lang, setLang, t, toast, toasts, login, signup, logout, refreshUser, liveTick }), [user, lang, t, toast, toasts, login, signup, logout, refreshUser, liveTick]);
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
