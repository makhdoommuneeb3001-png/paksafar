// Realtime events via Supabase Realtime Broadcast (plain HTTP API).
// Serverless-safe: a single HTTPS POST per event, no persistent websocket.
// The browser subscribes to the same topics via @supabase/supabase-js:
//   channel 'paksafar'  <- broadcast(): seats:update, booking:created/changed,
//                          review:added, departure:changed, price:dropped,
//                          admin:changed, trip:changed
//   channel 'user-<id>' <- notifyUser(): booking:changed, alert:triggered
// The price:dropped / alert:triggered payloads carry computed values, so we
// use Broadcast (not postgres_changes) — no schema change needed.
// When Supabase keys are not configured (local memory mode) these are silent
// no-ops and the API still works — it just has no realtime backend to publish
// to. A slow or failing Realtime endpoint must never break the API, so every
// send has a short timeout and failures are swallowed.

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const TIMEOUT_MS = 3000;

async function sendBroadcast(topic, event, payload) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: 'Bearer ' + SUPABASE_KEY,
        'Content-Type': 'application/json',
      },
      // NOTE: the HTTP Broadcast API expects the BARE channel name ('paksafar'),
      // NOT 'realtime:paksafar' — it adds the realtime: prefix server-side.
      // Sending 'realtime:paksafar' double-prefixes it and the message is
      // accepted (202) but delivered to a channel nobody subscribes to.
      body: JSON.stringify({ messages: [{ topic, event, payload: payload || {} }] }),
      signal: controller.signal,
    });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Await these at the call site: in serverless, a fire-and-forget fetch may be
// frozen before it leaves once the response is sent.
function broadcast(event, payload) {
  return sendBroadcast('paksafar', event, payload);
}

function notifyUser(userId, event, payload) {
  if (!userId) return Promise.resolve(false);
  return sendBroadcast('user-' + userId, event, payload);
}

module.exports = { broadcast, notifyUser, sendBroadcast };
