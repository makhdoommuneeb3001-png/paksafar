import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function Navbar() {
  const { user, logout, lang, setLang, t } = useApp();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const linkCls = ({ isActive }) => `rounded-full px-3.5 py-2 text-sm font-semibold transition ${isActive ? 'bg-terracotta-600 text-white shadow-soft' : 'text-slate-700 hover:bg-marigold-100 hover:text-brand-800'}`;
  return (
    <header className="sticky top-0 z-40 border-b border-sand-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-terracotta-500 to-marigold-500 text-xl shadow-soft transition hover:scale-105">⛰️</span>
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold tracking-tight text-brand-900">PakSafar</span>
            <span className="hidden text-[11px] font-medium text-slate-500 xs:block">{t('tagline')}</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          <NavLink to="/trips" className={linkCls}>{t('trips')}</NavLink>
          <NavLink to="/planner" className={linkCls}>{t('planner')}</NavLink>
          <NavLink to="/guides" className={linkCls}>{t('guides')}</NavLink>
          <NavLink to="/about" className={linkCls}>{t('about')}</NavLink>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button onClick={() => setLang(lang === 'en' ? 'ur' : 'en')} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-brand-600 hover:text-brand-700" title="Switch language / زبان بدلیں">
            {lang === 'en' ? 'اردو' : 'English'}
          </button>
          {user ? (
            <>
              <Link to="/dashboard" className="hidden rounded-full bg-brand-50 px-3.5 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100 sm:block">{user.name.split(' ')[0]}</Link>
              {user.role === 'admin' && <Link to="/admin" className="hidden rounded-full bg-amber-100 px-3.5 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-200 md:block">{t('admin')}</Link>}
              <button onClick={() => { logout(); navigate('/'); }} className="btn-ghost hidden text-sm sm:inline-flex">{t('logout')}</button>
            </>
          ) : (
            <>
              <Link to="/login" className="hidden rounded-full px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:block">{t('login')}</Link>
              <Link to="/signup" className="btn-primary shrink-0 whitespace-nowrap !px-4 !py-2 text-sm">{t('signup')}</Link>
            </>
          )}
          <button onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center rounded-full text-xl text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Menu">☰</button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-sand-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            <NavLink to="/trips" onClick={() => setOpen(false)} className={linkCls}>{t('trips')}</NavLink>
            <NavLink to="/planner" onClick={() => setOpen(false)} className={linkCls}>{t('planner')}</NavLink>
            <NavLink to="/guides" onClick={() => setOpen(false)} className={linkCls}>{t('guides')}</NavLink>
            <NavLink to="/about" onClick={() => setOpen(false)} className={linkCls}>{t('about')}</NavLink>
            {user && <NavLink to="/dashboard" onClick={() => setOpen(false)} className={linkCls}>{t('dashboard')}</NavLink>}
            {user && user.role === 'admin' && <NavLink to="/admin" onClick={() => setOpen(false)} className={linkCls}>{t('admin')}</NavLink>}
            {user && <button onClick={() => { logout(); setOpen(false); navigate('/'); }} className="rounded-full px-3.5 py-2 text-left text-sm font-semibold text-slate-700">{t('logout')}</button>}
            {!user && <NavLink to="/login" onClick={() => setOpen(false)} className={linkCls}>{t('login')}</NavLink>}
          </div>
        </nav>
      )}
      <div className="truck-strip-thin" />
    </header>
  );
}
