# NOVA AI

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and put your NEW Groq key in it (never share it or commit it).
3. Run `node server.js` and open http://localhost:3000

The key lives only in `.env` on the server. The browser talks to `/api/chat`, and the server calls Groq.
If replies fail with a model error, set GROQ_MODEL to a current model name from console.groq.com.

## Deploy on Render

1. Create a Groq API key at https://console.groq.com/keys. Keep it private.
2. In the Render dashboard, create a **Web Service** and connect the `poorvig222/chatbot` GitHub repository.
3. Use branch `main`, build command `npm install`, and start command `npm start`.
4. In the service's **Environment** settings, add `GROQ_API_KEY` with your Groq key. Optionally add `GROQ_MODEL` if you want to use a different model.
5. Deploy the service and open its `onrender.com` URL.

Do not commit `.env` or paste an API key into source code, GitHub, or chat. Render supplies `PORT` automatically.
