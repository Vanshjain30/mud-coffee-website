# Mud Coffee 3D Menu — synced website (laptop + mobile)

One website link. Dishes, categories, tables, orders, team and settings live in a
Supabase Postgres database, so **an edit on laptop appears on mobile and vice versa**
(menu auto-refreshes; Admin refreshes on open/Refresh). Nothing important is stored
in localStorage.

Stack (free tiers, no build step):
- Frontend: `index.html` + `styles.css` + `app.js` (model-viewer for 3D/AR)
- Backend: Vercel serverless functions in `/api` (menu, orders, auth, admin, upload)
- Database + file storage: Supabase (Postgres + Storage bucket `menu-media`)
- Admin password is checked **server-side** against `ADMIN_PASSWORD_HASH` (SHA-256).
  The Supabase service-role key exists only in Vercel env vars, never in the browser.

Default admin password: `Mudcoffee@123` — open Admin by tapping the **M** logo 5 times
or adding `#admin` to the link. Customers see no Admin button and need no login.

---

## Deploy in ~15 minutes (exact steps)

### 1. Create the free Supabase project
1. Go to https://supabase.com → **Start your project** → sign up (GitHub/Google/email).
2. **New project** → name: `mud-coffee` → set a database password (save it) →
   region: **Mumbai (ap-south-1)** if available → **Create new project**. Wait ~2 min.
3. Left sidebar → **SQL Editor** → **New query**.
4. Open `supabase/schema-and-seed.sql` from this folder, copy **all** of it, paste, click **Run**.
   This creates tables, the public `menu-media` storage bucket, and seeds the 18-dish demo menu.
5. Left sidebar → **Project Settings → API**. Copy:
   - **Project URL** → this is `SUPABASE_URL`
   - **service_role key** (under Project API keys) → this is `SUPABASE_SERVICE_ROLE_KEY`
     ⚠️ Never share this key publicly or put it in frontend code.

### 2. Put this folder on GitHub (easiest Vercel import)
1. Go to https://github.com → sign up / log in → **New repository** → name `mud-coffee-3d-menu` → **Create**.
2. On the repo page: **uploading an existing file** → drag in **all files/folders from this
   `mud-coffee-website` folder** (including `api`, `lib`, `assets`, `supabase`) → **Commit changes**.
   (Or use Git: `git init && git add . && git commit -m "Mud Coffee" && git branch -M main && git remote add origin <repo-url> && git push -u origin main`)

### 3. Deploy free on Vercel
1. Go to https://vercel.com → **Sign Up** → **Continue with GitHub**.
2. **Add New… → Project** → Import `mud-coffee-3d-menu`.
3. Framework Preset: **Other**. Leave build/output settings empty (no build step).
4. Before deploying, open **Environment Variables** and add all four from `.env.example`:
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role key
   - `ADMIN_PASSWORD_HASH` = `8a067b654f7675e7df408f1cb56d134caf65ac043e266db8666e718fcf6d117b`
   - `ADMIN_SESSION_SECRET` = any long random text (30+ characters)
5. Click **Deploy**. Wait ~1 minute. Vercel gives your link, like
   `https://mud-coffee-3d-menu.vercel.app` — **this is the one link for laptop + mobile + café owners.**

### 4. Verify sync (2 minutes)
1. Open the link on laptop and on mobile.
2. On laptop: tap **M** logo 5 times → password `Mudcoffee@123` → Menu & 3D → edit Loaded Nachos price → Save.
3. Refresh mobile (or wait 30s): price must match. Edit back on mobile, check laptop.
4. Admin → Tables & QR → Download QR PNG for each table, print and place on tables.
   Scanning opens the menu with that table pre-selected.
5. Admin → Settings → set café name/logo/address if needed. Share button copies the link.

### Changing the admin password later
Hash the new password (`printf %s 'NewPassword' | sha256sum` on Mac/Linux, or any
SHA-256 generator), update `ADMIN_PASSWORD_HASH` in Vercel → Settings → Environment
Variables, then **Deployments → ⋯ → Redeploy**. Do this before giving the link to a real café.

### Adding 3D models
Admin → Menu & 3D → Edit dish → Upload GLB (and USDZ for best iPhone AR) → set
Model scale so AR shows true portion size → Save. Files go to Supabase Storage
(`menu-media`, max 8 MB each — compress large GLBs first). Blueberry Cheesecake
already ships with `assets/cheesecake.glb` (rotatable 3D + View on My Table AR:
Quick Look on iPhone, Scene Viewer on Android). Only dishes with a real model get
the **3D & AR** badge.

### Costs / limits (free tiers)
- Vercel Hobby: free for personal/small projects. Supabase Free: 500 MB database,
  1 GB storage — plenty for menus. No payment details are used by this code.
- If Supabase env vars are missing, the site runs in clearly-labelled **Demo data**
  mode (menu visible, Admin saves disabled) so you can preview before connecting.

### Local preview
`python3 -m http.server 8000` in this folder → http://localhost:8000 (demo mode).
Full local API: `npx vercel dev` with a `.env.local` copied from `.env.example`.
