# SplitEase

**A roommate expense splitter: add shared bills, split them fairly and see exactly who owes whom.**

SplitEase gives a household one place to log shared expenses, track running balances and record settle-up payments. It is a React single-page app backed by an Express and MongoDB API with JWT authentication.

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?logo=mongodb&logoColor=white)
![Render](https://img.shields.io/badge/API-Render-46E3B7?logo=render&logoColor=black)
![Vercel](https://img.shields.io/badge/Client-Vercel-000000?logo=vercel&logoColor=white)

---

## Features

- **Accounts**: register and sign in with email and password. Sessions use short-lived access tokens that refresh automatically.
- **Households**: create a household, then add housemates by the email they registered with.
- **Expenses**: record a title, amount, category (Groceries, Dining, Utilities, Transport, Other), who paid and who it is split between. The cost is divided equally among the people you select.
- **Live balances**: see each person's net balance and a simplified list of who should pay whom, calculated to minimise the number of payments.
- **Settle up**: record a payment between two housemates and balances update straight away.
- **Monthly spending summary**: category breakdown and total for any month, with previous and next month controls.
- **Search**: filter the expense list by title or category.
- **Roles**: the household creator is an admin. Admins can rename the household and add or remove housemates.
- **Safe removals**: a housemate can only be removed once their balance is settled. Their past expenses and payments stay in the history, and the last admin cannot be removed.
- **Light and dark themes** and a responsive layout.
- Amounts are displayed in Indian rupees (₹).

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Client | React 18, Vite 6, Lucide icons, plain CSS with theme tokens |
| API | Node.js, Express 4, Mongoose 8 |
| Database | MongoDB (local or MongoDB Atlas) |
| Auth | JSON Web Tokens (access and refresh), passwords hashed with bcrypt |
| Hosting | API on Render (`render.yaml` Blueprint), client on Vercel |

---

## Project structure

```
splitease/
├── client/                  # React + Vite single-page app
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx          # Auth screens, dashboard, modals
│   │   ├── api.js           # Fetch wrapper with automatic token refresh
│   │   └── styles.css       # Light and dark theme styles
│   ├── vite.config.js       # Dev server on :5173, proxies /api to :5000
│   └── vercel.json          # SPA fallback rewrite
├── server/
│   ├── src/
│   │   ├── server.js        # Express app, routes, balance calculation
│   │   └── models.js        # User, Group, Expense, Settlement schemas
│   └── .env.example
├── render.yaml              # Render Blueprint for the API
└── package.json             # Root scripts (runs client and server together)
```

---

## Getting started

### Prerequisites
- Node.js 18 or later
- A MongoDB database: a local instance or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster

### 1. Clone and install

```bash
git clone https://github.com/Saksham07518/Splitease.git
cd Splitease
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Configure the server

```bash
cp server/.env.example server/.env
```

Edit `server/.env`:

| Variable | Description |
| --- | --- |
| `PORT` | API port (default `5000`) |
| `MONGODB_URI` | MongoDB connection string. Falls back to `mongodb://127.0.0.1:27017/splitease` if unset |
| `JWT_ACCESS_SECRET` | Random secret for access tokens |
| `JWT_REFRESH_SECRET` | A **different** random secret for refresh tokens |
| `CLIENT_ORIGINS` | Allowed browser origins for CORS, comma-separated (default `http://localhost:5173`) |

Both JWT secrets must be at least 32 characters, must differ from each other and must not keep the `replace-with-` placeholder. Otherwise the auth routes return a 503 until you fix them. You can generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Run it

```bash
npm run dev
```

This starts the API on `http://localhost:5000` and the client on `http://localhost:5173`. Leave `VITE_API_URL` unset locally; Vite proxies `/api` to the local server.

### Using the app

1. Register an account, or sign in.
2. Create a household.
3. Add housemates by email. They must have registered first.
4. Add expenses, and record payments as people settle up.

> **One household per user in the UI:** the API supports a user belonging to several households, but the client opens the first one it finds.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run API and client together |
| `npm run server` | Run only the API (with `node --watch`) |
| `npm run client` | Run only the client |
| `npm run build` | Production build of the client into `client/dist` |

---

## API reference

All routes are under `/api`. Everything except `/health` and the register, login and refresh routes needs an `Authorization: Bearer <access token>` header. Group routes require membership of that household.

| Method | Route | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Health check |
| `POST` | `/auth/register` | Public | Create an account (name, email, password of 8+ characters) |
| `POST` | `/auth/login` | Public | Sign in |
| `POST` | `/auth/refresh` | Public | Exchange a refresh token for new tokens |
| `POST` | `/auth/logout` | User | Invalidate the stored refresh token |
| `GET` | `/auth/me` | User | Current user |
| `POST` | `/groups` | User | Create a household (creator becomes admin) |
| `GET` | `/groups` | User | List your households |
| `GET` | `/groups/:groupId` | Member | Household details |
| `PATCH` | `/groups/:groupId` | Admin | Rename the household |
| `POST` | `/groups/:groupId/members` | Admin | Add a housemate by email |
| `PATCH` | `/groups/:groupId/members/:userId/role` | Admin | Set a member's role to `admin` or `member` |
| `DELETE` | `/groups/:groupId/members/:userId` | Admin | Remove a settled housemate |
| `GET` / `POST` | `/groups/:groupId/expenses` | Member | List or add expenses |
| `GET` / `POST` | `/groups/:groupId/settlements` | Member | List or record payments |
| `GET` | `/groups/:groupId/balances` | Member | Net balances and the simplified debts |
| `GET` | `/groups/:groupId/summary/monthly` | Member | Category totals for a month (`?year=&month=`) |

The role-change endpoint is available through the API, but the current UI does not expose it.

---

## How balances work

- Each expense is divided equally among the people it is split between. The payer is credited the full amount and each person in the split is charged their share.
- A settlement from A to B raises A's balance and lowers B's by the same amount.
- A positive balance means the person is owed money; a negative one means they owe.
- To suggest payments, people who owe money are matched with those owed money, largest first, which keeps the number of transfers small.

---

## Deployment

### API on Render

The repository includes a root `render.yaml` Blueprint. In Render, create a new Blueprint from the repository and provide:

- `MONGODB_URI`: the production MongoDB connection string.
- `CLIENT_ORIGINS`: the exact Vercel site origin, such as `https://splitease.vercel.app` (no path or trailing slash). Separate multiple origins with commas.

The Blueprint sets the API root to `server`, uses `npm install` and `npm start`, generates separate JWT secrets and checks `/api/health`. The API binds to Render's `PORT` on `0.0.0.0`.

For MongoDB Atlas, allow the Render service's outbound IP ranges under Atlas **Network Access**. You can find them in the Render dashboard under **Connect → Outbound**.

### Client on Vercel

1. Import the repository as a Vercel project and set **Root Directory** to `client`.
2. Use `npm run build` as the build command and `dist` as the output directory (Vercel can also detect these from Vite).
3. Set `VITE_API_URL` to the Render API origin, for example `https://splitease-api.onrender.com`, without a trailing slash or `/api` suffix.
4. Redeploy after changing environment variables. Then put the resulting Vercel origin in Render's `CLIENT_ORIGINS` and redeploy the API.

`client/vercel.json` adds an SPA fallback to `index.html`.

> Never put MongoDB credentials or JWT secrets in variables prefixed with `VITE_`. Those values are bundled into browser code.

---

## Security notes

- Passwords are hashed with bcrypt, and refresh tokens are stored only as hashes.
- Access tokens last 15 minutes and refresh tokens 30 days. Logging out invalidates the stored refresh token.
- The client keeps its tokens in `localStorage`, which is convenient but readable by any script on the page. Keep dependencies up to date if you build on this.
- CORS only allows the origins listed in `CLIENT_ORIGINS`.

---

## Author

**Saksham**: [GitHub](https://github.com/Saksham07518)
