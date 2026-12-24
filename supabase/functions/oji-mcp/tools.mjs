// supabase/functions/oji-mcp/tools.mjs
//
// OJI is the boss's AI assistant. It may LOOK at seedling stock and sales
// and at the Sales Web customer orders and their attached files, and it may
// ADD a quotation and EDIT a quotation. It can change nothing else and
// delete nothing.
// index.ts speaks MCP; this file is what OJI may do.
//
// THREE THINGS HOLD THAT, each on its own:
//   1. guardedFetch: the database client is built on a fetch that lets a
//      GET or HEAD through, lets a POST or a PATCH through to ONE table
//      (shared_quotations: a new quotation, or an edit of ONE quotation
//      named by its id), and refuses everything else. A delete, an rpc or a
//      write to any other table cannot leave this function whatever code
//      asks for it.
//   2. No tool here deletes, and the only edit is edit_quotation.
//   3. ALLOWED is a list: a table not on it cannot be read, and the columns
//      in HIDDEN are taken off every row.

import { checkStock, listProducts, findQuotations, createQuotation, quoteItems } from "../mjm-mcp/tools.mjs";

// ── 1. the fetch that cannot edit or delete ──────────────────────────────
export const WRITE_PATH = "/rest/v1/shared_quotations";
export function guardedFetch(inner) {
  const go = inner || fetch;
  return (input, init) => {
    const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
    if (method === "GET" || method === "HEAD") return go(input, init);
    let path = "", byId = false;
    try {
      const u = new URL(typeof input === "string" ? input : input.url);
      path = u.pathname;
      byId = /^eq\.[0-9a-f-]+$/i.test(u.searchParams.get("id") || "");
    } catch (_) { /* refused below */ }
    if (method === "POST" && path === WRITE_PATH) return go(input, init);
    // An edit must name ONE quotation by its id: never a sweep of the table.
    if (method === "PATCH" && path === WRITE_PATH && byId) return go(input, init);
    return Promise.reject(new Error("OJI may not do that: a " + method + " to " + (path || "?") + " was refused."));
  };
}

// ── 3. what may be read ──────────────────────────────────────────────────
// A table is readable when its name starts with one of a group's prefixes,
// or is named exactly, and it is not in NEVER.
export const GROUPS = [
  { key: "stock", title: "Seedling stock and sales: batches, plots, AL orders, DO, bookings, quotations",
    prefixes: ["operation_"],
    tables: ["shared_inventory_logs", "shared_plots", "shared_plot_batch_balance", "shared_plot_allocations",
      "shared_batch_customer_allocations", "shared_breeds", "shared_al_orders", "shared_do_records",
      "shared_collection_bookings", "shared_collection_slot_settings", "shared_date_overrides",
      "shared_quotations", "shared_return_notes", "shared_gda", "shared_stock_waiting_list"] },
  { key: "sales", title: "Sales Web customer orders and their attached files",
    prefixes: [], tables: ["salesweb_customer_orders", "salesweb_order_items", "salesweb_order_attachments",
      "salesweb_order_payments", "salesweb_order_timeline", "salesweb_products", "salesweb_billing_info"] },
];
// Never readable, whatever a group says.
export const NEVER = new Set(["shared_profiles"]);
// Taken off every row of every table.
export const HIDDEN = new Set([
  "pin", "bank_acct", "bank_name", "token", "signature_data", "endpoint", "p256dh", "auth", "password",
]);

const NAME = /^[a-z_][a-z0-9_]*$/;
export function groupOf(table) {
  const t = String(table || "").toLowerCase();
  if (!NAME.test(t) || NEVER.has(t)) return null;
  return GROUPS.find((g) => g.tables.includes(t) || g.prefixes.some((p) => t.startsWith(p))) || null;
}
export function mayRead(table) {
  const g = groupOf(table);
  if (!g) return { ok: false, why: "\"" + table + "\" is not a table OJI may read. Call list_data for the list." };
  return { ok: true, group: g };
}
export function strip(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  const out = {};
  for (const k of Object.keys(row)) if (!HIDDEN.has(k.toLowerCase())) out[k] = row[k];
  return out;
}

const OPS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "in", "is"]);
const MAX_ROWS = 500;
const MAX_TEXT = 60000;

