# Ludo Kalesh

Classic 2–4 player Ludo with real-time multiplayer rooms and custom meme/GIF + ≤5s audio reactions that fire on every player's screen when an action happens.

## Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Framer Motion, Socket.IO Client
- **Backend**: Node.js, Express, Socket.IO, MongoDB Atlas + GridFS (`troll_media` bucket)
- **Game Engine**: Pure TypeScript in `src/engine/` (shared directly by both client and authoritative server)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   npm --prefix server install
   ```
2. Copy `.env.example` to `server/.env` and fill in your MongoDB Atlas URI:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
   MONGODB_DB_NAME=ludo_kalesh
   PORT=4000
   CLIENT_ORIGIN=http://localhost:5173
   ```
3. Run the backend and frontend:
   ```bash
   npm run dev:server
   npm run dev
   ```

## Deployment

### 1. Backend on Render (WebSocket + MongoDB GridFS)
This repo includes `render.yaml`.
1. In **MongoDB Atlas → Network Access**, allow Render's outbound IPs (or `0.0.0.0/0` for easy testing).
2. Go to [Render](https://render.com) → **New → Web Service** (or **Blueprint**) and connect this GitHub repo.
   - **Root Directory**: leave blank (repo root — the server imports `src/engine/` directly).
   - **Build Command**: `npm --prefix server install`
   - **Start Command**: `npm --prefix server run start`
   - **Health Check Path**: `/api/health`
3. Set Environment Variables on Render:
   - `MONGODB_URI` = your Atlas connection string
   - `MONGODB_DB_NAME` = `ludo_kalesh`
   - `CLIENT_ORIGIN` = your frontend URL (e.g. `https://ludo-troll.vercel.app`) — comma-separated if multiple
4. Copy the deployed backend URL (e.g. `https://ludo-kalesh-server.onrender.com`).

### 2. Frontend on Vercel (or Cloudflare Pages)
This repo includes `vercel.json` for SPA routing.
1. Go to [Vercel](https://vercel.com) → **Add New Project** → import this GitHub repo.
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
2. Set Environment Variable:
   - `VITE_API_URL` = your Render backend URL (e.g. `https://ludo-kalesh-server.onrender.com`)
3. Deploy! Then double-check `CLIENT_ORIGIN` on Render matches the exact Vercel URL (without trailing slash).

## Tests & Checks
```bash
npm test
npm run build
npm --prefix server run check
```
