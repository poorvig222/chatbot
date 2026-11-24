// NOVA AI server: serves the UI and proxies chat to Groq. The API key stays here.
const http = require("http"), fs = require("fs"), path = require("path");

// Minimal .env loader (no dependencies)
try {
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const PORT = process.env.PORT || 3000;
const BASE = (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const SYSTEM = "You are NOVA AI, a helpful, accurate and concise assistant. Use the earlier messages in the conversation to understand follow-up questions. If you are unsure, say so instead of guessing.";
const MAX_MESSAGES = 40, MAX_CHARS = 8000, WINDOW_MS = 60_000, MAX_REQ = 20;

const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  list.push(now); hits.set(ip, list);
  return list.length > MAX_REQ;
}
const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > 1e6) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function validate(body) {
  let data; try { data = JSON.parse(body); } catch { return { error: "Invalid request." }; }
  const msgs = data && data.messages;
  if (!Array.isArray(msgs) || msgs.length === 0) return { error: "Please enter a message." };
  const clean = [];
  for (const m of msgs.slice(-MAX_MESSAGES)) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") return { error: "Invalid message format." };
    const content = m.content.trim().slice(0, MAX_CHARS);
    if (content) clean.push({ role: m.role, content });
  }
  if (!clean.length || clean[clean.length - 1].role !== "user") return { error: "Please enter a message." };
  return { messages: clean };
}

async function chat(req, res) {
  if (!process.env.GROQ_API_KEY) return send(res, 500, { error: "The server has no GROQ_API_KEY set. Add it to the .env file and restart." });
  if (limited((req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress)) return send(res, 429, { error: "You’re sending messages too quickly. Wait a moment and try again." });
  let body; try { body = await readBody(req); } catch { return send(res, 413, { error: "That message is too large." }); }
  const v = validate(body);
  if (v.error) return send(res, 400, { error: v.error });
  let up;
  try {
    up = await fetch(BASE + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + process.env.GROQ_API_KEY },
      body: JSON.stringify({ model: MODEL, messages: [{ role: "system", content: SYSTEM }, ...v.messages] }),
      signal: AbortSignal.timeout(60_000)
    });
  } catch (e) {
    return send(res, 504, { error: e.name === "TimeoutError" ? "The AI took too long to respond. Please try again." : "Couldn’t reach the AI service. Check the server’s internet connection." });
  }
  if (!up.ok) {
    console.error("Upstream error", up.status);
    const msg = up.status === 401 || up.status === 403 ? "The AI service rejected the server’s API key. Check GROQ_API_KEY."
      : up.status === 429 ? "The AI service is busy or over its rate limit. Try again shortly."
      : up.status === 404 || up.status === 400 ? "The AI service didn’t accept the request. Check GROQ_MODEL."
      : "The AI service had a problem. Please try again.";
    return send(res, 502, { error: msg });
  }
  let data; try { data = await up.json(); } catch { return send(res, 502, { error: "The AI service sent an unreadable response." }); }
  const reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!reply || !reply.trim()) return send(res, 502, { error: "The AI returned an empty response. Please try again." });
  send(res, 200, { reply });
}

http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (req.method === "POST" && url === "/api/chat") return chat(req, res);
  if (req.method === "GET" && (url === "/" || url === "/index.html")) {
    return fs.readFile(path.join(__dirname, "public", "index.html"), (e, buf) => {
      if (e) return send(res, 500, { error: "UI file missing." });
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff" });
      res.end(buf);
    });
  }
  send(res, 404, { error: "Not found." });
}).listen(PORT, () => {
  console.log("NOVA AI running at http://localhost:" + PORT + "  (model: " + MODEL + ")");
  if (!process.env.GROQ_API_KEY) console.warn("Warning: GROQ_API_KEY is not set. Chat will return an error until you add it to .env");
});
