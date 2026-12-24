// supabase/functions/oji-mcp/index.ts
//
// OJI, the boss's AI assistant, as an MCP server of its own. It reads
// seedling stock and sales and the Sales Web orders with their files, and it
// may add a quotation and edit a quotation. It edits nothing else and deletes
// nothing: the tools
// and the fetch guard are in tools.mjs. This file speaks the protocol
// (MCP, Streamable HTTP, JSON responses, no session), checks the key and
// checks that the link has not expired.
//
// THE LINK IS THE KEY, AND IT HAS AN END DAY:
//   https://<project>.supabase.co/functions/v1/oji-mcp/<OJI_MCP_SECRET>
// Changing OJI_MCP_SECRET switches the old link off at once.
//
// Deploy (CLI), from the repository root:
//   supabase secrets set OJI_MCP_SECRET=<a long random string> OJI_MCP_EXPIRES=<YYYY-MM-DD, or never>
//   supabase functions deploy oji-mcp --no-verify-jwt
// --no-verify-jwt is required: Claude sends no Supabase login, and the key
// in the path is what is checked instead. SUPABASE_URL and
// SUPABASE_SECRET_KEYS are provided to every Edge Function by Supabase.

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { TOOLS, guardedFetch } from "./tools.mjs";

const SECRET = Deno.env.get("OJI_MCP_SECRET") || "";
// The secret key: the new one (SUPABASE_SECRET_KEYS, JSON keyed by name) when
// it is there, the legacy service_role key only while it still works.
function secretKey(): string {
  try {
    const k = (JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}") || {})["default"];
    if (k) return String(k);
  } catch (_) { /* fall through */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const db = createClient(Deno.env.get("SUPABASE_URL") || "", secretKey(), {
  auth: { persistSession: false },
  // Reads, and a new draft quotation, and nothing else: see tools.mjs.
  global: { fetch: guardedFetch(fetch) },
});
// THE LINK EXPIRES. OJI_MCP_EXPIRES is a day (YYYY-MM-DD, Malaysian time);
// from the end of that day the link answers nothing. With no day set the
// function refuses to work at all, so a link can never be left open by
// forgetting. To lend it again, set a new day (and a new secret).
const EXPIRES = (Deno.env.get("OJI_MCP_EXPIRES") || "").trim();
function expired(now: Date) {
  // "never" has to be WRITTEN: an empty or unreadable setting is still expired,
  // so the link is never open for ever by somebody forgetting to set it.
  if (EXPIRES.toLowerCase() === "never") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(EXPIRES);
  if (!m) return true;
  const end = Date.UTC(+m[1], +m[2] - 1, +m[3] + 1) - 8 * 3600 * 1000;   // midnight after, MYT
  return now.getTime() >= end;
}
// Tests only: freeze the clock so a month boundary cannot move the figures.
const TEST_NOW = Deno.env.get("MJM_MCP_TEST_NOW") || "";
const nowOf = () => (TEST_NOW ? new Date(TEST_NOW) : new Date());
const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-session-id, mcp-protocol-version",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function keyOf(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.indexOf("oji-mcp");
  return (i >= 0 && parts[i + 1]) || url.searchParams.get("key") || "";
}

const INSTRUCTIONS =
  "OJI's view of MJM Nursery's AI System. check_stock answers whether there are seedlings to sell; " +
  "list_products gives prices; find_order_files finds a customer's order documents; read_data reads " +
  "stock and sales records; create_quotation saves a DRAFT quotation and edit_quotation changes one " +
  "(its details, its items or its status). Quotations are the only thing that can be added or edited, " +
  "and nothing can be deleted. Always read the details back to the user and get a yes " +
  "before create_quotation or edit_quotation. Quantities are seedlings; money is Malaysian ringgit.";

async function handle(msg: any): Promise<any | null> {
  const id = msg && msg.id;
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Invalid request");
  if (id === undefined) return null;                 // a notification: nothing to answer
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params && msg.params.protocolVersion;
      return reply({
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "mjm-oji", title: "MJM AI System (OJI)", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map(({ run: _run, ...t }) => t) });
    case "tools/call": {
      const name = msg.params && msg.params.name;
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return fail(-32602, "Unknown tool: " + name);
      try {
        const out = await tool.run(db, (msg.params && msg.params.arguments) || {}, nowOf());
        return reply({ content: [{ type: "text", text: out.text }], structuredContent: out.data, isError: false });
      } catch (e) {
        // A tool that could not do its job says so to the agent, as text it
        // can read back to the user, rather than as a protocol fault.
        return reply({ content: [{ type: "text", text: "Error: " + ((e as Error).message || String(e)) }], isError: true });
      }
    }
    default:
      return fail(-32601, "Method not found: " + msg.method);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!SECRET) return json({ error: "OJI_MCP_SECRET is not set on this function." }, 503);
  if (!sameSecret(keyOf(new URL(req.url)), SECRET)) return json({ error: "Not found" }, 404);
  if (expired(nowOf())) return json({ error: "This link has expired. Ask the office for a new one." }, 410);
  if (req.method === "GET") return new Response("Method Not Allowed", { status: 405, headers: { ...CORS, Allow: "POST" } });
  if (req.method === "DELETE") return new Response(null, { status: 405, headers: CORS });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: CORS });
  let body: any;
  try { body = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter((x) => x !== null);
    return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
  }
  const out = await handle(body);
  return out === null ? new Response(null, { status: 202, headers: CORS }) : json(out);
});
