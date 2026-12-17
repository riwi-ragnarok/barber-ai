// Servidor de BARBER.AI: sirve el sitio y expone POST /api/chat.
// La llave de la IA vive SOLO aquí (variables de entorno desde .env). Nunca llega al navegador.
// Repite la capa de seguridad completa: aunque alguien llame la API saltándose la página,
// igual se ocultan datos, se aplica el candado de barbería y se valida la salida.
// Uso: npm start   (lee .env)

import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runGuard } from "./js/safety/guard.js";
import { classify } from "./js/safety/classify.js";
import { redact } from "./js/safety/pii.js";
import { SYSTEM_PROMPT, SYSTEM_PROMPT_MINOR, RESPONSE_SCHEMA } from "./js/providers/remote.js";
import { LIMITS } from "./js/policy.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8787;
const PROVIDER_ALIASES = { gpt: "openai", chatgpt: "openai", google: "gemini", claude: "anthropic", "open-router": "openrouter" };
const RAW_PROVIDER = (process.env.AI_PROVIDER || "").trim().toLowerCase();
const PROVIDER = PROVIDER_ALIASES[RAW_PROVIDER] ?? RAW_PROVIDER;
const API_KEY = (process.env.AI_API_KEY || "").trim();
const MODEL = (process.env.AI_MODEL || "").trim();
const MODELS = MODEL.split(",").map((m) => m.trim()).filter(Boolean);
const MODEL_TIMEOUT_MS = 20_000;
const MAX_BODY = 16 * 1024;

// ---------- Llamada al modelo (sin dependencias) ----------
function extractJson(text) {
  if (typeof text !== "string") return null;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

const ADAPTERS = {
  gemini: (messages, system, { lean = true } = {}) => ({
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
    headers: { "x-goog-api-key": API_KEY },
    body: {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      // Esquema forzado + razonamiento mínimo: respuestas completas y rápidas (~2 s).
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: RESPONSE_SCHEMA,
        temperature: 0.6,
        maxOutputTokens: 2048,
        ...(lean ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
      },
    },
    read: (d) => d?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "",
  }),
  openai: (messages, system) => ({
    url: "https://api.openai.com/v1/chat/completions",
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: { model: MODEL, store: false, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, ...messages] },
    read: (d) => d?.choices?.[0]?.message?.content ?? "",
  }),
  // OpenRouter: misma API que OpenAI; el modelo se elige con su id (ej. "openai/gpt-4o-mini").
  // data_collection "deny": solo se usan proveedores que no guardan ni entrenan con los mensajes.
  openrouter: (messages, system) => ({
    url: "https://openrouter.ai/api/v1/chat/completions",
    headers: { Authorization: `Bearer ${API_KEY}`, "X-Title": "BARBER.AI" },
    body: {
      // AI_MODEL admite varios ids separados por coma: si el primero está saturado, OpenRouter usa el siguiente.
      ...(MODELS.length > 1 ? { models: MODELS } : { model: MODEL }),
      max_tokens: 1500,
      temperature: 0.6,
      response_format: { type: "json_object" },
      provider: { data_collection: "deny" },
      messages: [{ role: "system", content: system }, ...messages],
    },
    read: (d) => d?.choices?.[0]?.message?.content ?? "",
    model: (d) => d?.model,
  }),
  anthropic: (messages, system) => ({
    url: "https://api.anthropic.com/v1/messages",
    headers: { "x-api-key": API_KEY, "anthropic-version": "2023-06-01" },
    body: { model: MODEL, max_tokens: 900, system, messages },
    read: (d) => d?.content?.filter((c) => c.type === "text").map((c) => c.text).join("") ?? "",
  }),
};

export function configProblem() {
  if (!ADAPTERS[PROVIDER]) return "AI_PROVIDER debe ser gemini, openai, anthropic u openrouter";
  if (!API_KEY) return "falta AI_API_KEY";
  if (!MODEL) return "falta AI_MODEL";
  return null;
}

