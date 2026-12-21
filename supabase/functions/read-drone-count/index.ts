// supabase/functions/read-drone-count/index.ts
//
// Reads the COUNT printed on (or beside) a drone map, for the batch report's
// 2nd Culling and 3rd Culling tabs. The page puts the number into the box
// somebody would otherwise key by hand; it is a starting answer, never a
// rule, and whoever is filling the tab types over it if it is wrong.
//
// Same shape and the same ANTHROPIC_API_KEY secret as scan-packing-list.
//
// Deploy:  supabase functions deploy read-drone-count
//
// Request JSON:  { "file_base64": "<no data: prefix>", "mime_type": "image/png" | "application/pdf" }
// Response JSON: { "count": 634 }   or   { "count": null } when no count is printed

// deno-lint-ignore-file no-explicit-any

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const CLAUDE_MODEL = Deno.env.get("DRONE_COUNT_MODEL") || "claude-opus-5-5";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PROMPT = `This is a screenshot of a drone map of one plot in an oil palm seedling nursery, from a counting tool (for example DroneDeploy). Usually a small white panel in the top left corner names the batch (e.g. "276"), the mapping and date, and then a row with the word "Quantity" and a number beside it (e.g. "Quantity 2,027").

Find the word "Quantity" first, then read the number printed beside it (on the same row, usually to its right). That number is the count.
Do not use the batch number, the plot name, a date or any other number. Do not count the marks on the map yourself.
If there is no "Quantity", use a number labelled "Count", "Total" or "Qty" instead.

Reply with JSON only, no other words:
{"count": <whole number, no commas>}
If no such number is printed, or it cannot be read with confidence, return {"count": null}.`;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY secret not set on this function." }, 500);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const b64: string | undefined = body?.file_base64;
  const mime: string = body?.mime_type || "";
  if (!b64 || !mime) return json({ error: "Missing file_base64 or mime_type." }, 400);
  const isPdf = mime === "application/pdf";
  if (!isPdf && !mime.startsWith("image/")) return json({ error: "Send an image or a PDF." }, 400);

  const content: any[] = [
    isPdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
      : { type: "image", source: { type: "base64", media_type: mime, data: b64 } },
    { type: "text", text: PROMPT },
  ];

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 2048,
        output_config: { effort: "low" },
        fallbacks: "default",
        messages: [{ role: "user", content }],
      }),
    });
  } catch (e) {
    return json({ error: "Network error calling Anthropic API: " + String(e) }, 502);
  }
  if (!res.ok) return json({ error: "Anthropic API error.", status: res.status, details: await res.text() }, 502);

  const out: any = await res.json();
  if (out?.stop_reason === "refusal") return json({ count: null, refused: true });
  // Thinking blocks come first on this model: read the TEXT blocks only.
  const text = (out?.content || []).filter((c: any) => c?.type === "text").map((c: any) => c.text || "").join("\n");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return json({ count: null });
  let parsed: any;
  try { parsed = JSON.parse(m[0]); } catch { return json({ count: null }); }
  const n = Number(String(parsed?.count ?? "").replace(/[^0-9.]/g, "") || NaN);
  return json({ count: Number.isFinite(n) && n >= 0 ? Math.round(n) : null });
});
