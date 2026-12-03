import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function Navbar() {
  const { user, logout, lang, setLang, t } = useApp();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  // Deep-navy bar: inactive links are soft white, the active page gets the
  // bright-yellow pill (navy text) — the reference image's yellow badge.
  const linkCls = ({ isActive }) => `rounded-full px-3.5 py-2 text-sm font-semibold transition ${isActive ? 'bg-sun-400 text-brand-950 shadow-soft' : 'text-white/80 hover:bg-white/10 hover:text-white'}`;
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-900/95 text-white backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-sun-300 to-sun-400 text-xl shadow-soft transition hover:scale-105">⛰️</span>
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight text-white">PakSafar</span>
            <span className="hidden text-[11px] font-medium text-white/60 min-[430px]:block">{t('tagline')}</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          <NavLink to="/trips" className={linkCls}>{t('trips')}</NavLink>
          <NavLink to="/planner" className={linkCls}>{t('planner')}</NavLink>
          <NavLink to="/guides" className={linkCls}>{t('guides')}</NavLink>
          <NavLink to="/about" className={linkCls}>{t('about')}</NavLink>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button onClick={() => setLang(lang === 'en' ? 'ur' : 'en')} className="hidden rounded-full border border-white/30 px-3 py-1.5 text-xs font-bold text-white transition hover:border-sun-400 hover:text-sun-400 min-[360px]:block" title="Switch language / زبان بدلیں">
            {lang === 'en' ? 'اردو' : 'English'}
          </button>
          {user ? (
            <>
              <Link to="/dashboard" className="hidden rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/20 sm:block">{user.name.split(' ')[0]}</Link>
              {user.role === 'admin' && <Link to="/admin" className="hidden rounded-full bg-sun-400 px-3.5 py-2 text-sm font-semibold text-brand-950 hover:bg-sun-500 md:block">{t('admin')}</Link>}
              <button onClick={() => { logout(); navigate('/'); }} className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white/80 transition hover:bg-white/10 hover:text-white sm:inline-flex">{t('logout')}</button>
            </>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-full px-3.5 py-2 text-sm font-semibold text-white/85 hover:bg-white/10 hover:text-white sm:block">{t('login')}</Link>
              <Link to="/signup" className="btn-primary shrink-0 whitespace-nowrap !px-4 !py-2 text-sm">{t('signup')}</Link>
            </>
          )}
          <button onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center rounded-full text-xl text-white hover:bg-white/10 lg:hidden" aria-label="Menu">☰</button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-white/10 bg-brand-900 px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            <NavLink to="/trips" onClick={() => setOpen(false)} className={linkCls}>{t('trips')}</NavLink>
            <NavLink to="/planner" onClick={() => setOpen(false)} className={linkCls}>{t('planner')}</NavLink>
            <NavLink to="/guides" onClick={() => setOpen(false)} className={linkCls}>{t('guides')}</NavLink>
            <NavLink to="/about" onClick={() => setOpen(false)} className={linkCls}>{t('about')}</NavLink>
            {user && <NavLink to="/dashboard" onClick={() => setOpen(false)} className={linkCls}>{t('dashboard')}</NavLink>}
            {user && user.role === 'admin' && <NavLink to="/admin" onClick={() => setOpen(false)} className={linkCls}>{t('admin')}</NavLink>}
            {user && <button onClick={() => { logout(); setOpen(false); navigate('/'); }} className="rounded-full px-3.5 py-2 text-left text-sm font-semibold text-white/80">{t('logout')}</button>}
            {!user && <NavLink to="/login" onClick={() => setOpen(false)} className={linkCls}>{t('login')}</NavLink>}
          </div>
        </nav>
      )}
      <div className="sun-strip-thin" />
    </header>
  );
}
