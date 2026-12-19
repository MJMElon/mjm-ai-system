// NOT CALLED: Upload PO reads with free OCR in the browser (nursery_ops/po_ocr.js) since Dec 2026.
// supabase/functions/scan-seed-po/index.ts
//
// Reads a seed Purchase Order (PDF or photos) for Seeds Control and hands
// back the order, so the New Seed Order form opens filled in.
//
// It READS and nothing else. It writes no row: the page shows what was read
// in the ordinary order form, and the order is stored only when somebody
// presses Save there, through the same save a typed order goes through.
//
// Request JSON:
//   {
//     "files": [ { "file_base64": "<no data: prefix>", "mime_type": "application/pdf" | "image/jpeg" | ... } ],
//     "suppliers": ["KIMIA UTAMA SDN BHD", ...],   // optional: spellings already in use
//     "breeds":    ["AAR HYBRIDA 1S", ...]          // optional
//   }
//
// Response JSON:
//   { "order": { po_no, order_date, supplier, breed, remark,
//                deliveries: [ { due_date, qty, remark } ], notes } }
//
// Deploy with verify_jwt on: only a signed-in session may call it.
// Needs the ANTHROPIC_API_KEY secret (the one scan-packing-list uses).

// deno-lint-ignore-file no-explicit-any
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";

const MODEL = Deno.env.get("SEED_PO_MODEL") || "claude-opus-5-5";
const MAX_BYTES = 25 * 1024 * 1024;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["po_no", "order_date", "supplier", "breed", "remark", "deliveries", "notes"],
  properties: {
    po_no: { type: "string" },
    order_date: { type: "string" },
    supplier: { type: "string" },
    breed: { type: "string" },
    remark: { type: "string" },
    deliveries: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["due_date", "qty", "remark"],
        properties: {
          due_date: { type: "string" },
          qty: { type: "integer" },
          remark: { type: "string" },
        },
      },
    },
    notes: { type: "string" },
  },
};

function prompt(suppliers: string[], breeds: string[]): string {
  return `These pages are one Purchase Order for oil palm germinated seeds, issued by MJM Nursery (Mega Jutamas Sdn Bhd) to a seed supplier. Read it and fill in the order.

- po_no: the PO number exactly as printed. Several PO numbers on one document: join them with " / ".
- order_date: the PO date, as YYYY-MM-DD. Malaysian documents write dates day first (09/01/2026 is 9 January 2026).
- supplier: the company the order is ISSUED TO (the seller), never MJM Nursery or Mega Jutamas.${suppliers.length ? `
  These spellings are already in use. When the PO names one of these companies, give the spelling from this list exactly:
  ${suppliers.join(" | ")}` : ""}
- breed: the seed variety or progeny ordered.${breeds.length ? `
  Breeds already in use (prefer one of these spellings when it is the same variety): ${breeds.join(" | ")}` : ""} Empty if the PO does not say.
- deliveries: one entry per delivery date in the PO (a delivery schedule, or a date per line). due_date is YYYY-MM-DD and qty is the number of seeds PAID FOR on that delivery. Leave FOC, free or replacement seeds out of qty and say how many in that delivery remark. If the PO gives only a total with no schedule, give one delivery with the total and the delivery date if one is printed, otherwise an empty due_date.
- remark: anything on the PO worth keeping on the order that is not above (delivery terms, a note about the schedule). Keep it short. Empty if nothing.
- notes: what you could not read for certain, or had to assume, in one or two short sentences. Empty if everything was clear.

Use an empty string for anything the PO does not show. Never invent a figure or a date.`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "ANTHROPIC_API_KEY secret not set on this function." }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }

  const files: any[] = Array.isArray(body?.files) ? body.files : [];
  if (!files.length) return json({ error: "No file sent." }, 400);
  let bytes = 0;
  const content: any[] = [];
  for (const f of files) {
    const data = String(f?.file_base64 || ""), mime = String(f?.mime_type || "");
    if (!data) return json({ error: "A file arrived empty." }, 400);
    bytes += Math.floor(data.length * 3 / 4);
    if (mime === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
    } else if (["image/jpeg", "image/png", "image/gif", "image/webp"].includes(mime)) {
      content.push({ type: "image", source: { type: "base64", media_type: mime, data } });
    } else {
      return json({ error: "Send a PDF or a photo (JPG, PNG, WEBP). Got: " + (mime || "unknown") }, 400);
    }
  }
  if (bytes > MAX_BYTES) return json({ error: "The files come to more than 25 MB. Send fewer pages or smaller photos." }, 400);

  const list = (v: any) => (Array.isArray(v) ? v : []).map((s: any) => String(s || "").trim()).filter(Boolean).slice(0, 80);
  content.push({ type: "text", text: prompt(list(body?.suppliers), list(body?.breeds)) });

  const client = new Anthropic();
  let msg: any;
  try {
    msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "The reader is busy. Try again in a minute." }, 429);
    if (e instanceof Anthropic.BadRequestError) return json({ error: "The file could not be read: " + e.message }, 400);
    if (e instanceof Anthropic.APIError) return json({ error: "AI error " + e.status + ": " + e.message }, 502);
    return json({ error: "Could not reach the AI: " + String(e) }, 502);
  }

  if (msg?.stop_reason === "refusal") return json({ error: "The reader declined this document." }, 422);
  if (msg?.stop_reason === "max_tokens") return json({ error: "The PO was too long to read in one go. Send fewer pages." }, 422);
  const text = (msg?.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  let o: any;
  try { o = JSON.parse(text); } catch { return json({ error: "The reader answered in a form that could not be used.", raw: text.slice(0, 500) }, 502); }

  const day = (s: any) => { const v = String(s || "").trim(); return v.length === 10 && v[4] === "-" && v[7] === "-" && !isNaN(Date.parse(v)) ? v : ""; };
  const order = {
    po_no: String(o.po_no || "").trim(),
    order_date: day(o.order_date),
    supplier: String(o.supplier || "").trim(),
    breed: String(o.breed || "").trim(),
    remark: String(o.remark || "").trim(),
    deliveries: (Array.isArray(o.deliveries) ? o.deliveries : [])
      .map((d: any) => ({ due_date: day(d?.due_date), qty: Math.max(0, Math.round(Number(d?.qty) || 0)), remark: String(d?.remark || "").trim() }))
      .filter((d: any) => d.due_date || d.qty > 0),
    notes: String(o.notes || "").trim(),
  };
  return json({ order });
});
