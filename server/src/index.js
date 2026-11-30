// Servidor de NovaMart para el laboratorio de ElevenAgents, en Cloudflare Workers con base de datos D1.
// Datos ficticios (db/schema.sql). Sin autenticación: solo para el laboratorio, no reutilizar en nada real.
//
// Rutas que usa el agente (webhooks):
//   POST /api/lookup_order             { order_id }
//   POST /api/verify_identity          { account_number, postcode }
//   POST /api/update_shipping_address  { account_number, order_id, new_address }
// Rutas de apoyo:
//   GET  /api/catalog   catálogo completo
//   GET  /data          página para ver pedidos, clientes y cambios de dirección
//   POST /api/reset     restaura las direcciones originales y vacía el registro de cambios
//   POST /api/post_call webhook de fin de conversación de ElevenLabs: guarda el historial de atención

// Las fechas de entrega se calculan en cada petición respecto a hoy, para que nunca queden en el pasado.
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NovaMart Support</title>
<style>
  :root { --bg: #f6f5f2; --ink: #1d1d1b; --muted: #5d5c57; --line: #dedbd3; --accent: #2d5bff; }
  @media (prefers-color-scheme: dark) { :root { --bg: #141413; --ink: #f2f1ec; --muted: #a5a39b; --line: #2f2e2b; --accent: #7d9bff; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 640px; margin: 0 auto; padding: 56px 16px 140px; }
  h1 { font-size: 2rem; line-height: 1.15; margin: 0 0 12px; letter-spacing: -0.01em; }
  p { color: var(--muted); margin: 0 0 16px; }
  ul { padding-left: 20px; color: var(--muted); }
  .tag { display: inline-block; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--accent); margin-bottom: 16px; }
  .note { border-top: 1px solid var(--line); margin-top: 32px; padding-top: 16px; font-size: 14px; }
</style>
</head>
<body>
<main>
  <span class="tag">NovaMart · customer support</span>
  <h1>Talk to Riley, our virtual assistant</h1>
  <p>Riley can help you with:</p>
  <ul>
    <li>where an order is and when it arrives</li>
    <li>returns and refunds</li>
    <li>choosing a product</li>
    <li>changing the delivery address of an order that has not shipped, after a quick identity check</li>
  </ul>
  <p>Press the button in the corner to start a voice call.</p>
  <p class="note">Training demo for the ElevenAgents partner lab. NovaMart, its orders and its customers are fictional.</p>
</main>
<elevenlabs-convai agent-id="agent_5401m7q0z2tyf5pb4m59ceh7a44v" action-text="Talk to Riley" start-call-text="Call NovaMart support" variant="expanded"></elevenlabs-convai>
<script src="https://unpkg.com/@elevenlabs/convai-widget-embed@0.27.0" async type="text/javascript"></script>
</body>
</html>`;


const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const clean = (value, max) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "");

async function orderWithItems(db, orderId) {
  const order = await db.prepare("SELECT * FROM orders WHERE order_id = ?").bind(orderId).first();
  if (!order) return null;
  const { results } = await db
    .prepare("SELECT p.name, i.qty, p.price FROM order_items i JOIN products p ON p.sku = i.sku WHERE i.order_id = ?")
    .bind(orderId)
    .all();
  return { order, items: results };
}

// --- Memoria entre conversaciones (Mem0) ------------------------------------------------------
// Qué recuerda Riley de una persona de una llamada a otra: que ya habló con el equipo de soporte
// y que cambió una dirección. Reglas:
//  - El identificador es la cuenta VERIFICADA. Sin verificación no se lee ni se escribe nada.
//  - El user_id lo pone este servidor, nunca el modelo.
//  - Se guardan frases escritas aquí (infer:false), sin teléfonos, pagos ni datos de salud.
//  - Si falta la clave (secreto MEM0_API_KEY) o Mem0 falla, todo sigue igual, solo que sin memoria.
const MEM0_URL = "https://api.mem0.ai";
const memoryUser = (account) => `novamart-${account}`;
async function mem0(env, method, path, body) {
  if (!env?.MEM0_API_KEY) return null;
  try {
    const response = await fetch(MEM0_URL + path, {
      method,
      headers: { Authorization: `Token ${env.MEM0_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
// Quita cualquier serie larga de cifras (teléfonos, tarjetas) antes de guardar.
// Siete cifras o más seguidas; las fechas se escriben con el mes en letra para que no caigan aquí.
const safeNote = (text) => clean(text, 240).replace(/(?:\d[\s.-]?){7,}/g, "[number removed] ");
const spokenDate = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
async function remember(env, account, note) {
  if (!account) return;
  await mem0(env, "POST", "/v3/memories/add/", { messages: [{ role: "user", content: safeNote(note) }], user_id: memoryUser(account), infer: false });
}
async function recall(env, account) {
  const found = await mem0(env, "POST", "/v3/memories/search/", {
    query: "earlier contact with NovaMart support: cases passed to a person, callbacks, booked calls, address changes",
    filters: { user_id: memoryUser(account) },
    top_k: 5,
  });
  const results = Array.isArray(found?.results) ? found.results : [];
  return results
    .filter((r) => typeof r.memory === "string")
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, 3)
    .map((r) => r.memory)
    .join(" ");
}

// Resumen en una frase del historial de pedidos de una cuenta, para que el agente lo tenga a mano.
// Si falla, devuelve vacío: el historial es un extra y no debe romper la verificación.
async function historyOf(db, account) {
  try {
    const { results } = await db
      .prepare(`SELECT o.order_id, o.status, o.delivery_in_days, o.placed_days_ago,
                  (SELECT group_concat(i.qty || ' × ' || p.name, ' and ') FROM order_items i JOIN products p ON p.sku = i.sku WHERE i.order_id = o.order_id) AS items
                FROM orders o WHERE o.account_number = ? ORDER BY o.placed_days_ago, o.order_id`)
      .bind(account)
      .all();
    if (!results.length) return "No orders on this account.";
    const month = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    const kind = results.length >= 5 ? "Regular customer" : results.length > 1 ? "Returning customer" : "First-time customer";
    const first = results[results.length - 1].placed_days_ago;
    const recent = results.slice(0, 4).map((o) =>
      `order ${o.order_id}, ${o.items}, ${o.status === "delivered" ? `delivered ${inDays(o.delivery_in_days)}` : `${o.status}, expected ${inDays(o.delivery_in_days)}`}`);
    return `${kind}: ${results.length} order${results.length > 1 ? "s" : ""} since ${month(first)}. Most recent first: ${recent.join("; ")}.`;
  } catch {
    return "";
  }
}

// Registro de atención. Nunca hace fallar la herramienta: si no se puede escribir, la llamada sigue.
async function logEvent(db, conversationId, kind, { account = null, order = null, detail = null } = {}) {
  const id = clean(conversationId, 80);
  if (!id) return;
  try {
    await db
      .prepare("INSERT INTO events (conversation_id, at, kind, account_number, order_id, detail) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, new Date().toISOString(), kind, account, order, detail)
      .run();
  } catch { /* el registro es secundario */ }
}

const routes = {
  "/api/lookup_order": async ({ order_id, conversation_id }, db) => {
    const id = clean(order_id, 10);
    if (!id) return json({ error: "order_id required" }, 400);
    const found = await orderWithItems(db, id);
    if (!found) {
      await logEvent(db, conversation_id, "order_not_found", { order: id });
      return json({ found: false, status: "not_found", order_id: id });
    }
    const { order, items } = found;
    await logEvent(db, conversation_id, "order_lookup", { account: order.account_number, order: id, detail: order.status });
    return json({
      found: true,
      order_id: order.order_id,
      status: order.status,
      items,
      // items_summary: versión en una línea para las tarjetas de la web (la rellena el sistema, no el modelo)
      items_summary: items.map((i) => `${i.qty} × ${i.name}`).join(", "),
      // En los pedidos entregados delivery_in_days es negativo: es el día en que se entregó.
      expected_delivery_date: inDays(order.delivery_in_days),
      order_date: inDays(-(order.placed_days_ago ?? 1)),
      shipping_address: order.shipping_address,
      fulfillment_center: order.fulfillment_center,
    });
  },

  // Devuelve 200 con success:false cuando no coincide, para que el flujo ramifique por el resultado.
  "/api/verify_identity": async ({ account_number, postcode, conversation_id }, db, env) => {
    const record = await db
      .prepare("SELECT customer_name, postcode FROM customers WHERE account_number = ?")
      .bind(clean(account_number, 12))
      .first();
    if (!record || record.postcode !== clean(postcode, 10)) {
      // No se guarda la cuenta intentada: un intento fallido no identifica a nadie.
      await logEvent(db, conversation_id, "verification_failed");
      return json({ success: false });
    }
    const account = clean(account_number, 12);
    await logEvent(db, conversation_id, "verified", { account, detail: record.customer_name });
    // El historial solo sale de aquí, es decir, solo después de verificar a la persona.
    const [history, memory] = await Promise.all([historyOf(db, account), recall(env, account)]);
    return json({ success: true, customer_name: record.customer_name, account_number: account, history, memory });
  },

  // Traspaso a una persona: deja un caso en el CRM ficticio. La cuenta la pone el sistema (variable
  // de la verificación), no el modelo; si viene vacía, el caso queda como "no verificado".
  "/api/create_support_case": async ({ conversation_id, account_number, reason, summary, contact_choice, phone_number }, db, env) => {
    const choice = clean(contact_choice, 20);
    const why = clean(reason, 120);
    const what = clean(summary, 600);
    if (!why || !what || (choice !== "callback" && choice !== "booked_call")) return json({ error: "reason, summary and contact_choice are required" }, 400);
    const digits = clean(phone_number, 30).replace(/\D/g, "");
    if (choice === "callback" && digits.length < 7) return json({ error: "a phone number is required for a callback" }, 400);
    const account = clean(account_number, 12);
    const customer = account ? await db.prepare("SELECT customer_name FROM customers WHERE account_number = ?").bind(account).first() : null;
    const masked = digits ? `${"•".repeat(Math.max(0, digits.length - 2))}${digits.slice(-2)}` : null;
    const done = await db
      .prepare(`INSERT INTO crm_cases (created_at, conversation_id, account_number, customer_name, verified, reason, summary, contact_choice, phone_masked)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(new Date().toISOString(), clean(conversation_id, 80) || null, customer ? account : null, customer?.customer_name ?? null, customer ? 1 : 0, why, what, choice, masked)
      .run();
    const caseId = `CS-${1000 + Number(done.meta.last_row_id)}`;
    // Solo se recuerda si la persona estaba verificada: sin eso no se sabe de quién es el recuerdo.
    if (customer) {
      await remember(env, account, `On ${spokenDate(Date.now())} they were passed to the support team about: ${why}. Case ${caseId}, ${
        choice === "callback" ? "a callback was requested" : "they were given the calendar to book a call"}.`);
    }
    await logEvent(db, conversation_id, "case_opened", { account: customer ? account : null, detail: `${caseId}, ${choice === "callback" ? "callback requested" : "call to be booked"}` });
    return json({ success: true, case_id: caseId, contact_choice: choice, next_step: choice === "callback" ? "The support team calls the caller back." : "The caller books a fifteen-minute call in the team calendar." });
  },

  // La persona pide que la olviden: borra todo lo recordado de la cuenta verificada. Mem0 lo deja en cola.
  "/api/forget_me": async ({ account_number, conversation_id }, db, env) => {
    const account = clean(account_number, 12);
    const customer = account ? await db.prepare("SELECT 1 FROM customers WHERE account_number = ?").bind(account).first() : null;
    if (!customer) return json({ success: false, reason: "not_verified" });
    if (!env?.MEM0_API_KEY) return json({ success: false, reason: "memory_not_configured" });
    const done = await mem0(env, "DELETE", `/v1/memories/?user_id=${encodeURIComponent(memoryUser(account))}`);
    await logEvent(db, conversation_id, "memory_forgotten", { account });
    return json(done ? { success: true, status: "The deletion has been started." } : { success: false, reason: "memory_service_failed" });
  },

  "/api/update_shipping_address": async ({ account_number, order_id, new_address, conversation_id }, db, env) => {
    const account = clean(account_number, 12);
    const id = clean(order_id, 10);
    const address = clean(new_address, 200);
    if (!account || !id || !address) return json({ error: "account_number, order_id, new_address required" }, 400);
    const customer = await db.prepare("SELECT 1 FROM customers WHERE account_number = ?").bind(account).first();
    if (!customer) return json({ success: false, error: "unknown_account" }, 404);
    const order = await db.prepare("SELECT status, shipping_address FROM orders WHERE order_id = ?").bind(id).first();
    if (!order) return json({ success: false, error: "order_not_found" }, 404);
    // Segunda comprobación en servidor: un pedido que ya salió no se puede cambiar, lo pida quien lo pida.
    if (order.status !== "processing") {
      await logEvent(db, conversation_id, "address_change_refused", { account, order: id, detail: order.status });
      return json({ success: false, error: "order_not_processing" }, 409);
    }
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("UPDATE orders SET shipping_address = ?, updated_at = ? WHERE order_id = ?").bind(address, now, id),
      db
        .prepare("INSERT INTO address_changes (order_id, account_number, old_address, new_address, changed_at) VALUES (?, ?, ?, ?, ?)")
        .bind(id, account, order.shipping_address, address, now),
    ]);
    await logEvent(db, conversation_id, "address_changed", { account, order: id });
    // Se recuerda el hecho, no la dirección: una dirección es un dato personal que no hace falta guardar aquí.
    await remember(env, account, `On ${spokenDate(now)} they changed the delivery address on order ${id} with the assistant.`);
    return json({ success: true, order_id: id, new_address: address, updated_at: now });
  },

  "/api/reset": async (_body, db) => {
    const original = {
      "12345": "742 Evergreen Terrace, Springfield", "67890": "1600 Pennsylvania Ave NW, Washington DC",
      "24680": "350 Fifth Avenue, New York, NY 10118", "13579": "350 Fifth Avenue, New York, NY 10118",
      "31415": "2001 N Clark St, Chicago, IL 60614", "27182": "2001 N Clark St, Chicago, IL 60614",
      "16180": "600 Congress Ave, Austin, TX 78701", "11235": "400 Pine St, Seattle, WA 98101",
      "80808": "400 Pine St, Seattle, WA 98101", "42424": "77 Massachusetts Ave, Cambridge, MA 02139",
    };
    await db.batch([
      ...Object.entries(original).map(([id, address]) =>
        db.prepare("UPDATE orders SET shipping_address = ?, updated_at = NULL WHERE order_id = ?").bind(address, id)),
      db.prepare("DELETE FROM address_changes"),
      db.prepare("DELETE FROM interactions"),
      db.prepare("DELETE FROM events"),
    ]);
    return json({ success: true });
  },
};

// ---- Historial de atención -------------------------------------------------------------------
// ElevenLabs firma el webhook: cabecera "ElevenLabs-Signature: t=<segundos>,v0=<hmac sha256 de `t.cuerpo`>".
async function signatureOk(header, raw, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=")));
  if (!parts.t || !parts.v0) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 1800) return false; // fuera de la ventana de 30 minutos
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${raw}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== parts.v0.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ parts.v0.charCodeAt(i);
  return diff === 0;
}

const dcValue = (results, key) => {
  const value = results?.[key]?.value;
  return value === null || value === undefined || value === "" ? null : String(value);
};

async function savePostCall(payload, db) {
  const data = payload?.data;
  if (payload?.type !== "post_call_transcription" || !data?.conversation_id) return json({ ignored: true });
  // Variables dinámicas tal como quedaron al final: lo que escribieron las herramientas durante la llamada.
  const dv = data.conversation_initiation_client_data?.dynamic_variables ?? {};
  const analysis = data.analysis ?? {};
  const verified = dv.auth_ok === true || dv.auth_ok === "true";
  const attempts = Number(dv.verify_attempts) || 0;

  // Todos los pedidos consultados, no solo el último: se buscan en las llamadas a lookup_order de la transcripción.
  const raw = JSON.stringify(data.transcript ?? []);
  const orders = new Set();
  for (const m of raw.matchAll(/lookup_order[^}]{0,120}?order_id[\\"\s:]+(\d{1,10})/g)) orders.add(m[1]);
  if (dv.looked_up_order_id) orders.add(String(dv.looked_up_order_id));
  const orderList = [...orders];

  // A quién se le apunta: la cuenta verificada; si no hubo verificación, la dueña del pedido consultado.
  let account = verified && dv.verified_account_number ? String(dv.verified_account_number) : null;
  let name = verified && dv.customer_name ? String(dv.customer_name) : null;
  if (!account && orderList.length) {
    const owner = await db
      .prepare("SELECT c.account_number, c.customer_name FROM orders o JOIN customers c ON c.account_number = o.account_number WHERE o.order_id = ?")
      .bind(orderList[orderList.length - 1])
      .first();
    if (owner) { account = owner.account_number; name = owner.customer_name; }
  }

  const changed = dv.updated_address ? String(dv.looked_up_order_id ?? "") : null;
  const events = [];
  for (const id of orderList) events.push(`Asked about order ${id}${id === String(dv.looked_up_order_id) && dv.order_status ? ` (${dv.order_status})` : ""}`);
  if (verified) events.push("Identity verified");
  else if (attempts >= 3) events.push("Locked out after three failed verification attempts");
  else if (attempts > 0) events.push(`${attempts} failed verification attempt${attempts > 1 ? "s" : ""}`);
  if (changed) events.push(`Changed the shipping address on order ${changed}`);
  const intent = dcValue(analysis.data_collection_results, "intent");
  const outcome = dcValue(analysis.data_collection_results, "call_outcome");
  if (!events.length) events.push(intent ? `Called about: ${intent.replace(/_/g, " ")}` : "Called, no account action");

  const started = data.metadata?.start_time_unix_secs;
  await db
    .prepare(`INSERT OR REPLACE INTO interactions
      (conversation_id, occurred_at, duration_secs, account_number, customer_name, verified, verify_attempts, intent, outcome,
       orders_consulted, last_order_status, address_changed_order, events, summary, branch_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(
      data.conversation_id,
      started ? new Date(started * 1000).toISOString() : new Date().toISOString(),
      data.metadata?.call_duration_secs ?? null,
      account, name, verified ? 1 : 0, attempts, intent, outcome,
      orderList.join(",") || null, dv.order_status ? String(dv.order_status) : null, changed,
      events.join(" · "), clean(analysis.transcript_summary, 600) || null, data.branch_id ?? data.metadata?.branch_id ?? null,
    )
    .run();
  return json({ saved: true });
}

const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function media(request, env, key) {
  if (!/^[a-z0-9-]+\.(mp4|jpg|vtt)$/.test(key)) return new Response("Not found", { status: 404 });
  const range = request.headers.get("range");
  let options = {};
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (m) options.range = m[1] === "" ? { suffix: Number(m[2]) } : m[2] === "" ? { offset: Number(m[1]) } : { offset: Number(m[1]), length: Number(m[2]) - Number(m[1]) + 1 };
  const object = request.method === "HEAD" ? await env.MEDIA.head(key) : await env.MEDIA.get(key, options);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "public, max-age=86400");
  headers.set("etag", object.httpEtag);
  if (request.method === "HEAD") { headers.set("content-length", String(object.size)); return new Response(null, { headers }); }
  if (m && object.range) {
    const start = object.range.offset ?? object.size - object.range.suffix;
    const length = object.range.length ?? object.size - start;
    headers.set("content-range", `bytes ${start}-${start + length - 1}/${object.size}`);
    headers.set("content-length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("content-length", String(object.size));
  return new Response(object.body, { headers });
}

async function stats(db) {
  const one = async (sql) => (await db.prepare(sql).first())?.n ?? 0;
  const [orders, customers, returning, cases, changes, calls] = await Promise.all([
    one("SELECT count(*) AS n FROM orders"),
    one("SELECT count(*) AS n FROM customers"),
    one("SELECT count(*) AS n FROM (SELECT account_number FROM orders GROUP BY account_number HAVING count(*) > 1)"),
    one("SELECT count(*) AS n FROM crm_cases"),
    one("SELECT count(*) AS n FROM address_changes"),
    one("SELECT count(DISTINCT conversation_id) AS n FROM events"),
  ]);
  return { orders, customers, returning, cases, changes, calls };
}

// CRM ficticio: los casos que el agente ha pasado a una persona.
async function crmPage(db) {
  const { results } = await db.prepare("SELECT * FROM crm_cases ORDER BY id DESC LIMIT 100").all();
  const open = results.filter((c) => c.status === "open").length;
  const row = (c) => `<tr><td><b>CS-${1000 + c.id}</b><br><span class="dim">${esc(c.created_at.replace("T", " ").slice(0, 16))} UTC</span></td>
    <td>${c.customer_name ? `${esc(c.customer_name)}<br><span class="dim">${esc(c.account_number)} · verified</span>` : '<span class="dim">Unknown caller · not verified</span>'}</td>
    <td><span class="tag ${c.contact_choice}">${c.contact_choice === "callback" ? "Callback" : "Booked call"}</span>${c.phone_masked ? `<br><span class="dim">${esc(c.phone_masked)}</span>` : ""}</td>
    <td><b>${esc(c.reason)}</b><br>${esc(c.summary)}</td><td><span class="tag">${esc(c.status)}</span></td></tr>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NovaMart CRM</title>
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" rel="stylesheet">
<style>
 body{margin:0;font:15px/1.5 Roboto,system-ui,sans-serif;color:#1a1a1a;background:#fff radial-gradient(circle,rgb(0 0 0/.085) .7px,transparent .8px) 0 0/24px 24px}
 main{max-width:1040px;margin:0 auto;padding:40px 16px 80px} h1{font-size:30px;font-weight:500;letter-spacing:-.02em;margin:0 0 6px}
 p{color:#666;margin:0 0 8px} a{color:inherit} .dim{color:#777;font-size:13px}
 .scroll{overflow-x:auto;background:#fff;border:1px solid #eaeaea;border-radius:20px;box-shadow:0 5px 18px rgb(0 0 0/.055);margin-top:20px}
 table{border-collapse:collapse;width:100%;min-width:760px} th,td{text-align:left;padding:12px 16px;border-bottom:1px solid #eaeaea;vertical-align:top}
 th{font-size:13px;color:#666;font-weight:500} tr:last-child td{border-bottom:0}
 .tag{display:inline-block;font-size:12px;font-weight:500;padding:2px 10px;border-radius:999px;background:#f1f1f1}
 .tag.callback{background:#e8f0ff;color:#1d4ed8} .tag.booked_call{background:#e9f7ee;color:#15803d}
</style></head><body><main>
<h1>Support cases</h1>
<p>Fictional CRM for the lab. Every time the assistant hands a caller to a person it logs a case here, with what the caller needs, so nobody has to ask again. Phone numbers are stored masked.</p>
<p><a href="/data">NovaMart data</a> · <a href="/">Support app</a> · ${open} open of ${results.length}</p>
<div class="scroll"><table><thead><tr><th>Case</th><th>Customer</th><th>Contact</th><th>What they need</th><th>Status</th></tr></thead><tbody>
${results.length ? results.map(row).join("") : '<tr><td colspan="5" class="dim">No cases yet</td></tr>'}
</tbody></table></div></main></body></html>`;
}

async function dataPage(db) {
  const [orders, customers, changes, products, timeline] = await Promise.all([
    db.prepare(`SELECT o.order_id, c.customer_name, o.status, o.delivery_in_days, o.placed_days_ago, o.shipping_address, o.updated_at,
                  (SELECT group_concat(i.qty || ' × ' || p.name, ', ') FROM order_items i JOIN products p ON p.sku = i.sku WHERE i.order_id = o.order_id) AS items,
                  (SELECT sum(i.qty * p.price) FROM order_items i JOIN products p ON p.sku = i.sku WHERE i.order_id = o.order_id) AS total
                FROM orders o JOIN customers c ON c.account_number = o.account_number ORDER BY o.placed_days_ago, o.order_id`).all(),
    // Cada cliente con su historial: cuántas veces ha comprado, cuánto y desde cuándo.
    db.prepare(`SELECT c.account_number, c.postcode, c.customer_name, c.email,
                  count(DISTINCT o.order_id) AS orders, max(o.placed_days_ago) AS first_ago, min(o.placed_days_ago) AS last_ago,
                  (SELECT sum(i.qty * p.price) FROM orders o2 JOIN order_items i ON i.order_id = o2.order_id JOIN products p ON p.sku = i.sku
                    WHERE o2.account_number = c.account_number) AS spent
                FROM customers c LEFT JOIN orders o ON o.account_number = c.account_number
                GROUP BY c.account_number ORDER BY orders DESC, c.account_number`).all(),
    db.prepare("SELECT order_id, account_number, old_address, new_address, changed_at FROM address_changes ORDER BY id DESC LIMIT 50").all(),
    db.prepare("SELECT name, category, price, best_for FROM products ORDER BY category, name").all(),
    db.prepare(`SELECT e.conversation_id, e.at, e.kind, e.account_number, e.order_id, e.detail, c.customer_name
                FROM events e LEFT JOIN customers c ON c.account_number = e.account_number
                WHERE e.conversation_id IN (SELECT conversation_id FROM events GROUP BY conversation_id ORDER BY max(id) DESC LIMIT 60)
                ORDER BY e.id`).all(),
  ]);
  // Una fila por conversación: quién, cuándo y qué hizo, en orden.
  const PHRASE = {
    order_lookup: (e) => `Asked about order ${e.order_id} (${e.detail})`,
    order_not_found: (e) => `Asked about order ${e.order_id}: not found`,
    verified: () => "Identity verified",
    verification_failed: () => "Verification failed",
    address_changed: (e) => `Changed the shipping address on order ${e.order_id}`,
    memory_forgotten: () => "Asked to be forgotten: stored memories deleted",
    case_opened: (e) => `Handed to a person: case ${e.detail}`,
    address_change_refused: (e) => `Address change refused on order ${e.order_id} (${e.detail})`,
  };
  const calls = new Map();
  for (const e of timeline.results) {
    const call = calls.get(e.conversation_id) ?? { at: e.at, name: null, account: null, verified: false, what: [] };
    if (e.kind === "verified") { call.verified = true; call.name = e.customer_name; call.account = e.account_number; }
    // Sin verificación, la llamada se apunta a la cuenta dueña del pedido consultado.
    if (!call.verified && e.account_number && !call.account) { call.name = e.customer_name; call.account = e.account_number; }
    const phrase = PHRASE[e.kind]?.(e);
    if (phrase && call.what[call.what.length - 1] !== phrase) call.what.push(phrase);
    calls.set(e.conversation_id, call);
  }
  const callRows = [...calls.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
  const table = (head, rows) =>
    `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${
      rows.length ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${head.length}" class="none">Nothing yet</td></tr>`
    }</tbody></table></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>NovaMart Data</title>
<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" rel="stylesheet">
<style>
 body{margin:0;font:15px/1.5 Roboto,system-ui,sans-serif;color:#1a1a1a;background:#fff radial-gradient(circle,rgb(0 0 0/.085) .7px,transparent .8px) 0 0/24px 24px}
 main{max-width:1040px;margin:0 auto;padding:40px 16px 80px}
 h1{font-size:30px;font-weight:500;letter-spacing:-.02em;margin:0 0 6px} h2{font-size:17px;font-weight:500;margin:36px 0 12px}
 p{color:#666;margin:0 0 8px} a{color:inherit}
 .scroll{overflow-x:auto;background:#fff;border:1px solid #eaeaea;border-radius:20px;box-shadow:0 5px 18px rgb(0 0 0/.055)}
 table{border-collapse:collapse;width:100%;min-width:640px} th,td{text-align:left;padding:11px 16px;border-bottom:1px solid #eaeaea;vertical-align:top}
 th{font-size:13px;color:#666;font-weight:500} tr:last-child td{border-bottom:0} .none{color:#666}
 button{font:500 14px Roboto,sans-serif;padding:10px 18px;border-radius:999px;border:1px solid rgb(0 0 0/.1);background:#eeefed;cursor:pointer}
</style></head><body><main>
<h1>NovaMart data</h1>
<p>Fictional customers, orders and catalog behind the support agent. Test accounts and postcodes are shown on purpose.</p>
<p><a href="/">Support app</a> · <a href="/crm">Support cases (CRM)</a> · <a href="/api/catalog">Catalog JSON</a> · <button onclick="fetch('/api/reset',{method:'POST'}).then(()=>location.reload())">Reset addresses</button></p>
<h2>Customer support timeline</h2>
<p>One row per conversation, newest first. The server writes each step as it happens, so a call that is cut off still leaves its trace. A call with no verification is filed under the account that owns the order, marked as not verified.</p>
${table(["When (UTC)", "Customer", "Verified", "What happened"], callRows.map((c) => [
  c.at.replace("T", " ").slice(0, 16), c.name ? `${c.name} (${c.account})` : "Unknown caller", c.verified ? "yes" : "no", c.what.join(" → ")]))}
<h2>Address changes made by the agent</h2>
${table(["When (UTC)", "Order", "Account", "From", "To"], changes.results.map((c) => [c.changed_at.replace("T", " ").slice(0, 19), c.order_id, c.account_number, c.old_address, c.new_address]))}
<h2>Customers and their order history (test credentials)</h2>
<p>Most ordered first. A returning customer has ordered more than once.</p>
${table(["Account", "Postcode", "Name", "Orders", "Spent", "First order", "Last order", "Kind"], customers.results.map((c) => [
  c.account_number, c.postcode, c.customer_name, c.orders, "$" + Math.round(c.spent ?? 0), c.orders ? inDays(-c.first_ago) : "", c.orders ? inDays(-c.last_ago) : "",
  c.orders >= 5 ? "Regular" : c.orders > 1 ? "Returning" : "First order"]))}
<h2>Orders</h2>
<p>Newest first.</p>
${table(["Placed", "Order", "Customer", "Status", "Items", "Total", "Delivery", "Shipping address"], orders.results.map((o) => [
  inDays(-o.placed_days_ago), o.order_id, o.customer_name, o.status, o.items, "$" + Math.round(o.total ?? 0),
  (o.status === "delivered" ? "delivered " : "expected ") + inDays(o.delivery_in_days), o.shipping_address]))}
<h2>Catalog</h2>
${table(["Product", "Category", "Price", "Best for"], products.results.map((p) => [p.name, p.category, "$" + p.price, p.best_for]))}
</main></body></html>`;
}

// ---- Tienda ficticia --------------------------------------------------------------------------
// GET /store muestra la tienda con el widget de ElevenLabs; /store?widget=off la muestra sin él,
// para enseñar solo la web de soporte propia.
const STORE_ICON = {
  "Nova Headphones X1": "headphones", "Nova Buds Go": "headphones", "Nova Smart Speaker Mini": "speaker",
  "Nova Smart Speaker Max": "speaker", "Nova Tab 10": "tablet", "Nova Brew Pro": "coffee", "Nova Air Fryer 5": "utensils",
  "Nova Clean Bot S2": "fan", "Nova Pure Air 300": "wind", "Nova Blend 900": "utensils",
};

const STORE_CSS = `
 :root{--ink:#1a1a1a;--muted:#666;--paper:#fff;--surface:#f7f7f5;--line:#eaeaea;--control:#eeefed;--ease:cubic-bezier(.22,.61,.36,1)}
 *{box-sizing:border-box} html{scroll-behavior:smooth}
 body{margin:0;color:var(--ink);font:16px/1.55 Roboto,system-ui,sans-serif;-webkit-font-smoothing:antialiased;
   background:var(--paper) radial-gradient(circle,rgb(0 0 0/.085) .7px,transparent .8px) 0 0/24px 24px}
 a{color:inherit;text-decoration:none}
 .wrap{max-width:1080px;margin:0 auto;padding:0 16px}
 header{position:sticky;top:0;z-index:5;background:rgb(255 255 255/.82);backdrop-filter:blur(18px);border-bottom:1px solid var(--line)}
 header .wrap{height:68px;display:flex;align-items:center;justify-content:space-between;gap:16px}
 .brand{font-size:20px;font-weight:700;letter-spacing:-.02em}
 nav{display:flex;gap:6px;flex-wrap:wrap}
 nav a,.btn{display:inline-flex;align-items:center;min-height:40px;padding:8px 16px;border-radius:999px;font-size:14px;font-weight:500;
   border:1px solid transparent;transition:background .2s var(--ease),transform .2s var(--ease)}
 nav a:hover{background:var(--surface)}
 .btn{background:var(--control);border-color:rgb(0 0 0/.065);min-height:48px;padding:12px 22px;font-size:15px}
 .btn:hover{background:#e9e9e7;transform:translateY(-1px)} .btn.ghost{background:rgb(248 248 249/.88)}
 a:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
 .hero{padding:72px 0 40px;max-width:720px}
 .kicker{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
 h1{font-size:clamp(38px,7vw,64px);line-height:1.04;letter-spacing:-.03em;font-weight:500;margin:14px 0 18px}
 .hero p{color:var(--muted);font-size:18px;max-width:560px;margin:0 0 28px}
 .cta{display:flex;flex-wrap:wrap;gap:12px}
 section{padding:36px 0}
 .section-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:18px}
 h2{font-size:26px;font-weight:500;letter-spacing:-.02em;margin:0} .section-head span{color:var(--muted);font-size:14px}
 .grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}
 .product{background:var(--paper);border:1px solid var(--line);border-radius:28px;overflow:hidden;box-shadow:0 5px 18px rgb(0 0 0/.055);
   transition:transform .3s var(--ease),box-shadow .3s var(--ease)}
 .product:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgb(0 0 0/.08)}
 .visual{position:relative;display:grid;place-items:center;height:190px;background:linear-gradient(160deg,#f7f7f5,#ececea)}
 .visual img{opacity:.8}
 .tag{position:absolute;left:14px;top:14px;font-size:12px;font-weight:500;padding:4px 10px;border-radius:999px;background:rgb(255 255 255/.85);border:1px solid var(--line)}
 .info{padding:20px 22px 22px} h3{font-size:19px;font-weight:500;margin:0 0 2px;letter-spacing:-.01em}
 .price{font-size:26px;font-weight:500;letter-spacing:-.02em;margin:0 0 8px} .price span{font-size:14px;color:var(--muted);font-weight:400}
 .summary{color:var(--muted);font-size:15px;margin:0 0 12px} .ship{font-size:13px;margin:0;padding-top:12px;border-top:1px solid var(--line)}
 .help{background:var(--paper);border:1px solid var(--line);border-radius:28px;padding:32px;box-shadow:0 5px 18px rgb(0 0 0/.055);display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
 .help h3{font-size:18px} .help p{color:var(--muted);font-size:15px;margin:6px 0 16px}
 .facts{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));margin-top:24px}
 .facts div{border-top:1px solid var(--line);padding-top:12px;font-size:14px} .facts strong{display:block;font-weight:500}
 .facts span{color:var(--muted)}
 footer{color:var(--muted);font-size:13px;padding:40px 0 120px;border-top:1px solid var(--line);margin-top:40px}
 @media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
 @media (max-width:560px){nav a:not(.keep){display:none}.hero{padding-top:44px}}
`;

async function storePage(db, widgetOn) {
  const { results } = await db.prepare("SELECT name, category, price, summary, best_for FROM products ORDER BY category, price DESC").all();
  const card = (p) =>
    '<article class="product"><div class="visual"><img src="https://unpkg.com/lucide-static@0.460.0/icons/' +
    (STORE_ICON[p.name] ?? "package") + '.svg" alt="" width="72" height="72"><span class="tag">' + esc(p.best_for) +
    '</span></div><div class="info"><h3>' + esc(p.name) + '</h3><p class="price">$' + esc(p.price) +
    '<span>.00</span></p><p class="summary">' + esc(p.summary) + '</p><p class="ship">' +
    (p.price >= 50 ? "Free standard shipping" : "$5.99 standard shipping") + "</p></div></article>";
  const section = (title, id) => {
    const items = results.filter((p) => p.category === title);
    return '<section id="' + id + '"><div class="section-head"><h2>' + title + "</h2><span>" + items.length +
      ' products</span></div><div class="grid">' + items.map(card).join("") + "</div></section>";
  };
  const onPage = widgetOn
    ? "Use the button in the corner of this page to talk to Riley without leaving the store."
    : "The on-page assistant is switched off in this view.";
  const toggle = widgetOn
    ? '<a class="btn ghost" href="/store?widget=off">Hide the on-page assistant</a>'
    : '<a class="btn ghost" href="/store">Show the on-page assistant</a>';
  const widget = widgetOn
    ? '<elevenlabs-convai agent-id="agent_5401m7q0z2tyf5pb4m59ceh7a44v" action-text="Talk to Riley" start-call-text="Call NovaMart support"></elevenlabs-convai>' +
      '<script src="https://unpkg.com/@elevenlabs/convai-widget-embed@0.27.0" async type="text/javascript"></script>'
    : "";
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>NovaMart</title>",
    '<meta name="description" content="NovaMart: electronics and home goods. Fictional store for a voice agent demo.">',
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap" rel="stylesheet">',
    "<style>" + STORE_CSS + "</style></head><body>",
    '<header><div class="wrap"><a class="brand" href="/store">NovaMart</a>',
    '<nav><a href="#electronics">Electronics</a><a href="#home-goods">Home goods</a><a href="#help">Help</a><a class="keep" href="/">Support desk</a></nav></div></header>',
    '<main class="wrap"><div class="hero"><span class="kicker">Electronics · Home goods</span>',
    "<h1>Good things for the house, without the fuss.</h1>",
    "<p>Ten products we would actually keep at home. Free standard shipping from fifty dollars, thirty days to change your mind.</p>",
    '<div class="cta"><a class="btn" href="#electronics">Shop the range</a><a class="btn ghost" href="/">Talk to Riley, our assistant</a></div></div>',
    section("Electronics", "electronics"),
    section("Home goods", "home-goods"),
    '<section id="help"><div class="section-head"><h2>Need a hand?</h2><span>Riley is an AI assistant</span></div><div class="help">',
    "<div><h3>Ask right here</h3><p>" + onPage + "</p>" + toggle + "</div>",
    "<div><h3>Open the support desk</h3><p>A full page for orders, returns, repairs and address changes, with what Riley finds shown on screen.</p>",
    '<a class="btn" href="/">Open support desk</a></div></div>',
    '<div class="facts"><div><strong>Shipping</strong><span>Standard three to five business days. Express in two.</span></div>',
    "<div><strong>Returns</strong><span>Thirty days from delivery, with your order number.</span></div>",
    "<div><strong>Warranty</strong><span>One year on every NovaMart product.</span></div>",
    "<div><strong>Support hours</strong><span>People: Monday to Friday, nine to six Eastern.</span></div></div></section></main>",
    '<footer><div class="wrap">Training demo for the ElevenAgents partner lab. NovaMart, its products, prices, orders and customers are fictional. Nothing here can be bought.</div></footer>',
    widget,
    "</body></html>",
  ].join("\n");
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    // La web propia (web) se sirve como recursos estáticos en "/". El widget queda en /widget.
    if (request.method === "GET" && path === "/widget")
      return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8" } });
    if (request.method === "GET" && path === "/store")
      return new Response(await storePage(env.DB, new URL(request.url).searchParams.get("widget") !== "off"), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    // Versión en español: la misma web, que decide el idioma por la ruta.
    if (request.method === "GET" && (path === "/es" || path === "/es/"))
      return env.ASSETS.fetch(new Request(new URL("/", request.url), request));
    // Vídeo de la demo desde R2, con peticiones por rangos para poder saltar dentro del vídeo.
    if ((request.method === "GET" || request.method === "HEAD") && path.startsWith("/media/")) return media(request, env, path.slice(7));
    // Cifras en vivo para la portada: pedidos, clientes, casos y cambios hechos por el agente.
    if (request.method === "GET" && path === "/api/stats") return json(await stats(env.DB));
    if (request.method === "GET" && path === "/crm")
      return new Response(await crmPage(env.DB), { headers: { "content-type": "text/html; charset=utf-8" } });
    if (request.method === "GET" && path === "/data")
      return new Response(await dataPage(env.DB), { headers: { "content-type": "text/html; charset=utf-8" } });
    if (request.method === "GET" && path === "/api/catalog") {
      const { results } = await env.DB.prepare("SELECT sku, name, category, price, summary, best_for FROM products ORDER BY category, name").all();
      return json({ products: results });
    }
    if (request.method === "POST" && path === "/api/post_call") {
      const raw = await request.text();
      if (!(await signatureOk(request.headers.get("ElevenLabs-Signature"), raw, env.ELEVENLABS_WEBHOOK_SECRET)))
        return json({ error: "bad_signature" }, 401);
      let payload = null;
      try { payload = JSON.parse(raw); } catch { return json({ error: "bad_json" }, 400); }
      return savePostCall(payload, env.DB);
    }
    const handler = routes[path];
    if (!handler) return json({ error: "not_found" }, 404);
    if (request.method !== "POST") return json({ error: "use POST" }, 405);
    let body = {};
    try { body = await request.json(); } catch { /* cuerpo vacío o no JSON */ }
    return handler(body || {}, env.DB, env);
  },
};
