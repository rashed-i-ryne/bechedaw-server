# Bechedaw.com — Backend API

This is the Express.js and MongoDB REST API powering **Bechedaw.com**. It handles authentication, JWT verification, role-based access control, moderated marketplace listings, Stripe checkout and webhooks, aggregation-based dashboard analytics, and the Gemini-powered **Bechedaw Assistant**.

- **Client Repository:** https://github.com/rashed-i-ryne/bechedaw-client
- **Live Frontend:** https://bechedaw-ryne3.vercel.app *(replace with your active Vercel domain)*
- **Live API:** https://your-server-name.onrender.com *(replace with your actual Render URL)*

## How It's Structured

Everything is kept modular in ES Modules (`"type": "module"`):

- `index.js` — Connects to MongoDB and starts the Express server
- `src/app.js` — CORS setup, Better Auth handler (`/api/auth/{*any}`), raw Stripe webhook route, JSON parser, and route registration
- `src/config/` — Database connection + safe index creation (`db.js`), Better Auth setup (`auth.js`), Stripe (`stripe.js`), and Gemini client (`gemini.js`)
- `src/middlewares/` — JWKS JWT verifier, role guards, approved-seller guard, and error handlers
- `src/controllers/` & `src/routes/` — Separate files for categories, listings, orders, payments, reviews, seller applications, users, stats, and AI chat
- `src/scripts/seed.js` — Seeds the three test accounts, 6 categories, and 12 approved listings

## Main Things It Handles

- **Auth & Security:** Better Auth with the MongoDB adapter handles email/password signup, Google OAuth (with account linking enabled), and cookie sessions. Protected endpoints verify short-lived EdDSA JWTs against `/api/auth/jwks` using `jose`, then re-check the live user record in MongoDB so banned users or unapproved sellers are blocked right away.
- **Role Separation:** Strict guards separate `admin`, `seller`, and `user`. Pending sellers can log in and check their status, but they can't hit seller-only listing or sales endpoints.
- **Search & Pagination:** `GET /api/listings` performs keyword search, category/condition/location/price filtering, sorting, and pagination directly with MongoDB query operators.
- **Server-Verified Payments:** Stripe Checkout pulls the item price directly from MongoDB (never trusting amounts from the browser). Both `/api/payments/verify-session` and the raw `/api/payments/webhook` endpoint mark an order paid safely without creating duplicate transactions.
- **Aggregation Analytics:** `/api/stats/user`, `/api/stats/seller`, and `/api/stats/admin` compute totals, monthly listing/order trends, revenue, top categories, and application counts with MongoDB pipelines (`$match`, `$group`, `$lookup`, `$project`, `$sort`).
- **Grounded AI Assistant:** `POST /api/ai/chat` queries matching live listings first and passes only safe public fields to Gemini so **Bechedaw Assistant** doesn't invent fake items or prices.

## Packages Used

- `express` (`5.3.0`) — HTTP server and routing
- `mongodb` — Official MongoDB driver and aggregation pipelines
- `better-auth` — Authentication, MongoDB adapter, Google OAuth, and JWT/JWKS plugin
- `jose` — Remote JWKS JWT verification middleware
- `stripe` — Checkout sessions, session retrieval, and webhook signature verification
- `@google/genai` — Google Gemini SDK for Bechedaw Assistant
- `cors` — Origin-restricted CORS with credentials enabled
- `dotenv` — Environment variable loading
- `nodemon` *(dev)* — Auto-restart during local development

## Environment Variables

Copy `.env.example` to `.env` and fill in your own values (never commit `.env`):

```env
PORT=8000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DB_NAME=bechedaw
CLIENT_URL=http://localhost:3000
BETTER_AUTH_URL=http://localhost:8000
BETTER_AUTH_SECRET=<32-byte-base64-string>
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

In production on Render, set `NODE_ENV=production`, point `CLIENT_URL` to your deployed Vercel domain (no trailing slash), and point `BETTER_AUTH_URL` to your Render domain (no trailing slash).

## Running It Locally

1. Clone and install dependencies:
   ```bash
   git clone [https://github.com/rashed-i-ryne/bechedaw-server.git](https://github.com/rashed-i-ryne/bechedaw-server.git)
   cd bechedaw-server
   npm install
   ```

2. Add your `.env` file using the template above.

3. Seed demo users, categories, and 12 sample listings (2 pages):
   ```bash
   npm run seed
   ```

4. Start the API:
   ```bash
   npm run dev
   ```
   The server runs at `http://localhost:8000`. Visiting `/` returns `{"status":"ok","name":"Bechedaw.com API"}`.

*(Optional)* To test Stripe webhooks locally:
```bash
stripe listen --forward-to http://localhost:8000/api/payments/webhook
```

## API Route Overview

| Prefix | What It Covers |
| :--- | :--- |
| `/api/auth/{*any}` | Better Auth endpoints (signup, login, Google OAuth, session, token, JWKS) |
| `/api/categories` | Public category list + admin CRUD |
| `/api/listings` | Filtered public listings, detail view, seller CRUD, admin moderation/featuring |
| `/api/orders` | Create order, buyer orders, seller sales, status transitions, admin refunds |
| `/api/payments` | Stripe Checkout session, server verification, raw webhook, transaction history |
| `/api/reviews` | Public testimonials, buyer reviews (one per delivered order), admin removal |
| `/api/seller-applications` | Apply for seller upgrade, check status, admin approve/reject |
| `/api/users` | Current profile, wishlist toggle, notifications, admin ban/promote |
| `/api/stats` | Aggregation-powered stats for user, seller, and admin dashboards |
| `/api/ai/chat` | Bechedaw Assistant endpoint backed by live approved listings |

## Seeded Test Credentials

- **Admin:** `admin@bechedaw.com` / `Admin@1234`
- **Seller (Approved):** `seller@bechedaw.com` / `Seller@1234`
- **Buyer (User):** `buyer@bechedaw.com` / `Buyer@1234`