// ── list_data ────────────────────────────────────────────────────────────
export function listData() {
  const groups = GROUPS.map((g) => ({ group: g.key, about: g.title, tables: g.tables, any_table_starting_with: g.prefixes }));
  const lines = groups.map((g) => "- " + g.about + ": " +
    g.tables.concat(g.any_table_starting_with.map((p) => p + "*")).join(", "));
  return Promise.resolve({
    text: "OJI can read these:\n" + lines.join("\n") +
      "\nUse read_data with a table name. shared_inventory_logs is the batch ledger; shared_plot_batch_balance is what stands in each plot. " +
      "For a customer's documents use find_order_files.",
    data: { groups },
  });
}

// ── read_data ────────────────────────────────────────────────────────────
export async function readData(db, args = {}) {
  const table = String(args.table || "").toLowerCase();
  const may = mayRead(table);
  if (!may.ok) throw new Error(may.why);

  let cols = "*";
  if (Array.isArray(args.columns) && args.columns.length) {
    const list = args.columns.map((c) => String(c).toLowerCase());
    for (const c of list) {
      if (!NAME.test(c)) throw new Error("Not a column name: " + c);
      if (HIDDEN.has(c)) throw new Error("Column \"" + c + "\" is hidden from OJI.");
    }
    cols = list.join(",");
  }
  const limit = Math.max(1, Math.min(MAX_ROWS, Math.floor(Number(args.limit) || 50)));
  const offset = Math.max(0, Math.floor(Number(args.offset) || 0));

  let q = db.from(table).select(cols, { count: "exact" });
  for (const f of Array.isArray(args.filters) ? args.filters : []) {
    const col = String((f && f.column) || "").toLowerCase();
    const op = String((f && f.op) || "eq").toLowerCase();
    if (!NAME.test(col)) throw new Error("Not a column name: " + col);
    if (HIDDEN.has(col)) throw new Error("Column \"" + col + "\" is hidden from OJI.");
    if (!OPS.has(op)) throw new Error("Unknown filter op: " + op + ". Use one of " + [...OPS].join(", "));
    if (op === "in") q = q.in(col, Array.isArray(f.value) ? f.value : [f.value]);
    else if (op === "is") q = q.is(col, f.value === "null" ? null : f.value);
    else q = q[op](col, f.value);
  }
  if (args.order_by) {
    const ob = String(args.order_by).toLowerCase();
    if (!NAME.test(ob)) throw new Error("Not a column name: " + ob);
    q = q.order(ob, { ascending: !args.descending });
  }
  const { data, error, count } = await q.range(offset, offset + limit - 1);
  if (error) throw new Error("Could not read " + table + ": " + (error.message || error));

  let rows = (data || []).map(strip);
  let text = JSON.stringify(rows);
  let cut = false;
  while (text.length > MAX_TEXT && rows.length > 1) {       // too big to hand over whole
    rows = rows.slice(0, Math.ceil(rows.length / 2));
    text = JSON.stringify(rows);
    cut = true;
  }
  const total = typeof count === "number" ? count : null;
  const head = table + ": rows " + (rows.length ? offset + 1 : 0) + " to " + (offset + rows.length) +
    (total === null ? "" : " of " + total) +
    (cut ? " (cut short because the rows are large: ask for fewer columns or a smaller limit)" : "") + "\n";
  return { text: head + text, data: { table, offset, returned: rows.length, total, rows } };
}

