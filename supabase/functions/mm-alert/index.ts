// supabase/functions/mm-alert/index.ts
//
// Tells the phones about a Mata Malam alert (the clock button). The database
// decides WHO is told and WHEN (mm_alert_due in
// shared/RUN_ME_mata_malam_alert.sql); this only does the part a database
// cannot, which is the Web Push encryption, and sends.
//
// It is called by the database itself (pg_net): once at the press, and once a
// minute by pg_cron while an alert is open. The body carries the key kept in
// Vault as mm_alert_hook_key, and this function hands that key straight to
// mm_alert_due, which refuses a wrong one. So nobody without the key can make
// anything ring.
//
// Deploy, from the repository root:
//   supabase functions deploy mm-alert --no-verify-jwt
// --no-verify-jwt: the caller is the database, which sends no login.
// The push key pair: the PUBLIC half is written below and in the FC Portal
// (src/lib/mmPush.js), which uses it to ask the phone for a subscription. The
// PRIVATE half is in the database Vault as mm_vapid_private and is read with
// the hook key (mm_alert_vapid). A VAPID_PRIVATE secret, where one is set,
// wins. Change the two halves together.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

function secretKey(): string {
  try {
    const k = (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}") || {})["default"];
    if (k) return String(k);
  } catch (_) { /* fall through */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const db = createClient(Deno.env.get("SUPABASE_URL") || "", secretKey(), {
  auth: { persistSession: false },
});

const PUB = Deno.env.get("VAPID_PUBLIC") ||
  "BDx9ps5Zz9ZhMFTep6qmA0225pfeVpqxs6bZg9D3vf2f8bSNyLn4UDxAyqkfSxnWUixLiM4AzOOuFLVWqQEGqxo";
const SUBJ = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@mjmnursery.com";
let keysSet = false;
async function setKeys(key: string) {
  if (keysSet) return true;
  let priv = Deno.env.get("VAPID_PRIVATE") || "";
  if (!priv) {
    const { data } = await db.rpc("mm_alert_vapid", { p_key: key });
    priv = String(data || "");
  }
  if (!priv) return false;
  webpush.setVapidDetails(SUBJ, PUB, priv);
  keysSet = true;
  return true;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let key = "";
  try { key = String((await req.json())?.key || ""); } catch (_) { /* empty */ }
  if (!key) return json({ error: "no key" }, 401);

  const { data, error } = await db.rpc("mm_alert_due", { p_key: key });
  if (error) return json({ error: error.message }, error.code === "42501" ? 401 : 500);
  const rows: any[] = data || [];
  if (rows.length && !(await setKeys(key))) return json({ error: "the push key is not in Vault" }, 500);

  const gone: string[] = [];
  let sent = 0, failed = 0;
  await Promise.all(rows.map(async (r) => {
    const p = r.payload || {};
    try {
      await webpush.sendNotification(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        JSON.stringify(p),
        {
          // An alert is no use an hour late, and a newer message about the
          // same alert replaces an older one still queued (topic).
          TTL: 90,
          urgency: "high",
          topic: ("mm" + p.id).slice(0, 32),
        },
      );
      sent++;
    } catch (e: any) {
      const code = e?.statusCode || 0;
      if (code === 404 || code === 410) gone.push(r.endpoint);
      else failed++;
    }
  }));

  if (gone.length) await db.rpc("mm_push_gone", { p_key: key, p_endpoints: gone });
  return json({ due: rows.length, sent, failed, gone: gone.length });
});
