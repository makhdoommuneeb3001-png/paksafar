import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function Footer() {
  const { t } = useApp();
  const { pathname } = useLocation();
  // Auth pages sit on a full navy shell — the footer's top margin would
  // open a light band between two navy regions. Keep the margin everywhere
  // else (breathing room on light pages) and drop it on /login + /signup.
  const isAuthPage = pathname === '/login' || pathname === '/signup';
  return (
    <footer className={`${isAuthPage ? '' : 'mt-16 '}bg-brand-950 text-brand-100`}>
      <div className="sun-strip" />
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 py-12 sm:gap-10 sm:px-6 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-sun-300 to-sun-400 text-xl">⛰️</span>
            <span className="font-display text-lg font-bold text-white">PakSafar</span>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-brand-100/80">{t('footerAbout')}</p>
        </div>
        <div>
          <h4 className="font-display font-semibold text-sun-400">Explore</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:text-white" to="/trips">{t('allTrips')}</Link></li>
            <li><Link className="hover:text-white" to="/planner">{t('planner')}</Link></li>
            <li><Link className="hover:text-white" to="/guides">{t('guides')}</Link></li>
            <li><Link className="hover:text-white" to="/about">{t('about')}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-display font-semibold text-sun-400">Top trips</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:text-white" to="/trips/hunza-valley">Hunza Valley</Link></li>
            <li><Link className="hover:text-white" to="/trips/skardu-deosai">Skardu &amp; Deosai</Link></li>
            <li><Link className="hover:text-white" to="/trips/naran-kaghan-valley">Naran &amp; Kaghan</Link></li>
            <li><Link className="hover:text-white" to="/trips/neelum-valley">Neelum Valley</Link></li>
          </ul>
        </div>
        <div className="col-span-2 lg:col-span-1">
          <h4 className="font-display font-semibold text-sun-400">Payments</h4>
          <p className="mt-3 text-sm leading-relaxed text-brand-100/80">JazzCash • Easypaisa • Bank Transfer • Card (Stripe test mode). All prices in PKR.</p>
          <p className="mt-3 text-sm text-brand-100/80">Support: hello@paksafar.pk</p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-brand-100/60">© 2026 PakSafar — Pakistan, One Trip at a Time.</div>
    </footer>
  );
}