// ── find_order_files ─────────────────────────────────────────────────────
// A customer asks for a document: find their Sales Web orders and hand back
// every file attached to them, with its link.
export async function findOrderFiles(db, args = {}) {
  const num = String(args.order_number || "").trim();
  const cust = String(args.customer || "").trim();
  if (!num && !cust) throw new Error("Give an order_number or a customer name.");
  let q = db.from("salesweb_customer_orders")
    .select("id,order_number,customer_name,status,total,created_at,einvoice_url,einvoice_name");
  if (num) q = q.ilike("order_number", "%" + num.replace(/[%,()]/g, "") + "%");
  if (cust) q = q.ilike("customer_name", "%" + cust.replace(/[%,()]/g, "") + "%");
  const o = await q.order("created_at", { ascending: false }).range(0, 29);
  if (o.error) throw new Error("Could not read the orders: " + (o.error.message || o.error));
  const orders = o.data || [];
  if (!orders.length) return { text: "No Sales Web order matches that.", data: { orders: [] } };
  const a = await db.from("salesweb_order_attachments")
    .select("order_id,file_name,file_url,file_type,uploaded_by,created_at")
    .in("order_id", orders.map((x) => x.id)).order("created_at", { ascending: true }).range(0, 999);
  if (a.error) throw new Error("Could not read the attached files: " + (a.error.message || a.error));
  const out = orders.map((x) => ({
    order_number: x.order_number, customer_name: x.customer_name, status: x.status, total: x.total,
    ordered_on: String(x.created_at || "").slice(0, 10),
    einvoice: x.einvoice_url ? { name: x.einvoice_name, url: x.einvoice_url } : null,
    files: (a.data || []).filter((f) => f.order_id === x.id)
      .map((f) => ({ name: f.file_name, type: f.file_type, url: f.file_url, uploaded_by: f.uploaded_by, on: String(f.created_at || "").slice(0, 10) })),
  }));
  const lines = out.map((x) => x.order_number + " · " + x.customer_name + " · " + x.status + " · " +
    (x.files.length ? x.files.length + " file(s): " + x.files.map((f) => f.name).join(", ") : "no file attached") +
    (x.einvoice ? " · e-invoice: " + x.einvoice.name : ""));
  return { text: lines.join("\n"), data: { orders: out } };
}

// ── edit_quotation ───────────────────────────────────────────────────────
// Change ONE quotation, named by its number. Only the fields given move.
// Nothing is deleted: a quotation no longer wanted is set to rejected.
const Q_STATUS = ["draft", "sent", "accepted", "rejected", "expired"];
const Q_TEXT = ["customer_name", "customer_company", "customer_contact", "customer_email", "customer_address", "valid_until", "notes"];
export async function editQuotation(db, args = {}) {
  const num = String(args.quote_number || "").trim();
  if (!num) throw new Error("quote_number is required.");
  const found = await db.from("shared_quotations").select("id,quote_number,status,total").eq("quote_number", num).range(0, 1);
  if (found.error) throw new Error("Could not read the quotation: " + (found.error.message || found.error));
  const q = (found.data || [])[0];
  if (!q) throw new Error("No quotation numbered " + num + ".");

  const patch = {};
  for (const k of Q_TEXT) if (args[k] !== undefined) patch[k] = args[k] === "" ? null : args[k];
  if (patch.customer_name === null) throw new Error("customer_name cannot be empty.");
  if (args.status !== undefined) {
    const st = String(args.status).trim().toLowerCase();
    if (!Q_STATUS.includes(st)) throw new Error("status must be one of " + Q_STATUS.join(", ") + ".");
    patch.status = st;
  }
  if (args.items !== undefined) {
    if (!Array.isArray(args.items) || !args.items.length) throw new Error("items must have at least one line.");
    const items = await quoteItems(db, args.items);
    const subtotal = items.reduce((s, it) => s + it.line_total, 0);
    Object.assign(patch, { items, subtotal, discount: 0, tax_rate: 0, tax_amount: 0, total: subtotal });
  }
  if (!Object.keys(patch).length) throw new Error("Nothing to change: give at least one field.");

  const up = await db.from("shared_quotations").update(patch).eq("id", q.id).select("id,quote_number,status,total");
  if (up.error) throw new Error("Could not save the quotation: " + (up.error.message || up.error));
  const saved = (up.data || [])[0];
  if (!saved) throw new Error("The quotation was not changed.");
  return {
    text: saved.quote_number + " saved. Changed: " + Object.keys(patch).join(", ") + ". Status " + saved.status + ", total RM " + Number(saved.total || 0).toFixed(2) + ".",
    data: { quote_number: saved.quote_number, status: saved.status, total: saved.total, changed: Object.keys(patch) },
  };
}

