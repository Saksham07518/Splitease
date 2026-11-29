# SplitEase

A roommate expense splitter with a React/Vite client and an Express/MongoDB API.

## Run locally

1. Install dependencies: `npm install`, `npm --prefix server install`, and `npm --prefix client install`.
2. Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI` and replace both JWT secret placeholders with different random values of at least 32 characters.
3. Start the apps with `npm run dev`. The client runs on port 5173 and the API on port 5000. Leave `VITE_API_URL` unset locally; Vite proxies `/api` to the local server.

## Deploy the API to Render

This repository includes a root `render.yaml` Blueprint. In Render, create a new Blueprint from the repository and provide:

- `MONGODB_URI`: the production MongoDB connection string.
- `CLIENT_ORIGINS`: the exact Vercel site origin, such as `https://splitease.vercel.app` (no path or trailing slash). Multiple origins can be comma-separated.

The Blueprint sets the API root to `server`, uses `npm install` and `npm start`, generates separate JWT secrets, and checks `/api/health`. The API binds to Render's `PORT` on `0.0.0.0`.

For MongoDB Atlas, allow the Render service's outbound IP ranges in Atlas Network Access. In the Render dashboard, open the service's **Connect → Outbound** details to find its ranges.

## Deploy the client to Vercel

1. Import the repository as a Vercel project and set **Root Directory** to `client`.
2. Use `npm run build` as the build command and `dist` as the output directory (Vercel can also detect these from Vite).
3. Set the `VITE_API_URL` environment variable to the Render API origin, for example `https://splitease-api.onrender.com`—without a trailing slash or `/api` suffix.
4. Redeploy after changing environment variables. Set the resulting Vercel origin in Render's `CLIENT_ORIGINS`, then redeploy the API.

The Vercel config includes an SPA fallback for `index.html`. Never put MongoDB credentials or JWT secrets in Vercel variables prefixed with `VITE_`; those values are bundled into browser code.

## App behavior

New users can create an account, create a household, and add roommates by their registered email. Household creators are admins. The dashboard also opens with demo data before a database account is connected.
