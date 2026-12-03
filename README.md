# FireChat

A complete, beginner-friendly **real-time one-to-one messaging** application
named **FireChat**, built for a final-year BTech portfolio targeting
fresher-level Full-Stack / Backend Developer roles.

FireChat uses **React + Vite + Tailwind CSS** on the frontend, **FastAPI +
Uvicorn + Firebase Admin SDK + WebSockets** on the backend, **Firebase
Authentication** (Email/Password) for identity, and **Cloud Firestore** for
data. Real-time delivery is done **only** with native WebSockets. There are
**no mock users, no mock messages, and no mock authentication**.

> **Status:** This repository ships **source code only**. Firebase
> configuration values are **empty placeholders**. No Firebase project is
> created, no dependencies are installed, and nothing is started. You must
> configure Firebase manually (see [Firebase Console setup](#firebase-console-setup)),
> install dependencies, and run the app. Firebase operations are **not**
> claimed to work before real credentials are configured and tested.

---

## Table of contents

1. [Project overview](#project-overview)
2. [Technology stack](#technology-stack)
3. [Architecture](#architecture)
4. [Folder structure](#folder-structure)
5. [Prerequisites](#prerequisites)
6. [Frontend installation](#frontend-installation)
7. [Backend installation](#backend-installation)
8. [Firebase Console setup](#firebase-console-setup)
   - [Enable Email/Password authentication](#enable-emailpassword-authentication)
   - [Create the Firestore database](#create-the-firestore-database)
   - [Download Admin SDK service account credentials](#download-admin-sdk-service-account-credentials)
   - [Where to fill Firebase web configuration values](#where-to-fill-firebase-web-configuration-values)
   - [Fill backend environment variables](#fill-backend-environment-variables)
   - [Firestore Security Rules](#firestore-security-rules)
9. [Start the FastAPI backend](#start-the-fastapi-backend)
10. [Start the React frontend](#start-the-react-frontend)
11. [Test messaging with two accounts](#test-messaging-with-two-accounts)
12. [Testing checklist](#testing-checklist)
13. [Environment variables reference](#environment-variables-reference)
14. [Real-time events](#real-time-events)
15. [Firestore data model](#firestore-data-model)
16. [Deployment preparation](#deployment-preparation)
17. [Security notes](#security-notes)
18. [Implementation limitations](#implementation-limitations)

---

## Project overview

FireChat lets two registered users hold a persistent one-to-one conversation.

- Register / log in with **Firebase Email + Password**.
- See a list of other registered users and whether they're online.
- Open a conversation; chat history is loaded from Firestore **through
  FastAPI**.
- Send messages; messages are **saved to Firestore first**, then delivered
  in real time to connected participants over **WebSockets**.
- See **typing indicators** and **online/offline** presence.
- Switch conversations; only the selected conversation's messages are
  shown; duplicate messages are avoided.
- Log out.

A conversation ID is deterministic:

```
chatId = "_".join(sorted([uid1, uid2]))
```

so the same pair of users always maps to the same conversation and no
duplicate conversations are created.

---

## Technology stack

**Frontend** (`frontend/`)

- React.js (Vite, JavaScript)
- Tailwind CSS
- Firebase JavaScript SDK (`firebase`) — Firebase Authentication only
- Axios (`axios`) — HTTP to FastAPI
- Native WebSocket API (`WebSocket`) — real-time
- Lucide React (`lucide-react`) — icons

**Backend** (`backend/`)

- Python
- FastAPI
- Uvicorn
- Firebase Admin SDK (`firebase-admin`)
- WebSockets (native FastAPI/Starlette WebSocket; `websockets` for the
  Uvicorn transport)
- Pydantic (`pydantic`)
- python-dotenv (`python-dotenv`)

**Database / Auth**

- Firebase Authentication (Email/Password)
- Cloud Firestore

**Explicitly not used:** MongoDB, PostgreSQL, MySQL, Redis, Socket.IO, a
Node.js backend, LangChain, any AI features, Firebase Storage, Firebase
Analytics, or any other frameworks.

---

## Architecture

```
                 REACT FRONTEND
                       |
            HTTP REST APIs (Axios)
      Authorization: Bearer <Firebase ID token>
                       |
                    FASTAPI
                       |
                 FIREBASE ADMIN
                       |
              FIREBASE SERVICES
               /              \
     AUTHENTICATION        FIRESTORE
   (verify ID tokens)   (server-privileged)
```

Real-time communication:

```
React Frontend
    |
    | Persistent WebSocket connection (native WebSocket)
    v
FastAPI WebSocket Server   (/ws/chat)
    |
    | Message processing: validate -> verify membership -> save -> deliver
    v
Firestore Database
```

**Rules honored:**

- React **never** reads or writes chat messages in Firestore.
- All message storage and retrieval happens through FastAPI.
- **No** `onSnapshot()` / Firestore listeners for real-time messaging;
  real-time is WebSockets only.
- Firebase Authentication is integrated directly in React.
- FastAPI verifies Firebase ID tokens with **Firebase Admin SDK**.
- The backend identifies the sender from the **verified token**; a
  `senderId` sent by the frontend is **never trusted**.
- Conversation membership is validated before any conversation access.
- Messages are saved in Firestore **before** real-time delivery.
- Offline recipients are handled gracefully (message remains in Firestore;
  delivered on next history load).
- Private messages are never broadcast to unrelated users.
- WebSocket auth uses an **initial `auth` event** with the Firebase ID
  token; **no token in the query string**; tokens are **not logged**.

### WebSocket connection manager

A simple **in-memory** `ConnectionManager` tracks active connections per
verified UID (a user may have multiple connections, e.g. multiple tabs).
**This implementation is intended for a single backend instance.** If you
run multiple worker processes or multiple servers, a user's connections
may live on different instances and cross-instance delivery will not work;
replace the manager with a shared pub/sub layer (e.g. Redis) behind the
same interface. This is a documented limitation, not a hidden one.

---

## Folder structure

Everything lives inside this workspace root (no nested `FireChat` folder):

```
firechat/                      <- current workspace root (name may differ)
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AuthForm.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── UserList.jsx
│   │   │   ├── ChatHeader.jsx
│   │   │   ├── MessageList.jsx
│   │   │   ├── MessageBubble.jsx
│   │   │   ├── MessageInput.jsx
│   │   │   ├── OnlineStatus.jsx
│   │   │   └── LoadingSpinner.jsx
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   └── ChatDashboard.jsx
│   │   ├── services/
│   │   │   ├── firebase.js
│   │   │   ├── authService.js
│   │   │   ├── api.js
│   │   │   └── websocketService.js
│   │   ├── hooks/
│   │   │   ├── useAuth.js
│   │   │   └── useWebSocket.js
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── utils/
│   │   │   └── chat.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── firebase.js
│   │   └── index.css
│   ├── public/
│   │   └── favicon.svg
│   ├── .env.example
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── postcss.config.js
├── backend/
│   ├── app/
│   │   ├── routers/
│   │   │   ├── users.py
│   │   │   └── messages.py
│   │   ├── services/
│   │   │   ├── firebase.py
│   │   │   ├── websocket_manager.py
│   │   │   └── chat_service.py
│   │   ├── dependencies/
│   │   │   └── auth.py
│   │   ├── config.py
│   │   └── main.py
│   ├── .env.example
│   └── requirements.txt
├── .gitignore
├── firestore.rules
├── firebase.json
└── README.md
```

Frontend Firebase initialization lives in `frontend/src/firebase.js` and is
re-exported from `frontend/src/services/firebase.js`. Required service
files `firebase.js`, `authService.js`, `api.js`, `websocketService.js` are
all present. Required components and pages are all present.

---

## Prerequisites

- **Node.js** 18+ (and npm) for the frontend.
- **Python** 3.10+ for the backend (3.11 recommended).
- A **Firebase project** you create yourself in the Firebase Console
  (this code does **not** create one).
- A **Firebase Admin SDK service account JSON** downloaded manually.
- (For deployment later) Firebase CLI and a Python hosting provider that
  supports **persistent WebSocket** connections.

---

## Frontend installation

```powershell
cd frontend
npm install
copy .env.example .env        # Windows
# cp .env.example .env        # macOS / Linux
```

Fill `frontend/.env` (see [Firebase Console setup](#firebase-console-setup)).
Then start the dev server (later):

```powershell
npm run dev
```

---

## Backend installation

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1    # Windows PowerShell
# source .venv/bin/activate   # macOS / Linux
pip install -r requirements.txt
copy .env.example .env        # Windows
# cp .env.example .env        # macOS / Linux
```

Fill `backend/.env`. Place your downloaded service account JSON at
`backend/serviceAccountKey.json` (or point `FIREBASE_SERVICE_ACCOUNT_PATH`
elsewhere). **Never commit it.** Then start (later):

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

---

## Firebase Console setup

> Do all of this **after** code generation, manually. Nothing here is
> automated. No fake credentials are generated.

### Create a Firebase project

1. Go to https://console.firebase.google.com
2. **Add project** (choose any name; this code does not create it).
3. You can disable Google Analytics; it's not required.

### Enable Email/Password authentication

1. In the Firebase Console, open **Build > Authentication**.
2. Click **Get started**.
3. Open the **Sign-in method** tab.
4. Enable **Email/Password** (and leave "Email link (passwordless sign-in)"
   disabled). Save.

### Create the Firestore database

1. Open **Build > Firestore Database**.
2. Click **Create database**.
3. Choose a location; start in **production mode** (we apply our own
   restrictive rules next). **Do not** use test mode permanently.
4. After creation, apply the **Firestore Security Rules** (next section).

### Register a web app and get frontend config

1. **Project settings** (gear icon) > **General**.
2. Under **Your apps**, click **Web app** (`</>`), give it a nickname, and
   **Register app**. (Firebase Hosting setup here is optional; you can add
   it later. Do **not** add Firebase Storage.)
3. Copy the `firebaseConfig` values into `frontend/.env` (see mapping
   below). **Firebase Analytics is not required.**

### Download Admin SDK service account credentials

1. **Project settings** > **Service accounts** tab.
2. Click **Generate new private key** > **Generate key**.
3. A JSON file downloads. Save it as **`backend/serviceAccountKey.json`**
   (or another private path) and set `FIREBASE_SERVICE_ACCOUNT_PATH`.
4. **Never** commit this file, paste it in frontend code, log it, or share
   it. It is in `.gitignore`. The backend loads it securely from disk.

### Where to fill Firebase web configuration values

Copy `frontend/.env.example` to `frontend/.env` and fill:

```
VITE_FIREBASE_API_KEY=              <- apiKey
VITE_FIREBASE_AUTH_DOMAIN=          <- authDomain
VITE_FIREBASE_PROJECT_ID=           <- projectId
VITE_FIREBASE_STORAGE_BUCKET=       <- storageBucket
VITE_FIREBASE_MESSAGING_SENDER_ID=  <- messagingSenderId
VITE_FIREBASE_APP_ID=               <- appId

VITE_API_BASE_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws/chat
```

In the Firebase Console, these come from **Project settings > General >
Your apps > Web app > SDK setup and configuration**. `VITE_FIREBASE_API_KEY`
is the web API key (safe to expose to the frontend; it is **not** the Admin
SDK private key). `VITE_FIREBASE_STORAGE_BUCKET` is still required as a
placeholder value from the web config even though Firebase Storage is not
used. If any required `VITE_FIREBASE_*` value is empty, the app shows a
clear error listing exactly which variables to fill.

### Fill backend environment variables

Copy `backend/.env.example` to `backend/.env` and fill:

```
FIREBASE_PROJECT_ID=                <- your Firebase project ID (Project settings)
FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json

FRONTEND_URL=http://localhost:5173
```

- `FIREBASE_PROJECT_ID`: **Project settings > General > Project ID**.
  (The service account JSON also contains `project_id`; this env var is an
  optional override. The shipped placeholder is empty.)
- `FIREBASE_SERVICE_ACCOUNT_PATH`: path to the downloaded Admin SDK
  service account JSON. Default `./serviceAccountKey.json` (relative to the
  `backend/` working directory when running `uvicorn app.main:app`).
- `FRONTEND_URL`: allowed CORS origin for the React app. Production: your
  frontend's full origin, e.g. `https://your-app.web.app`.

### Firestore Security Rules

Because FastAPI uses **Firebase Admin SDK**, which has **server
privileges and bypasses Firestore Security Rules**, you must still lock
down direct client access. The repository includes `firestore.rules`
restrictive rules that **deny all** client reads/writes to `users`,
`conversations`, `conversations/{chatId}/messages`, and everything else.
**All access goes through the authenticated backend**, which verifies
Firebase tokens and checks conversation membership in code.

Apply it either by pasting into **Firestore Database > Rules** in the
Console, or with Firebase CLI:

```powershell
firebase login
firebase use --add          # select your project
firebase deploy --only firestore:rules
```

Rules file content (also at `firestore.rules`):

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} { allow read, write: if false; }
    match /conversations/{chatId} {
      allow read, write: if false;
      match /messages/{messageId} { allow read, write: if false; }
    }
    match /{document=**} { allow read, write: if false; }
  }
}
```

---

## Start the FastAPI backend

```powershell
cd backend
.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- API base: `http://localhost:8000`
- Health: `GET http://localhost:8000/api/health`
- Interactive docs (dev): `http://localhost:8000/docs`
- WebSocket: `ws://localhost:8000/ws/chat`

If Firebase is not yet configured, `GET /api/health` still responds, but
endpoints needing Firestore/Firebase Auth return **503** with a clear
message. The app does **not** claim Firebase works before credentials are
set.

## Start the React frontend

```powershell
cd frontend
npm run dev
```

- Frontend: `http://localhost:5173`
- Ensure `VITE_API_BASE_URL=http://localhost:8000` and
  `VITE_WS_URL=ws://localhost:8000/ws/chat`.
- Ensure backend `FRONTEND_URL=http://localhost:5173` for CORS.

---

## Test messaging with two accounts

You need **two different Firebase accounts**. Run both frontend and backend.

1. **Account A**: open `http://localhost:5173` in one browser/profile,
   **Create account** with email A + password (>= 6 chars). You should land
   on the chat dashboard. Check backend logs: Firebase Admin initialized;
   `POST /api/users/sync` succeeds.
2. **Account B**: open `http://localhost:5173` in a **different
   browser or incognito window**, **Create account** with email B +
   password. B should see A in the user list, and A should see B.
3. **Select the other user** in each. Conversation ID is
   `sorted([uidA, uidB]).join("_")`.
4. **Send a message** from A to B. It should appear for B in real time
   (WebSocket) and for A (echo to all participants). No duplicates.
5. **Send a message** from B to A. A receives in real time.
6. **Reload** either browser; chat history loads from Firestore via
   `GET /api/messages/{chatId}` in chronological order.
7. **Typing indicator**: type in one; the other sees "is typing…".
8. **Online/offline**: close one browser; the other sees offline; reopen
   to see online.
9. **Switch conversations**; only selected conversation's messages shown.

## Testing checklist

The project is structured for testing. With real Firebase credentials
configured, verify (do **not** claim success before testing):

- [ ] User registration (Firebase Email/Password)
- [ ] User login
- [ ] Firebase token verification (`FastAPI` verifies via Firebase Admin;
      missing/invalid token -> 401; unauthenticated WebSocket -> rejected)
- [ ] User profile synchronization (`POST /api/users/sync` creates/updates
      `users/{uid}`)
- [ ] User listing (`GET /api/users` excludes current user)
- [ ] WebSocket connection (`WS /ws/chat`; auth via first `auth` event;
      `auth_success`)
- [ ] Real-time message sending (`message` event -> saved -> delivered)
- [ ] Message persistence (message in `conversations/{chatId}/messages`;
      conversation `lastMessage`/`updatedAt` updated; server timestamps)
- [ ] Chat history retrieval (`GET /api/messages/{chatId}` chronological,
      `limit`; membership checked)
- [ ] Unauthorized conversation access (a third user not in
      `participants` gets **403** and no data; WebSocket `FORBIDDEN`)
- [ ] Sender not trusted (frontend `senderId` ignored; verified UID used)
- [ ] Message length validation (empty rejected; >4000 rejected)
- [ ] User disconnection (connection removed; presence offline; lastSeen)
- [ ] Reconnection (WebSocket reconnects with backoff; re-authenticates;
      history still loads)
- [ ] Offline recipient (message saved; delivered on reconnect / history)
- [ ] No `onSnapshot`; no direct Firestore client access; restrictive
      Firestore Security Rules applied

**Backend manual checks** (with credentials, not mocked):

```powershell
# health (no auth)
curl http://localhost:8000/api/health

# sync profile (replace TOKEN with a Firebase ID token)
curl -X POST http://localhost:8000/api/users/sync -H "Authorization: Bearer TOKEN"

# list users
curl http://localhost:8000/api/users -H "Authorization: Bearer TOKEN"

# chat history (chatId = sorted uids joined with "_")
curl "http://localhost:8000/api/messages/UID1_UID2?limit=50" -H "Authorization: Bearer TOKEN"
```

---

## Environment variables reference

### Frontend (`frontend/.env`, template `frontend/.env.example`)

| Variable | Firebase Console source | Notes |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | Project settings > General > Web app `apiKey` | Firebase web API key. **Not** Admin private key. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Web app `authDomain` | e.g. `your-project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Project settings > General `projectId` | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Web app `storageBucket` | Provided by Firebase; storage not used |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Web app `messagingSenderId` | Provided by Firebase; messaging not used |
| `VITE_FIREBASE_APP_ID` | Web app `appId` | `1:...:web:...` |
| `VITE_API_BASE_URL` | n/a | FastAPI base, default `http://localhost:8000` |
| `VITE_WS_URL` | n/a | WebSocket URL, default `ws://localhost:8000/ws/chat` |

### Backend (`backend/.env`, template `backend/.env.example`)

| Variable | Source | Notes |
|---|---|---|
| `FIREBASE_PROJECT_ID` | Project settings > General `projectId` | Optional override; service account JSON has `project_id`. Placeholder empty. |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Firebase Console > Project settings > Service accounts > Generate new private key | Path to Admin SDK JSON. Default `./serviceAccountKey.json`. **Secret; never commit.** |
| `FRONTEND_URL` | n/a | CORS allowed origin. Default `http://localhost:5173`. Production: frontend origin. |

No `.env` is created; only `.env.example` templates. `.env`,
`.env.local`, `serviceAccountKey.json`, caches, `node_modules`, `dist` are
gitignored.

---

## Real-time events

Consistent structure used across frontend and backend.

**WebSocket endpoint:** `WS /ws/chat`. Connect with no token in query
string; immediately send auth.

**Authentication event (client -> server):**
```json
{ "type": "auth", "token": "FIREBASE_ID_TOKEN" }
```

**Message event (client -> server):**
```json
{ "type": "message", "chatId": "conversation_id", "text": "Hello" }
```

**Typing event (client -> server):**
```json
{ "type": "typing", "chatId": "conversation_id", "isTyping": true }
```

**Incoming message event (server -> participants):**
```json
{
  "type": "message",
  "id": "message_id",
  "chatId": "conversation_id",
  "senderId": "verified_user_id",
  "text": "Hello",
  "createdAt": "timestamp"
}
```

**Presence event (server -> others):**
```json
{ "type": "presence", "userId": "user_id", "status": "online" }
```
(`status` is `online` or `offline`.)

**Server -> client typing event:**
```json
{ "type": "typing", "chatId": "conversation_id", "userId": "user_id", "isTyping": true }
```

**Server -> client auth success:**
```json
{ "type": "auth_success", "userId": "user_id" }
```

**Error event:**
```json
{ "type": "error", "code": "CODE", "message": "..." }
```
Examples: `AUTH_REQUIRED`, `AUTH_TIMEOUT`, `UNAUTHORIZED`,
`FIREBASE_NOT_CONFIGURED`, `INVALID_MESSAGE`, `FORBIDDEN`,
`MESSAGE_FAILED`, `UNKNOWN_EVENT`, `BAD_JSON`, `SERVER_ERROR`. Tokens and
secrets are never included. Unauthenticated connections are closed.

---

## Firestore data model

```
users/{uid}
  uid
  email
  createdAt          (Firestore server timestamp)
  lastSeen           (Firestore server timestamp)
  isOnline

conversations/{chatId}                     chatId = sorted([uid1, uid2]).join("_")
  participants: [uid1, uid2]
  createdAt          (server timestamp)
  lastMessage: { text, senderId, createdAt } | null
  updatedAt          (server timestamp)

conversations/{chatId}/messages/{messageId}
  senderId           (verified UID; never trusted from frontend)
  text
  createdAt          (Firestore server timestamp)
```

- Before accessing a conversation, the backend verifies the authenticated
  user is in `participants`.
- Conversation creation is idempotent; the same pair can't create
  duplicate conversations (deterministic document ID).
- Message `createdAt` uses Firestore **server timestamps**.

---

## Deployment preparation

Nothing is deployed automatically. The following is preparation only.

### Frontend -> Firebase Hosting

1. Build: `cd frontend && npm run build` (outputs `frontend/dist`).
2. Set production env vars in your host / `frontend/.env`:
   `VITE_FIREBASE_*` (real values), `VITE_API_BASE_URL=https://<backend>`,
   `VITE_WS_URL=wss://<backend>/ws/chat`.
3. The repo includes `firebase.json` (`hosting.public = frontend/dist`,
   SPA rewrite, `firestore.rules`).
4. Deploy (Firebase CLI; you install and `firebase login` yourself):
   ```powershell
   firebase login
   firebase use --add                 # select your project; nothing created here
   firebase deploy --only hosting     # + firestore:rules for rules
   ```
   Full: `firebase deploy --only hosting,firestore:rules`.

### Backend -> Python hosting with persistent WebSockets

Deploy `backend/` to a **Python hosting provider that supports persistent
WebSocket connections** (e.g. a long-running ASGI service; **not** a
serverless-per-request function that can't hold WebSockets). Keep a single
instance (see WebSocket manager limitation). Requirements in
`backend/requirements.txt`.

**Production environment variables** (set in the host; never commit
secrets):

```
FIREBASE_PROJECT_ID=<your-firebase-project-id>
FIREBASE_SERVICE_ACCOUNT_PATH=/secure/path/serviceAccountKey.json
FRONTEND_URL=https://<your-frontend-origin>     # CORS; no "*"
# PORT is provided by the host; bind 0.0.0.0
```

**Service account credential security:** provide the Admin SDK JSON via a
secret manager / protected file outside the repo; **never** commit it,
expose it to the frontend, or log it. `.gitignore` ignores
`serviceAccountKey.json` and `.env`. Many hosts offer injecting a secret
file path. Keep `FRONTEND_URL` set to the production frontend origin for
CORS. `FRONTEND_URL` is not the WebSocket URL.

**WebSocket production URL:** `VITE_WS_URL=wss://<your-backend-host>/ws/chat`
(secure `wss://`, not `ws://`). `VITE_API_BASE_URL=https://<your-backend-host>`.

**CORS:** `app.add_middleware(CORSMiddleware, allow_origins=[FRONTEND_URL],
allow_credentials=True, ...)`. Set `FRONTEND_URL` to your frontend origin.
We never use `"*"` with credentials.

**Deployment commands (reference; run manually after configuring):**

```powershell
# Frontend build
cd frontend && npm install && npm run build

# Backend run (host typically does this)
cd backend && pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

---

## Security notes

- Firebase ID token verification on **every** HTTP request (FastAPI
  `HTTPBearer` + Firebase Admin `verify_id_token`).
- Authenticated WebSocket: initial `auth` event; verified UID; no token in
  query string; no token logging; unauthenticated connections rejected.
- Conversation participant validation before any conversation access.
- Sender identity from **verified token**, never frontend `senderId`.
- Message length validation; non-empty; max 4000 chars.
- Proper CORS (explicit origin; no `*` with credentials).
- Private service account credentials; environment-based config; nothing
  secret in frontend; `.gitignore` for `.env`, `.env.local`,
  `serviceAccountKey.json`.
- **Firestore Security Rules deny all direct client access**; because
  Firebase Admin SDK bypasses rules, membership is enforced in backend
  code. Apply `firestore.rules`.
- Private messages only delivered to conversation participants.

---

## Implementation limitations

Honest notes:

- **Not tested against real Firebase here.** No Firebase project is
  created and no credentials are provided; Firebase operations are
  **not** claimed to work until you configure Firebase and test. The
  checklist above is what to verify.
- **Single-instance in-memory WebSocket manager.** Not horizontally
  scalable; no Redis; no cross-instance delivery. Documented.
- **Persistence is Firestore; no offline message queue** for a sender who
  is disconnected. An offline recipient receives a saved message on
  reconnect/history; a disconnected sender must reconnect to send.
- **Message limit** defaults to 50 (max 100 per history request); no
  infinite scroll.
- **One-to-one only**; no group chats, file uploads (Firebase Storage not
  used), read receipts, or end-to-end encryption.
- **Frontend uses conditional rendering instead of React Router** (not in
  the required stack).
- Presence is best-effort in-memory + Firestore `isOnline`/`lastSeen`;
  it is not perfectly consistent across reconnects.
- `createdAt` is a Firestore server timestamp serialized to ISO 8601 for
  JSON; client clock is not trusted.

---

## Quick command reference

```powershell
# Backend
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# fill .env + add backend\serviceAccountKey.json
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Frontend (separate terminal)
cd frontend
npm install
copy .env.example .env
# fill .env Firebase values
npm run dev
```
