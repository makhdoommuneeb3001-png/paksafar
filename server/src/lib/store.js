// PakSafar data layer.
// Backend 1 (preferred): Supabase Postgres via @supabase/supabase-js service key.
// Backend 2 (fallback): in-memory store seeded with real seed data — used ONLY
// when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not configured, or when
// Supabase is unreachable. The API surface is identical either way, so the
// whole site (public pages, admin CRUD, trash, price history) works the same.
// The server reports which backend is active at /api/health — never silently
// pretend Supabase is connected when it is not.

const { createClient } = require('@supabase/supabase-js');
const { LOCATIONS, TRIPS, GUIDES, REVIEWS } = require('./seed');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let supabase = null;
let mode = 'memory'; // 'supabase' | 'memory'
let modeNote = 'Supabase keys not configured — running on built-in seeded store.';

// Payments (per-person split payments, added 2026-12-03 for Sir's split-payment
// rule) live in the Supabase `payments` table when it exists (see
// supabase/migration-payments.sql — run once in the SQL Editor). Until the
// table exists, payments are kept in the server store, so the feature works
// end-to-end either way; /api/health reports paymentsMode honestly.
// Validation lives in the API layer, never in the store, so it is identical
// in both modes.
let paymentsMode = 'supabase'; // 'supabase' | 'memory'
let paymentsModeNote = 'payments table present in Supabase.';

if (SUPABASE_URL && SUPABASE_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    mode = 'supabase';
    modeNote = 'Supabase configured.';
  } catch (e) {
    mode = 'memory';
    modeNote = 'Supabase client failed to init: ' + e.message;
  }
}

// ---------- in-memory store ----------
function clone(o) { return JSON.parse(JSON.stringify(o)); }

const mem = {
  locations: new Map(LOCATIONS.map((l) => [l.id, { ...clone(l), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }])),
  trips: new Map(TRIPS.map((t) => [t.id, { ...clone(t), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }])),
  users: new Map(),
  bookings: new Map(),
  reviews: new Map(REVIEWS.map((r) => [r.id, { ...clone(r), created_at: new Date().toISOString(), deleted_at: null }])),
  guides: new Map(GUIDES.map((g) => [g.id, { ...clone(g), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }])),
  promo_codes: new Map([
    ['promo-welcome', { id: 'promo-welcome', code: 'PAKSAFAR10', discount_pct: 10, expiry: '2026-12-31', usage_count: 0, active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }],
  ]),
  price_alerts: new Map(),
  price_history: [],
  group_departures: new Map([
    // Max group size is 30 everywhere — departures are no exception.
    ['dep-hunza-1', { id: 'dep-hunza-1', trip_id: 'trip-hunza', travel_date: '2026-12-20', people_joined: 6, max_size: 30, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }],
    ['dep-naran-1', { id: 'dep-naran-1', trip_id: 'trip-naran', travel_date: '2026-12-18', people_joined: 9, max_size: 30, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }],
    ['dep-neelum-1', { id: 'dep-neelum-1', trip_id: 'trip-neelum', travel_date: '2026-12-25', people_joined: 4, max_size: 30, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null }],
  ]),
  payments: new Map(),
};

function memList(map, includeDeleted) {
  return [...map.values()].filter((r) => includeDeleted || !r.deleted_at).map(clone);
}
function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Supabase helpers ----------
// Some tables (reviews) have no updated_at column in the live schema; the
// generic create/update below always sets it. If PostgREST reports the column
// missing, retry once without it instead of failing the write.
function isMissingUpdatedAt(err) {
  const m = (err && err.message) || '';
  return m.includes('updated_at') && m.includes('schema cache');
}
function withoutUpdatedAt(row) {
  const { updated_at, ...rest } = row;
  return rest;
}
// Schema drift (found 2026-12-03): the code sends fields the live tables
// never got — e.g. bookings.traveller_email and trips.description are missing
// in Supabase, so a plain insert fails with "Could not find the 'X' column
// of 'table' in the schema cache". Retry without the missing column(s) so a
// write still succeeds (the field is simply not stored until the migration
// in supabase/migration-booking-columns.sql is run). Bounded to 5 attempts;
// anything else throws as before. A warning is logged so the drift is visible
// in the runtime logs instead of silently swallowed.
function missingColumnName(err) {
  const m = ((err && err.message) || '').match(/Could not find the '([^']+)' column of '([^']+)' in the schema cache/);
  return m ? m[1] : null;
}
function dropColumn(row, col) {
  const { [col]: _dropped, ...rest } = row;
  return rest;
}
async function sbList(table, includeDeleted) {
  let q = supabase.from(table).select('*').order('created_at', { ascending: false });
  if (!includeDeleted) q = q.is('deleted_at', null);
  const { data, error } = await q;
  if (error) throw new Error(`Supabase ${table} list failed: ${error.message}`);
  return data || [];
}
async function sbGet(table, id) {
  const { data, error } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`Supabase ${table} get failed: ${error.message}`);
  return data;
}
async function sbCreate(table, row) {
  let current = row;
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await supabase.from(table).insert(current).select().single();
    if (!res.error) return res.data;
    if (isMissingUpdatedAt(res.error)) { current = withoutUpdatedAt(current); continue; }
    const col = missingColumnName(res.error);
    if (col && current[col] !== undefined) {
      console.warn(`[store] ${table} has no '${col}' column in Supabase — retrying without it. Run supabase/migration-booking-columns.sql to restore the field.`);
      current = dropColumn(current, col);
      continue;
    }
    throw new Error(`Supabase ${table} create failed: ${res.error.message}`);
  }
  throw new Error(`Supabase ${table} create failed: too many retries`);
}
async function sbUpdate(table, id, patch) {
  let current = { ...patch, updated_at: new Date().toISOString() };
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await supabase.from(table).update(current).eq('id', id).select().single();
    if (!res.error) return res.data;
    if (isMissingUpdatedAt(res.error)) { current = withoutUpdatedAt(current); continue; }
    const col = missingColumnName(res.error);
    if (col && current[col] !== undefined) {
      console.warn(`[store] ${table} has no '${col}' column in Supabase — retrying without it. Run supabase/migration-booking-columns.sql to restore the field.`);
      current = dropColumn(current, col);
      continue;
    }
    throw new Error(`Supabase ${table} update failed: ${res.error.message}`);
  }
  throw new Error(`Supabase ${table} update failed: too many retries`);
}
async function sbHardDelete(table, id) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new Error(`Supabase ${table} delete failed: ${error.message}`);
  return true;
}