const P = "additionalProperties";
// The quotation form is mjm-mcp's own, so the two cannot drift.
import { TOOLS as MJM_TOOLS } from "../mjm-mcp/tools.mjs";
const QUOTE_SCHEMA = MJM_TOOLS.find((t) => t.name === "create_quotation").inputSchema;
export const TOOLS = [
  {
    name: "list_data",
    title: "What OJI can read",
    description: "Lists the parts of the MJM AI System OJI may read, and their table names.",
    inputSchema: { type: "object", properties: {}, [P]: false },
    annotations: { readOnlyHint: true },
    run: listData,
  },
  {
    name: "read_data",
    title: "Read records",
    description: "Read rows of one table of the MJM AI System. Read-only: nothing can be changed. Give filters to narrow it, e.g. {column:\"batch_name\", op:\"eq\", value:\"282\"}. At most 500 rows a call; use offset for more.",
    inputSchema: {
      type: "object", required: ["table"],
      properties: {
        table: { type: "string", description: "A table name from list_data" },
        columns: { type: "array", items: { type: "string" }, description: "Leave out for all columns" },
        filters: {
          type: "array",
          items: {
            type: "object", required: ["column", "value"],
            properties: {
              column: { type: "string" },
              op: { type: "string", enum: [...OPS], description: "Default eq. like / ilike take % as the wildcard." },
              value: {},
            },
          },
        },
        order_by: { type: "string" },
        descending: { type: "boolean" },
        limit: { type: "number", description: "Default 50, most 500" },
        offset: { type: "number" },
      },
      [P]: false,
    },
    annotations: { readOnlyHint: true },
    run: readData,
  },
  {
    name: "find_order_files",
    title: "Find a customer's order files",
    description: "Find Sales Web customer orders by order number or customer name and list every file attached to each (payment proof, invoice, DO and so on) with its link.",
    inputSchema: { type: "object", properties: { order_number: { type: "string" }, customer: { type: "string", description: "Part of the customer name" } }, [P]: false },
    annotations: { readOnlyHint: true },
    run: findOrderFiles,
  },
  {
    name: "check_stock",
    title: "Check seedling stock",
    description: "How many seedlings MJM Nursery has available to sell now, by breed, against the customer orders still to deliver. Same figures as the Stock Analysis Dashboard.",
    inputSchema: { type: "object", properties: { breed: { type: "string" } }, [P]: false },
    annotations: { readOnlyHint: true },
    run: checkStock,
  },
  {
    name: "list_products",
    title: "List products and prices",
    description: "The products published on the MJM Sales Web with their price per seedling.",
    inputSchema: { type: "object", properties: {}, [P]: false },
    annotations: { readOnlyHint: true },
    run: listProducts,
  },
  {
    name: "find_quotations",
    title: "Find quotations",
    description: "Look up quotations by number, customer name or status. Newest first.",
    inputSchema: { type: "object", properties: { quote_number: { type: "string" }, customer: { type: "string" }, status: { type: "string" }, limit: { type: "number" } }, [P]: false },
    annotations: { readOnlyHint: true },
    run: findQuotations,
  },
  {
    name: "create_quotation",
    title: "Create a quotation",
    description: "Save a new DRAFT quotation in the MJM AI System (numbered QOPS…). Each item takes a product_id (price from the Sales Web) or a description and unit_price. Read the details back to the user and get a yes before calling. It is saved as a draft; use edit_quotation to set it to sent.",
    inputSchema: QUOTE_SCHEMA,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    run: createQuotation,
  },
  {
    name: "edit_quotation",
    title: "Edit a quotation",
    description: "Change one quotation, named by its quote_number: the customer details, valid_until, notes, status (draft, sent, accepted, rejected, expired) or its items. Only the fields given are changed; items, when given, replace every line. Nothing can be deleted: set status to rejected instead. Read the change back to the user and get a yes before calling. Quotations are the only thing OJI can edit.",
    inputSchema: {
      type: "object", required: ["quote_number"],
      properties: {
        quote_number: { type: "string" },
        customer_name: { type: "string" }, customer_company: { type: "string" }, customer_contact: { type: "string" },
        customer_email: { type: "string" }, customer_address: { type: "string" },
        valid_until: { type: "string", description: "YYYY-MM-DD" }, notes: { type: "string" },
        status: { type: "string", enum: Q_STATUS },
        items: QUOTE_SCHEMA.properties.items,
      },
      [P]: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    run: editQuotation,
  },
];
