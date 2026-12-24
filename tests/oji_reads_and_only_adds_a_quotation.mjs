// tests/oji_reads_and_only_adds_a_quotation.mjs
// OJI (supabase/functions/oji-mcp): what it may read, that its fetch refuses
// every edit and delete, and that the link has an end day.
//   node tests/oji_reads_and_only_adds_a_quotation.mjs
import { readFileSync } from "node:fs";
import * as T from "../supabase/functions/oji-mcp/tools.mjs";

let pass = 0, fail = 0;
const ok = (name, cond, got) => { cond ? pass++ : fail++; console.log((cond ? "  ok   " : "  FAIL ") + name + (cond || got === undefined ? "" : " -> got " + JSON.stringify(got))); };
const refused = async (p) => { try { await p; return false; } catch (_) { return true; } };

// 1. the fetch guard
const seen = [];
const f = T.guardedFetch((u, i) => { seen.push(((i && i.method) || "GET") + " " + u); return Promise.resolve("sent"); });
const B = "https://x.supabase.co";
ok("a GET goes through", await f(B + "/rest/v1/shared_al_orders?select=*") === "sent");
ok("a HEAD goes through", await f(B + "/rest/v1/shared_al_orders", { method: "HEAD" }) === "sent");
ok("a new quotation (POST shared_quotations) goes through", await f(B + "/rest/v1/shared_quotations?select=id", { method: "POST" }) === "sent");
ok("an edit of ONE quotation (PATCH with its id) goes through", await f(B + "/rest/v1/shared_quotations?id=eq.11111111-2222-3333-4444-555555555555&select=id", { method: "PATCH" }) === "sent");
ok("an edit naming no quotation is refused", await refused(f(B + "/rest/v1/shared_quotations", { method: "PATCH" })));
ok("an edit sweeping by another column is refused", await refused(f(B + "/rest/v1/shared_quotations?status=eq.draft", { method: "PATCH" })));
ok("an edit of many ids is refused", await refused(f(B + "/rest/v1/shared_quotations?id=in.(1,2)", { method: "PATCH" })));
ok("an edit of any other table is refused", await refused(f(B + "/rest/v1/shared_al_orders?id=eq.11111111-2222-3333-4444-555555555555", { method: "PATCH" })));
ok("a delete of a quotation is refused", await refused(f(B + "/rest/v1/shared_quotations?id=eq.1", { method: "DELETE" })));
ok("an insert into any other table is refused", await refused(f(B + "/rest/v1/shared_al_orders", { method: "POST" })));
ok("an rpc is refused", await refused(f(B + "/rest/v1/rpc/seal_settle_scan", { method: "POST" })));
ok("a storage upload is refused", await refused(f(B + "/storage/v1/object/documents/x.pdf", { method: "POST" })));
ok("a PUT is refused", await refused(f(B + "/rest/v1/shared_plots", { method: "PUT" })));
ok("a Request object carrying DELETE is refused", await refused(f({ url: B + "/rest/v1/shared_plots", method: "DELETE" })));
ok("nothing refused ever reached the network", seen.length === 4, seen);

// 2. what may be read
const yes = ["shared_inventory_logs", "shared_al_orders", "shared_do_records", "shared_plot_batch_balance",
  "operation_batches", "salesweb_customer_orders", "salesweb_order_attachments", "shared_quotations"];
const no = ["mjmnpayroll_workers", "mjmnpayroll_piece_rates", "nops_maint_payroll", "shared_profiles", "nelos_cases",
  "audit_plot_audits", "seal_allocations", "pms_tasks", "mm_push_subs", "mjmnpayroll_worker_sessions",
  "nops_maint_field_records", "watering_logs", "salesweb_messages", "salesweb_app_settings", "auth.users", "x;drop"];
ok("stock, sales and order files are readable", yes.every((t) => T.mayRead(t).ok), yes.filter((t) => !T.mayRead(t).ok));
ok("payroll, profiles and every other module are not", no.every((t) => !T.mayRead(t).ok), no.filter((t) => T.mayRead(t).ok));
ok("hidden columns come off a row", JSON.stringify(T.strip({ a: 1, PIN: "1234", bank_acct: "9", signature_data: "x" })) === '{"a":1}');