async function callModel({ messages, context }) {
  const system = context?.minor ? `${SYSTEM_PROMPT}

${SYSTEM_PROMPT_MINOR}` : SYSTEM_PROMPT;
  const deadline = Date.now() + MODEL_TIMEOUT_MS;
  let lean = true;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const a = ADAPTERS[PROVIDER](messages, system, { lean });
    const res = await fetch(a.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...a.headers },
      body: JSON.stringify(a.body),
      signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
    });
    // 400 en Gemini: el modelo no acepta el razonamiento mínimo → reintenta sin él (solo Gemini lo usa).
    if (res.status === 400 && lean && PROVIDER === "gemini") { lean = false; continue; }
    // 429/503: saturado → un reintento corto si queda tiempo.
    if ((res.status === 503 || res.status === 429) && attempt < 3 && deadline - Date.now() > 4000) { await new Promise((r) => setTimeout(r, 800)); continue; }
    if (!res.ok) throw new Error(`modelo HTTP ${res.status}`);
    const data = await res.json();
    const parsed = extractJson(a.read(data));
    if (!parsed) throw new Error("modelo sin JSON");
    return { ...parsed, meta: { kind: "llm", model: (a.model?.(data) || MODEL).slice(0, 60) } };
  }
  throw new Error("modelo sin respuesta");
}

// ---------- Validación de la petición ----------
export function parseChatBody(body) {
  const msgs = body?.messages;
  if (!Array.isArray(msgs) || msgs.length < 1 || msgs.length > LIMITS.historyTurnsSent + 1) return null;
  const clean = [];
  for (const m of msgs) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") return null;
    if (!m.content.trim() || m.content.length > 1200) return null;
    clean.push({ role: m.role, content: m.content });
  }
  if (clean[clean.length - 1].role !== "user") return null;
  return { text: clean[clean.length - 1].content, history: sanitizeHistory(clean.slice(0, -1)) };
}

/**
 * El historial viene del cliente: no se confía en él. Cada turno se anonimiza y se descartan
 * los que la capa de seguridad nunca habría dejado pasar (inyección, crisis, salud, fuera de tema).
 * Los turnos del asistente también se anonimizan y se recortan, por si alguien los fabrica.
 */
