# NOVA AI

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and put your NEW Groq key in it (never share it or commit it).
3. Run `node server.js` and open http://localhost:3000

The key lives only in `.env` on the server. The browser talks to `/api/chat`, and the server calls Groq.
If replies fail with a model error, set GROQ_MODEL to a current model name from console.groq.com.
