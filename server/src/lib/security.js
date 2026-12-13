// PakSafar — security headers + CORS allow-list (Group 1 hardening).
// Wired in server/index.js (top middleware section). Keep this file free of
// route logic: it only sets response headers and the CORS origin list.

const ALLOWED_ORIGINS = [
  'https://paksafar.vercel.app', // live site (same origin as the API on Vercel)
  'http://localhost:5173',        // Vite dev server
  'http://localhost:4173',        // Vite preview server
];
// No custom domain exists for the site (vercel.json / README checked
// 2026-12-09): paksafar.vercel.app is the only production origin. If a
// custom domain is added later, add it here — never use origin: '*'.

const corsOptions = {
  // Requests without an Origin header (curl, same-origin, server-to-server)
  // are not cross-origin, so they pass. A listed Origin passes; anything
  // else is rejected by the cors middleware (no Access-Control-Allow-Origin).
  origin(origin, cb) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    return cb(new Error('Not allowed by CORS'));
  },
  credentials: true, // the auth cookie / Authorization header needs this
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token'],
};

// Security headers for every API response. The static frontend is served by
// Vercel directly (not through Express), so for these headers to also cover
// the HTML pages they must be mirrored in vercel.json headers — see report.
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // HSTS: safe on Vercel (always https). Local http dev is unaffected —
  // browsers only honour HSTS over https.
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  // CSP: the API returns JSON, so this only hardens API responses; it must
  // NOT block anything the page itself loads. Sources the client actually
  // uses (checked 2026-12-09): self, Google Fonts (CSS + font files),
  // Wikimedia images, OpenStreetMap tiles, Leaflet icons (unpkg), Stripe.js
  // (script + frames + api), Supabase Realtime (https + wss).
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://js.stripe.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: https://upload.wikimedia.org https://thumb.wikimedia.org https://*.tile.openstreetmap.org https://unpkg.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com",
      "frame-src 'self' https://js.stripe.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  next();
}

module.exports = { ALLOWED_ORIGINS, corsOptions, securityHeaders };
