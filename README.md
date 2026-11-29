# AcadLink

AcadLink is a student-to-student academic problem-solving platform. Its React dashboard uses a Node.js API and MongoDB Atlas for accounts, questions, solutions, notifications, and private chats.

Students can browse questions, post a question in a subject, share solutions, and continue approved solution conversations in private chat.

## Beginner quick start

1. Install Node.js 20.12 or later.
2. Open a terminal in the project folder and install the project packages:

   ```powershell
   npm install
   ```

3. Copy the example environment file and add your own MongoDB connection and JWT secret. Follow [Local setup](#local-setup) for the beginner-friendly Atlas steps:

   ```powershell
   Copy-Item backend\.env.example backend\.env
   ```

4. Start the app:

   ```powershell
   npm run dev
   ```

5. Open `http://localhost:3000`, choose **Log in** in the sidebar, and create an account to post or answer questions.

The app needs a MongoDB connection and JWT secret for sign-in and saved data. Image uploads are optional and need Cloudinary settings. Do not share or commit your `.env` file.

## Local setup

Requirements: Node.js 20.12 or later and npm.

```powershell
npm install
Copy-Item backend\.env.example backend\.env
```

Set the required values in `backend\.env` before using API features:

- `MONGODB_URI`: for the local MongoDB service, use `mongodb://localhost:27017/AcidLink`. The MongoDB server must be running; Compass alone is only a client. Use a reachable Atlas URI only when connecting to a remote database.
- `JWT_SECRET`: a private random value of at least 32 characters. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`: Cloudinary credentials for image uploads.

Keep `backend\.env` private; it is ignored by Git. Do not put production credentials in frontend code or commit them.

### Configure MongoDB Atlas (optional for local development)

1. Create a MongoDB Atlas account and a free cluster, then create a database user with a strong password. This database user is separate from your Atlas website login.
2. In **Network Access**, add your current development machine's public IP address. Avoid `0.0.0.0/0` except as a short-lived troubleshooting measure; remove it afterward.
3. In **Connect → Drivers**, copy the Node.js connection string. Replace the password placeholder and choose a database name, for example:

   ```text
   mongodb+srv://<database-user>:<url-encoded-password>@<cluster-host>/acadlink?retryWrites=true&w=majority
   ```

   URL-encode special characters in the database password.
4. Put the connection string into `backend\.env` as `MONGODB_URI`. Generate a separate JWT secret and put it in `JWT_SECRET`:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   `JWT_SECRET` must be at least 32 characters. Never reuse the example placeholder or commit `backend\.env`.

Cloudinary variables are only needed for the app's existing image-upload feature; they are not required to register or log in. Registration can take an optional HTTP(S) profile image URL.

### Run locally

Vite serves the React app at `http://localhost:5173` with hot reload and connects `/api/...` requests to the existing backend route handlers in the same development server:

```powershell
npm run dev
```

Open `http://localhost:5173`. To run the production Node.js server locally, build the frontend and start Node:

```powershell
npm run build
npm start
```

The server uses the `PORT` environment variable when provided, otherwise it listens on port 3000. API features require the MongoDB and JWT settings above; Cloudinary settings are needed for image uploads.

### Deploy to Vercel

The repository is configured for Vercel at the project root. Import the repository as a Vite application and set these environment variables in the Vercel project:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (optional, for uploads)

Use the following build settings:

- Build command: `npm run build`
- Output directory: `dist`

Vercel supplies the production runtime environment; do not set `NODE_ENV` manually during the build. The `MONGODB_URI` and `JWT_SECRET` values must be configured for Production (and Preview if previews need authenticated API access).

Vercel does not read `backend\.env`. Set these variables in the Vercel project settings and redeploy. For remote deployments, `MONGODB_URI` must point to a database reachable from Vercel (such as Atlas); never use `localhost`.

Vercel serves the React app and the catch-all API function under `api/`. Configure Atlas network access for Vercel or choose a database network policy that allows serverless connections. After the first deployment, promote an administrator using a trusted local or CI environment with `MONGODB_URI` configured.

### Test authentication

1. Choose **Log in** in the dashboard sidebar, switch to **Sign up**, complete the registration form, and submit. A successful registration creates the account, hashes the password with bcrypt, sets an HttpOnly JWT cookie, and signs you in.
2. Use **Sign out**, then choose **Log in** and sign in with the same email and password.
3. Refresh the page; the current-user endpoint should restore the signed-in navigation from the cookie.
4. While signed out, try to post, react, or open a private workspace section; the dashboard prompts you to log in. Browsing questions remains available.
5. To exercise validation, submit mismatched passwords, an invalid email, or a duplicate email; the form should display an error and should not create an invalid account.

The app uses same-origin relative `/api/...` requests, so no frontend API URL needs to be configured. For deployment on a Node.js host, use `npm run build` as the build command and `npm start` as the start command, then configure the required environment variables on that host.

After connecting Atlas, promote the initial administrator from a trusted terminal:

```powershell
npm run admin:promote -- admin@example.edu
```

The command loads `backend\.env` and requires `MONGODB_URI`. Admin role changes are stored in MongoDB; a role supplied by a browser request is never trusted.

## Available scripts

```powershell
npm run dev
npm start
npm run build
npm test -- --test-reporter=dot
npm run admin:promote -- admin@example.edu
```

## Project layout

- `frontend/src/App.jsx` and `frontend/src/styles/`: the AcadLink dashboard and its responsive styling.
- `frontend/src/lib/api.js`: shared browser helper for calling the backend.
- `frontend/index.html` and `frontend/vite.config.js`: frontend entry point and build configuration.
- `backend/server.js`: local Node.js server bootstrap.
- `backend/src/app.js`: HTTP application and frontend serving.
- `backend/src/config/`: backend paths and server configuration.
- `backend/src/controllers/`: API request dispatch.
- `backend/src/middleware/`: HTTP request and response helpers.
- `backend/src/routes/`: local API route discovery and registration.
- `backend/api/`: API handlers and Vercel-compatible route entrypoints. The file paths map to `/api/...` URLs.
- `backend/server/`: shared validation, authorization, database, and feature helpers.
- `backend/models/`: MongoDB data models.
- `backend/scripts/`: operational scripts, including initial admin promotion.

Authentication uses API handlers in `backend/api/auth/`, shared validation/session helpers in `backend/server/`, and the Mongoose `User` model in `backend/models/`. Password hashes and account roles are excluded from ordinary user serialization; the JWT is stored in an HttpOnly, SameSite=Lax cookie and is Secure in production.

## Current scope and verification

The dashboard includes problem search and posting, solution submission and approval, notifications, and private chat after solution approval. The backend also retains profile and administrator APIs. Private conversation APIs re-check membership and approved-solution access on the server.

Run `npm test -- --test-reporter=dot` and `npm run build` before deployment. Live database and image-upload flows require valid Atlas and Cloudinary credentials; these external integrations are not exercised by the local unit tests.
