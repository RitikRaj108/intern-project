# Secure Tracking Monorepo

Secure Tracking is a multi-application system for secure exam material workflows, live delivery tracking, and administration.

This repository contains:
- `backend`: NestJS + Prisma + PostgreSQL API server
- `admin-cms`: Next.js admin dashboard
- `mobile-app`: Expo React Native delivery app
- `docs`: architecture, auth, schema, and feature rules

## Architecture

- Backend API default: `http://localhost:3001/api`
- Admin CMS default: `http://localhost:3000`
- Mobile app default API (Android emulator): `http://10.0.2.2:3001/api`

The backend is the source of truth for auth, business rules, auditability, and task/event state.

## Prerequisites

- Node.js 20+
- npm 10+
- PostgreSQL 14+
- Expo Go app (optional, for physical mobile testing)

## 1) Clone and install dependencies

Install each app independently:

```bash
cd backend && npm install
cd ../admin-cms && npm install
cd ../mobile-app && npm install
```

## 2) Configure environment variables

### Backend (`backend/.env`)

Required keys validated by the server:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/secure_tracking
JWT_SECRET=replace-with-at-least-32-characters
JWT_EXPIRES_IN=24h
REFRESH_TOKEN_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000
PORT=3001
NODE_ENV=development
UPLOAD_DEST=uploads
MAX_FILE_SIZE=10485760

APPWRITE_API_KEY=your-appwrite-api-key
APPWRITE_PROJECT_ID=your-appwrite-project-id
APPWRITE_BUCKET_ID=your-appwrite-bucket-id
APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1

FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CLIENT_EMAIL=service-account@project-id.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

### Admin CMS (`admin-cms/.env.local`)

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001/api
NEXT_PUBLIC_DEVICE_ID=admin-web-001
NEXT_PUBLIC_WEBSOCKET_URL=http://localhost:3001
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-key

NEXT_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=your-appwrite-project-id
NEXT_PUBLIC_APPWRITE_BUCKET_ID=your-appwrite-bucket-id

NEXT_PUBLIC_FIREBASE_VAPID_KEY=your-firebase-web-vapid-key
```

### Mobile app (`mobile-app/.env`)

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:3001/api
EXPO_PUBLIC_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
EXPO_PUBLIC_APPWRITE_PROJECT_ID=your-appwrite-project-id
EXPO_PUBLIC_APPWRITE_BUCKET_ID=your-appwrite-bucket-id
```

## 3) Prepare database

From `backend`:

```bash
npm run prisma:generate
npm run prisma:migrate
# optional seed (if seed script and data are configured)
npm run prisma:seed
```

## 4) Run all services

Start each app in its own terminal.

### Terminal A: backend

```bash
cd backend
npm run dev
```

### Terminal B: admin CMS

```bash
cd admin-cms
npm run dev
```

### Terminal C: mobile app

```bash
cd mobile-app
npm start
```

## Common scripts

### Backend

- `npm run dev` - run NestJS in watch mode
- `npm run build` - compile backend
- `npm run lint` - lint backend
- `npm run prisma:studio` - open Prisma Studio

### Admin CMS

- `npm run dev` - run Next.js dev server
- `npm run build` - build production assets
- `npm run start` - run built app
- `npm run lint` - lint admin app

### Mobile app

- `npm start` - Expo dev server
- `npm run android` - run Android build/device
- `npm run ios` - run iOS build/device
- `npm run web` - run web target

## Repository structure

```text
secure-tracking/
├── backend/       # NestJS API, Prisma schema, scripts
├── admin-cms/     # Next.js admin panel
├── mobile-app/    # Expo React Native app
├── docs/          # System documentation
├── route-map.json
└── FORM_TESTING_GUIDE.md
```

## Documentation index

- `docs/USAGE_GUIDE.md` - end-to-end usage flow
- `docs/auth-system.md` - authentication model
- `docs/database-schema.md` - schema and data model
- `docs/api-contract.md` - API behavior and contracts
- `docs/features-rules.md` - business/feature rules
- `docs/firebase-auth-implementation.md` - Firebase details

## Troubleshooting

- If the mobile app cannot reach backend on emulator, keep `EXPO_PUBLIC_API_URL=http://10.0.2.2:3001/api` (Android emulator loopback).
- If CORS errors appear in admin, verify backend `CORS_ORIGIN` matches the CMS origin.
- If startup fails immediately, check backend env validation errors (all required keys must be present).
- If Prisma commands fail, verify `DATABASE_URL` and PostgreSQL connectivity.

## Security notes

- Never commit real secrets in `.env` files.
- Rotate JWT, Appwrite, and Firebase credentials regularly.
- Use separate credentials per environment (dev/staging/prod).
