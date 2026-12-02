import { Routes, Route, useLocation } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Toasts from './components/Toasts';
import Home from './pages/Home';
import Trips from './pages/Trips';
import Login from './pages/Login';
import Signup from './pages/Signup';
import About from './pages/About';

// Heavy pages are code-split so the first load stays fast
const TripDetail = lazy(() => import('./pages/TripDetail'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Booking = lazy(() => import('./pages/Booking'));
const Guides = lazy(() => import('./pages/Guides'));
const Admin = lazy(() => import('./pages/Admin'));
const Planner = lazy(() => import('./pages/Planner'));

function PageLoader() {
  return <div className="mx-auto max-w-7xl px-4 py-16"><div className="skeleton h-8 w-64" /><div className="skeleton mt-4 h-96 w-full" /></div>;
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <div key={pathname} className="page-enter">
          <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/trips" element={<Trips />} />
            <Route path="/trips/:id" element={<TripDetail />} />
            <Route path="/planner" element={<Planner />} />
            <Route path="/guides" element={<Guides />} />
            <Route path="/about" element={<About />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/book/:id" element={<Booking />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<div className="mx-auto max-w-3xl px-4 py-20 text-center"><h1 className="font-display text-3xl font-bold">Page not found</h1><p className="mt-2 text-slate-600">This page does not exist.</p><a href="/" className="btn-primary mt-6 inline-flex">Go home</a></div>} />
          </Routes>
        </Suspense>
        </div>
      </main>
      <Footer />
      <Toasts />
    </div>
  );
}
