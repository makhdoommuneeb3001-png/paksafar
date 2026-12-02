export const pkr = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');
export const pkrShort = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-PK');
export const formatDate = (d) => {
  if (!d) return '';
  try { return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  catch { return String(d); }
};
export const daysLabel = (d) => `${d} day${d === 1 ? '' : 's'}`;
export const FALLBACK_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#065f46"/><stop offset="1" stop-color="#1d5c9e"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><text x="600" y="420" font-size="120" text-anchor="middle" fill="white" opacity="0.85">⛰️</text></svg>`);
export function imgProps(src, alt) {
  return { src: src || FALLBACK_IMG, alt: alt || 'PakSafar', loading: 'lazy', onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMG; } };
}
