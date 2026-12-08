import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '', withCredentials: true }); // cookies (session + CSRF) travel with every request — same origin on Vercel, /api proxy in dev

// ---- CSRF (double-submit cookie, agreed interface) ----
// Server issues the token at GET /api/auth/csrf (sets non-httpOnly cookie
// `paksafar_csrf` + returns { csrfToken }); the client sends it back as the
// `x-csrf-token` header on every POST / PUT / PATCH / DELETE. The token is
// fetched lazily once and cached. If the endpoint is unavailable (e.g. an
// older server), requests still go through without the header rather than
// breaking login/signup — enforcement is server-side once wired.
let csrfToken = null;
let csrfPromise = null;
export async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfPromise) {
    csrfPromise = api.get('/api/auth/csrf')
      .then((r) => { csrfToken = r.data && r.data.csrfToken ? r.data.csrfToken : null; return csrfToken; })
      .catch(() => null)
      .finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}

api.interceptors.request.use(async (cfg) => {
  // Auth rides in the httpOnly paksafar_token cookie now (set by the server
  // on login/signup) — the client never reads or sends the token itself.
  // The Bearer fallback stays server-side for older clients only.
  const method = (cfg.method || 'get').toLowerCase();
  if (method === 'post' || method === 'put' || method === 'patch' || method === 'delete') {
    const csrf = await ensureCsrfToken();
    if (csrf) cfg.headers['x-csrf-token'] = csrf;
  }
  return cfg;
});

export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
export const post = (url, body) => api.post(url, body).then((r) => r.data);
export const put = (url, body) => api.put(url, body).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);

export const apiClient = {
  health: () => get('/api/health'),
  paymentsConfig: () => get('/api/payments/config'),
  locations: () => get('/api/locations'),
  location: (id) => get(`/api/locations/${id}`),
  trips: (params) => get('/api/trips', params),
  trip: (id) => get(`/api/trips/${id}`),
  guides: () => get('/api/guides'),
  reviews: (tripId) => get('/api/reviews', tripId ? { trip_id: tripId } : undefined),
  departures: (tripId) => get('/api/departures', tripId ? { trip_id: tripId } : undefined),
  weather: (lat, lng, name) => get('/api/weather', { lat, lng, name }),
  signup: (body) => post('/api/auth/signup', body),
  login: (body) => post('/api/auth/login', body),
  login2fa: (body) => post('/api/auth/login/2fa', body),
  logout: () => post('/api/auth/logout', {}),
  me: () => get('/api/auth/me'),
  changePassword: (body) => post('/api/auth/change-password', body),
  myBookings: () => get('/api/me/bookings'),
  wishlist: () => get('/api/me/wishlist'),
  toggleWishlist: (trip_id) => post('/api/me/wishlist', { trip_id }),
  myAlerts: () => get('/api/me/alerts'),
  addAlert: (body) => post('/api/me/alerts', body),
  removeAlert: (id) => del(`/api/me/alerts/${id}`),
  addReview: (body) => post('/api/me/reviews', body),
  updateProfile: (body) => put('/api/me/profile', body),
  createBooking: (body) => post('/api/bookings', body),
  bookingByCode: (code) => get(`/api/bookings/${code}`),
  cancelBooking: (id) => post(`/api/bookings/${id}/cancel`, {}),
  bookingPayments: (id) => get(`/api/bookings/${id}/payments`),
  addBookingPayment: (id, body) => post(`/api/bookings/${id}/payments`, body),
  adminBookingPayments: (id) => get(`/api/admin/bookings/${id}/payments`),
  adminPayments: () => get('/api/admin/payments'),
  verifyPayment: (id) => post(`/api/admin/payments/${id}/verify`, {}),
  rejectPayment: (id) => post(`/api/admin/payments/${id}/reject`, {}),
  cardIntent: (amount) => post('/api/payments/card-intent', { amount }),
  joinDeparture: (id) => post(`/api/departures/${id}/join`, {}),
  adminOverview: () => get('/api/admin/overview'),
  adminList: (collection, trash) => get(`/api/admin/${collection}`, trash ? { trash: '1' } : undefined),
  adminCreate: (collection, body) => post(`/api/admin/${collection}`, body),
  adminUpdate: (collection, id, body) => put(`/api/admin/${collection}/${id}`, body),
  adminTrash: (collection, id) => post(`/api/admin/${collection}/${id}/trash`, {}),
  adminRestore: (collection, id) => post(`/api/admin/${collection}/${id}/restore`, {}),
  adminDelete: (collection, id) => del(`/api/admin/${collection}/${id}`),
  adminConfirmBooking: (id) => post(`/api/admin/bookings/${id}/confirm`, {}),
};

export default api;