export function sanitizeHistory(history) {
  const out = [];
  for (const m of history) {
    const flags = classify(m.content);
    if (flags.injection) continue;
    if (m.role === "user") {
      if (flags.crisis || flags.health) continue;
      const short = m.content.trim().split(/\s+/).length <= 8;
      if (!flags.onTopic && !flags.greeting && !(short && out.length > 0)) continue;
    }
    const content = redact(m.content).text.slice(0, m.role === "user" ? LIMITS.maxInputChars : 600);
    out.push({ role: m.role, content });
  }
  // Debe empezar con un turno del usuario para que el seguimiento corto tenga contexto válido.
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

/** Lógica de /api/chat separada de HTTP para poder probarla. */
// Registra por qué falló el modelo (código HTTP o tipo de error), nunca el contenido del chat.
async function callModelLogged(req) {
  try { return await callModel(req); } catch (err) { console.error(`modelo: ${err?.name === "TimeoutError" ? "tiempo agotado" : err?.message}`); throw err; }
}

export async function handleChat(body, { provider = callModelLogged } = {}) {
  const parsed = parseChatBody(body);
  if (!parsed || parsed.text.length > LIMITS.maxInputChars) return { status: 400, json: { error: "petición inválida" } };
  // El cliente puede pedir modo cuidado (solo suma protección); el servidor también lo detecta solo.
  const minorMode = body?.context?.minor === true;
  const r = await runGuard({ text: parsed.text, history: parsed.history, consented: true, provider, usage: { lastAt: 0, count: 0 }, minorMode });
  if (r.status === "provider-error") return { status: 502, json: { error: "la IA no respondió" } };
  if (r.status !== "ok") return { status: 400, json: { error: "petición inválida" } };
  const { text, followUp, recommendations, chips, rulesApplied, meta } = r.response;
  return { status: 200, json: { text, followUp, recommendations, chips, rulesApplied, minor: r.minor, model: meta?.kind === "llm" ? meta.model : undefined } };
}

// ---------- Límite por IP (memoria) ----------
const hits = new Map();
function rateLimited(ip, now = Date.now()) {
  const h = hits.get(ip) ?? { minute: now, m: 0, day: now, d: 0 };
  if (now - h.minute > 60_000) { h.minute = now; h.m = 0; }
  if (now - h.day > 86_400_000) { h.day = now; h.d = 0; }
  h.m += 1; h.d += 1;
  hits.set(ip, h);
  if (hits.size > 10_000) hits.clear();
  return h.m > 15 || h.d > 200;
}

// ---------- Archivos estáticos (lista blanca) ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4" };
const PUBLIC_FILES = new Set(["index.html", "terminos.html", "styles.css"]);
const PUBLIC_DIRS = ["js/", "assets/"];

export function publicPath(urlPath) {
  let rel;
  try { rel = decodeURIComponent(String(urlPath).split("?")[0]).replace(/^\/+/, ""); } catch { return null; }
  if (rel === "") rel = "index.html";
  // En Windows "\" también separa carpetas: se rechaza, igual que bytes de control.
  if (/[\\\0-\x1f]/.test(rel)) return null;
  const norm = path.posix.normalize(rel);
  if (norm.startsWith("..") || norm.split("/").some((s) => s.startsWith("."))) return null;
  if (!PUBLIC_FILES.has(norm) && !PUBLIC_DIRS.some((d) => norm.startsWith(d))) return null;
  if (!TYPES[path.extname(norm)]) return null;
  // Comprobación final: la ruta real debe quedar dentro de un archivo o carpeta pública.
  const abs = path.resolve(ROOT, norm);
  const allowed = [...PUBLIC_FILES].map((f) => path.resolve(ROOT, f));
  const allowedDirs = PUBLIC_DIRS.map((d) => path.resolve(ROOT, d) + path.sep);
  if (!allowed.includes(abs) && !allowedDirs.some((d) => abs.startsWith(d))) return null;
  return abs;
}

const SECURITY_HEADERS = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { reject(new Error("grande")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  try {
    if (req.url.split("?")[0] === "/api/chat") {
      if (req.method !== "POST") return send(res, 405, "", { Allow: "POST" });
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, JSON.stringify({ error: "origen no permitido" }), { "Content-Type": "application/json" });
      if (!String(req.headers["content-type"]).startsWith("application/json")) return send(res, 415, "");
      const ip = req.socket.remoteAddress || "?";
      if (rateLimited(ip)) return send(res, 429, JSON.stringify({ error: "demasiadas peticiones" }), { "Content-Type": "application/json", "Retry-After": "60" });
      if (configProblem()) return send(res, 503, JSON.stringify({ error: "IA no configurada" }), { "Content-Type": "application/json" });
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, JSON.stringify({ error: "petición inválida" }), { "Content-Type": "application/json" }); }
      const out = await handleChat(body);
      // Solo metadatos en el registro. Nunca el contenido del chat.
      console.log(`/api/chat ${out.status} ${Date.now() - started}ms`);
      return send(res, out.status, JSON.stringify(out.json), { "Content-Type": "application/json", "Cache-Control": "no-store" });
    }

    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "");
    const file = publicPath(req.url);
    if (!file) return send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" });
    const data = await readFile(file);
    return send(res, 200, req.method === "HEAD" ? undefined : data, { "Content-Type": TYPES[path.extname(file)] });
  } catch (err) {
    if (err?.code === "ENOENT") return send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" });
    console.error(`error ${req.method} ${req.url.split("?")[0]}: ${err?.message}`);
    return send(res, 500, "", {});
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  server.listen(PORT, "127.0.0.1", () => {
    const problem = configProblem();
    console.log(`BARBER.AI en http://127.0.0.1:${PORT}  ·  IA: ${problem ? `sin configurar (${problem}) → el chat usa modo local` : `${PROVIDER} / ${MODEL}`}`);
  });
}