// a fake database that records what it was asked
function fake(rows) {
  const calls = [];
  const q = { _t: "", from(t) { q._t = t; calls.push(["from", t]); return q; },
    select() { return q; }, order() { return q; }, in() { return q; }, is() { return q; },
    range() { return Promise.resolve({ data: rows[q._t] || [], error: null, count: (rows[q._t] || []).length }); } };
  for (const op of ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike"]) q[op] = (c, v) => { calls.push([op, c, v]); return q; };
  return { db: q, calls };
}
const fk = fake({ shared_al_orders: [{ al_number: "ABC123", pin: "0000" }] });
const r = await T.readData(fk.db, { table: "shared_al_orders", filters: [{ column: "al_number", op: "eq", value: "ABC123" }] });
ok("read_data returns the rows, hidden columns off", r.data.rows.length === 1 && !("pin" in r.data.rows[0]), r.data.rows);
ok("read_data refuses a table off the list", await refused(T.readData(fk.db, { table: "mjmnpayroll_workers" })));
ok("read_data refuses a filter that is not a column name", await refused(T.readData(fk.db, { table: "shared_al_orders", filters: [{ column: "a;b", value: 1 }] })));
ok("read_data refuses a hidden column asked by name", await refused(T.readData(fk.db, { table: "shared_al_orders", columns: ["pin"] })));
let asked = null;
const big = fake({ shared_plots: [] }); big.db.range = (a, b) => { asked = [a, b]; return Promise.resolve({ data: [], error: null, count: 0 }); };
await T.readData(big.db, { table: "shared_plots", limit: 99999 });
ok("at most 500 rows are asked for in a call", asked && asked[1] - asked[0] === 499, asked);

// 3. order files
const of = fake({
  salesweb_customer_orders: [{ id: "o1", order_number: "2FD8C5", customer_name: "Imbok", status: "Paid", total: 100, created_at: "2026-11-01T00:00:00Z" }],
  salesweb_order_attachments: [{ order_id: "o1", file_name: "receipt.pdf", file_url: "https://f/receipt.pdf", file_type: "payment", created_at: "2026-11-02T00:00:00Z" }],
});
const files = await T.findOrderFiles(of.db, { customer: "imbok" });
ok("find_order_files names the order and its file with a link", files.data.orders[0].files[0].url === "https://f/receipt.pdf", files.data);
ok("find_order_files needs a number or a name", await refused(T.findOrderFiles(of.db, {})));

// 4. the tools, and nothing that edits
const names = T.TOOLS.map((t) => t.name);
ok("the eight tools", names.join() === "list_data,read_data,find_order_files,check_stock,list_products,find_quotations,create_quotation,edit_quotation", names);
ok("confirm_order (an edit) is not offered", !names.includes("confirm_order"));
ok("only the two quotation tools are not read-only", T.TOOLS.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).join() === "create_quotation,edit_quotation");
ok("no tool deletes", !names.some((n) => /delete|remove/.test(n)));

// 4b. edit_quotation, against a fake of the one table
{
  const calls = [];
  const row = { id: "11111111-2222-3333-4444-555555555555", quote_number: "QOPS007/12/26", status: "draft", total: 100 };
  const db = { from(t) {
    const c = { t, eqs: {} };
    const api = {
      select() { return api; },
      eq(k, v) { c.eqs[k] = v; return api; },
      in() { return api; },
      update(p) { c.patch = p; return api; },
      range() { return Promise.resolve({ data: c.eqs.quote_number === row.quote_number ? [row] : [], error: null }); },
      then(res) { calls.push(c); return Promise.resolve({ data: [Object.assign({}, row, c.patch)], error: null }).then(res); },
    };
    return api;
  } };
  const r = await T.editQuotation(db, { quote_number: "QOPS007/12/26", status: "sent", notes: "ok" });
  const w = calls.find((c) => c.patch);
  ok("edit_quotation writes only the fields given", w && Object.keys(w.patch).join() === "notes,status", w && w.patch);
  ok("and writes them to that quotation's own id", w && w.t === "shared_quotations" && w.eqs.id === row.id);
  ok("and says what it saved", /QOPS007\/12\/26 saved/.test(r.text) && r.data.status === "sent");
  ok("a status the system has not got is refused", await refused(T.editQuotation(db, { quote_number: "QOPS007/12/26", status: "deleted" })));
  ok("an unknown quotation is refused", await refused(T.editQuotation(db, { quote_number: "QOPS999/12/26", status: "sent" })));
  ok("an edit with nothing in it is refused", await refused(T.editQuotation(db, { quote_number: "QOPS007/12/26" })));
  ok("an empty customer name is refused", await refused(T.editQuotation(db, { quote_number: "QOPS007/12/26", customer_name: "" })));
  ok("a field off the list is not written", await refused(T.editQuotation(db, { quote_number: "QOPS007/12/26", created_by_name: "x", quote_number_new: "y" })));
}

// 5. the link: its own secret, the guard wired in, an end day
const src = readFileSync(new URL("../supabase/functions/oji-mcp/index.ts", import.meta.url), "utf8");
ok("its own secret, not the other agent's", /Deno\.env\.get\("OJI_MCP_SECRET"\)/.test(src) && !/get\("MCP_SECRET"\)/.test(src));
ok("the client is built on the guarded fetch", /global:\s*\{\s*fetch:\s*guardedFetch\(fetch\)/.test(src));
ok("an expired link is refused before anything is read", src.indexOf("if (expired(nowOf()))") > 0 && src.indexOf("if (expired(nowOf()))") < src.indexOf("await req.json()"));
const body = src.slice(src.indexOf("function expired"), src.indexOf("const TEST_NOW"));
const expired = new Function("EXPIRES", body.replace("function expired(now: Date)", "return function expired(now)") + "");
const at = (day, iso) => { try { return expired(day)(new Date(iso)); } catch (e) { return "threw " + e.message; } };
ok("good on its last day (23:59 MYT)", at("2026-12-31", "2026-12-31T15:59:00Z") === false, at("2026-12-31", "2026-12-31T15:59:00Z"));
ok("gone at midnight MYT after it", at("2026-12-31", "2026-12-31T16:00:00Z") === true);
ok("no end day set is expired, never open for ever", at("", "2026-01-01T00:00:00Z") === true);
ok("never, written out, does not expire", at("never", "2099-01-01T00:00:00Z") === false && at("NEVER", "2030-01-01T00:00:00Z") === false);
ok("a day that cannot be read is expired", at("next week", "2026-01-01T00:00:00Z") === true);

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
