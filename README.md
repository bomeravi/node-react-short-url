# ShortUrl — URL Shortener with Analytics

A full-stack URL shortener with click analytics, social login, and detailed visitor tracking. Built with Node.js/Express, PostgreSQL, Redis, and React.

---

## Features

- **URL shortening** with custom slugs and expiry dates
- **Click analytics** — country, device type (mobile/tablet/desktop), browser, OS, referrer
- **Redis caching** — sub-10ms redirects on the hot path
- **Auth** — email/password (username or email login), Google OAuth, Facebook OAuth
- **Email verification**, password reset, and account linking (social ↔ local)
- **Dashboard** — charts, top links, click trends
- **Rate limiting**, helmet security headers, CORS
- **Dockerised** — one command to run everything

---

## Project Structure

```
urlshort/
├── backend/
│   ├── core/                 # Node.js + Express API
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   ├── db.js         # PostgreSQL pool
│   │   │   │   ├── redis.js      # Redis client
│   │   │   │   ├── passport.js   # All auth strategies
│   │   │   │   └── migrate.js    # DB migration script
│   │   │   ├── middleware/
│   │   │   │   ├── auth.js       # JWT protect middleware
│   │   │   │   └── analytics.js  # Click tracking (IP, UA, GeoIP)
│   │   │   ├── routes/
│   │   │   │   ├── auth.js       # /api/auth/*
│   │   │   │   ├── links.js      # /api/links/*
│   │   │   │   ├── analytics.js  # /api/analytics/*
│   │   │   │   └── redirect.js   # /r/:slug (hot path)
│   │   │   ├── utils/
│   │   │   │   ├── jwt.js        # Token signing + user formatting
│   │   │   │   └── slug.js       # nanoid slug generation
│   │   │   └── index.js          # Express app entry point
│   │   ├── .env.example
│   │   ├── Dockerfile
│   │   └── package.json
│   ├── send-email/           # Kafka consumer for outgoing email
│   └── kafka/                # Optional Kafka helpers
│
├── frontend/                 # React + Vite + Tailwind
│   ├── src/
│   │   ├── api/              # Axios client + API functions
│   │   ├── components/       # Layout, CreateLinkModal
│   │   ├── context/          # AuthContext
│   │   └── pages/
│   │       ├── LandingPage.jsx
│   │       ├── LoginPage.jsx
│   │       ├── RegisterPage.jsx
│   │       ├── DashboardPage.jsx
│   │       ├── LinksPage.jsx
│   │       ├── AnalyticsPage.jsx
│   │       ├── ProfilePage.jsx
│   │       └── OAuthCallback.jsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── docker-compose.yml
└── README.md
```

---

## Quick Start (Docker — recommended)

### 1. Clone and configure

```bash
git clone <your-repo>
cd urlshort

# Copy and edit backend env
cp backend/core/.env.example backend/core/.env
```

### 2. (Optional) Set up OAuth credentials

Edit `backend/core/.env` or pass as environment variables:

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret
```

> OAuth is optional — email/password login works without it.

### 2b. (Optional) Configure SMTP for email delivery

Email verification and password reset are delivered via Kafka → `backend/send-email`. If SMTP is not configured, the consumer logs email payloads to the console.

### 3. Run with Docker Compose

```bash
docker-compose up --build
```

This starts Postgres, Redis, Kafka, the API, the send-email consumer, and the frontend.

### 4. Run the database migration

```bash
docker-compose exec backend npm run migrate
```

### 5. Open the app

- **Frontend:** http://localhost
- **Backend API:** http://localhost:5000
- **Health check:** http://localhost:5000/health

---

## Manual Setup (without Docker)

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis 7+

### Backend

```bash
cd backend/core
npm install
cp .env.example .env
# Edit .env with your DB and Redis credentials
npm run migrate              # run migrations
npm run dev                  # starts on port 5000
```

### Send Email (Kafka consumer)

```bash
cd backend/send-email
npm install
cp .env.example .env
# Edit .env with Kafka and SMTP credentials
npm run dev
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Edit VITE_API_URL if backend is not on localhost:5000
npm run dev                  # starts on port 3000
```

## License

MIT
