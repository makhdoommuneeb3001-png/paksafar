import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '' });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('paksafar_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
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