// ---------- unified collection API ----------
// getMode (optional): a function returning the active backend for this
// collection — used by `payments`, which has its own mode (the payments table
// may not exist yet in Supabase while every other table does).
function collection(table, getMode) {
  const map = mem[table];
  const m = () => (getMode ? getMode() : mode);
  return {
    async list(includeDeleted = false) {
      if (m() === 'supabase') return sbList(table, includeDeleted);
      return memList(map, includeDeleted);
    },
    async get(id) {
      if (m() === 'supabase') return sbGet(table, id);
      const row = map.get(id);
      return row ? clone(row) : null;
    },
    async create(row) {
      const now = new Date().toISOString();
      const full = { ...row, created_at: now, updated_at: now, deleted_at: null };
      if (m() === 'supabase') return sbCreate(table, full);
      map.set(full.id, clone(full));
      return clone(full);
    },
    async update(id, patch) {
      if (m() === 'supabase') return sbUpdate(table, id, patch);
      const row = map.get(id);
      if (!row) return null;
      const next = { ...row, ...patch, updated_at: new Date().toISOString() };
      map.set(id, clone(next));
      return clone(next);
    },
    async softDelete(id) {
      return this.update(id, { deleted_at: new Date().toISOString() });
    },
    async restore(id) {
      if (m() === 'supabase') {
        let res = await supabase.from(table).update({ deleted_at: null, updated_at: new Date().toISOString() }).eq('id', id).select().single();
        if (res.error && isMissingUpdatedAt(res.error)) {
          res = await supabase.from(table).update({ deleted_at: null }).eq('id', id).select().single();
        }
        if (res.error) throw new Error(`Supabase ${table} restore failed: ${res.error.message}`);
        return res.data;
      }
      return this.update(id, { deleted_at: null });
    },
    async hardDelete(id) {
      if (m() === 'supabase') return sbHardDelete(table, id);
      return map.delete(id);
    },
  };
}

const db = {
  get mode() { return mode; },
  get modeNote() { return modeNote; },
  get paymentsMode() { return paymentsMode; },
  get paymentsModeNote() { return paymentsModeNote; },
  uid,
  locations: collection('locations'),
  trips: collection('trips'),
  users: collection('users'),
  bookings: collection('bookings'),
  reviews: collection('reviews'),
  guides: collection('guides'),
  promo_codes: collection('promo_codes'),
  price_alerts: collection('price_alerts'),
  group_departures: collection('group_departures'),
  // Payments use their own mode: Supabase when the payments table exists,
  // otherwise the server store (see note at the top of this file).
  payments: collection('payments', () => paymentsMode),

  // price history
  async addPriceHistory(trip_id, old_price, new_price) {
    const row = { id: uid('ph'), trip_id, old_price, new_price, changed_at: new Date().toISOString() };
    if (mode === 'supabase') {
      const { data, error } = await supabase.from('price_history').insert(row).select().single();
      if (error) throw new Error('price_history insert failed: ' + error.message);
      return data;
    }
    mem.price_history.push(clone(row));
    return clone(row);
  },
  async getPriceHistory(trip_id) {
    if (mode === 'supabase') {
      const { data, error } = await supabase.from('price_history').select('*').eq('trip_id', trip_id).order('changed_at', { ascending: false });
      if (error) throw new Error('price_history list failed: ' + error.message);
      return data || [];
    }
    return mem.price_history.filter((r) => r.trip_id === trip_id).map(clone).reverse();
  },

  // verify Supabase is actually reachable (called once at startup)
  async probe() {
    if (mode !== 'supabase') {
      paymentsMode = 'memory';
      paymentsModeNote = 'Payments kept in the server store (Supabase not active).';
      return;
    }
    const { error } = await supabase.from('trips').select('id').limit(1);
    if (error) {
      mode = 'memory';
      paymentsMode = 'memory';
      paymentsModeNote = 'Payments kept in the server store (Supabase not active).';
      modeNote = 'Supabase unreachable (' + error.message + ') — running on built-in seeded store. Check keys and run supabase/schema.sql.';
    } else {
      modeNote = 'Supabase connected.';
      // Does the payments table exist yet? (created by migration-payments.sql)
      const p = await supabase.from('payments').select('id').limit(1);
      if (p.error) {
        paymentsMode = 'memory';
        paymentsModeNote = 'payments table not in Supabase yet — run supabase/migration-payments.sql in the SQL Editor; payments are kept in the server store until then.';
      } else {
        paymentsMode = 'supabase';
        paymentsModeNote = 'payments table present in Supabase.';
      }
    }
  },
};

module.exports = { db };
