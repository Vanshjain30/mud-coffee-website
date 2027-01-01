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
or adding `#admin` to the link. Customers see no Admin button and need no login to browse; at order time they verify an email OTP (below).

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
4. Before deploying, open **Environment Variables** and add all five from `.env.example`:
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role key
   - `SUPABASE_ANON_KEY` = anon/public key (enables real email OTP; used server-side only)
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

## Games v3 (Play button) — premium look + real multi-phone sync
- `games.js` + `games.css` lazy-load only when a customer taps **🎮 Play**;
  menu/3D/order download nothing extra and do not lag.
- Solo vs AI (local bot, offline after first load, balanced ~50-50):
  Ludo (classic 15x15 board, coloured quadrants/pawns, star safe cells),
  Fruit Slice (fruit +10, bomb -30, small floating score popups),
  Uno-type Cards (table scene, opponents show card backs only, fanned hand,
  Pick-a-card pile), Penalty Shootout (stadium, goal+net, visible keeper who
  dives, drag-to-aim + trajectory), 2048, Draw & Guess vs AI.
- Draw & Guess: the word is given by the system/AI from a large built-in
  word list (categories), never by the host; drawer sees it clearly,
  guessers see blanks + category, 60s timer, guesses sync live.
- Tambola: host's called number shows BIG in the centre on every phone,
  with last-10 history.
- Friends + Table vs Table are REAL multi-phone sync: host creates a room
  code / invite link (`#play=CODE&mode=friends`), guests join from their own
  phones, player list, names, table numbers, game state, scores and the table
  leaderboard sync live. Host phone is authoritative (dice/deck/caller);
  guests send actions. Uno hands, Tambola tickets and the Draw & Guess word
  are sent on per-player topics, not in the public state.
- Transport: MQTT-over-WebSocket via public demo brokers (EMQX, Eclipse,
  HiveMQ, Mosquitto fallbacks), `mqtt.js` CDN + `games-sync.js` loaded only
  when a multiplayer tab is opened. No signup, payment or secrets.
- DEMO LIMITS (honest): public brokers are shared and unauthenticated —
  anyone who knows/guesses the room code can join or read the room, there is
  no uptime guarantee, and some café Wi-Fi may block non-443 ports (the
  Eclipse 443 fallback helps). Winner coupon is a demo code the owner
  confirms at billing; the app does not auto-discount. Host leaving pauses
  the room; a guest can tap "Become host" (Uno/Draw/Tambola restart).
- Production step before selling games as a paid feature: move transport to
  Supabase Realtime (anon key + RLS, room-scoped policies) or a private MQTT
  broker with per-room credentials. Do not put service-role keys in frontend.

### QA glitch-fix pass (2026-12-28 evening)
Fixed: Ludo base tokens now visible/tappable (solo + sync) and no dice re-roll;
closed games overlay no longer reopens on sync updates; room switching
re-subscribes correctly; Draw & Guess guess input keeps focus while strokes
sync; Fruit timers stop on leave/end; Penalty locks after finish; host
takeover restarts Quiz too; lobby name/table inputs survive live updates;
mobile topbar fits 390px (Share hidden on small screens); 2048 swipe no
longer scrolls the page; MQTT CDN fallback added.

## Games v4 (Ludo King flow + official-style Uno)
- **Ludo:** SELECT PLAYERS 2/3/4 → SELECT YOUR COLOR (pin pawns) → PLAY.
  Four pawns per player on the classic 15×15 board, names + dice box at each
  player's corner, tap dice (animated roll), movable pawns pulse,
  pawn walks step-by-step, capture/safe-star/
  home-column/exact finish, extra turn on 6/capture/finish, three
  consecutive 6s forfeits the turn, finish rankings. Solo fills with smart
  bots; Friends/Table host picks player count + bots-fill, guests pick their
  colour in the lobby (no duplicates), bots fill empty seats.
- **Uno-type Cards:** official-app style table (opponents top/left/right with
  avatars + card backs + counts, direction arrows, discard + draw pile,
  fanned hand, playable cards glow/lift, turn glow). Rules: match
  colour/number/action, Skip, Reverse (acts as Skip in 2P), +2, Wild,
  Wild +4, draw-then-play-or-pass, UNO! button when 1 card left
  (forget = +2 penalty), winner scores opponents' hand points.
  2/3/4 players solo vs bots and in sync rooms (private hands).
- Still lazy-loaded, original CSS/SVG art only, no copied logos/assets.
  Sync transport unchanged (public demo MQTT brokers; production step =
  Supabase Realtime/private MQTT before selling).

## Games v5 (Ludo board/dice fix)
- **Board orientation fixed:** Red top-left, Green top-right, Yellow
  bottom-right, Blue bottom-left — neat 15x15 grid, white home boxes with
  2x2 spots, large pin pawns, coloured home columns/start cells, arrows,
  star safe cells, centre triangles. Inactive quadrant = grey spots only.
- **Colour mapping fixed:** player name plate + dice + pawns + quadrant
  always the same colour (e.g. Yellow chosen = bottom-right plate/dice,
  yellow pawns in yellow home). Bots/unpicked seats take remaining colours
  clockwise around the board; sync guests' lobby colour choice is honoured.
- **Dice fixed:** pips always visible (starts at 1), tap rolls with face
  animation ~0.6s and always resolves (old bug: re-render cleared the roll
  timer, dice stuck while rolling). Bot dice animate the same.

## Games v6 (pawn placement, Uno centre card, all-English)
- **Ludo pawns:** base pawns exactly centred on home spots, larger/clearer
  pin pawns centred on track cells, multiple pawns on one cell shown in a
  mini-grid (never hidden under each other), movable pawns pulse with a
  ring, premium board frame/shadow, neat name/dice plates. Colour/dice
  behaviour from v5 unchanged.
- **Uno centre card:** discard is large, fully opaque and vivid in its
  actual colour (red card = red) with white oval, bold symbol, white
  border, shadow and the previous card peeking behind. Fixed iOS
  disabled-button wash-out. Pick pile is a neat stack of card backs
  labelled "Pick a card". Colour chip matches the discard.
- **Uno table:** flat green replaced with premium deep teal/navy radial
  felt, subtle ring/vignette, opaque vivid cards, readable fanned hand,
  distinct avatar colours, clear turn glow and direction arrows.
- **All English:** every user-visible games string (hub, solo, friends,
  table, lobby, all games, messages, buttons, Truth/Dare and Quiz
  content) converted from Hinglish to clean English.

## Games v7 (pawn on the dot, Uno bot thinking + card flight)
- **Ludo pawns on the dot:** pawn anchoring fixed — the pawn's base ellipse
  centre sits exactly on the home-spot/cell centre (pin body stands above
  it), in every quadrant and on track cells. Home spots realigned to the
  pawn coordinates (white box inset 0.7 cells, spot centres at 1.85/4.15
  cells), same-cell mini-grid symmetric around the cell centre, movable
  pulse ring centred on the base dot.
- **Uno bots think 1-3 seconds:** random 1-3s thinking time with animated
  thinking dots on the bot avatar (solo + sync rooms), then the card flies
  from the bot to the centre discard, flipping from back to face and
  landing with rotation/scale before the turn advances. Human cards also
  fly smoothly to the discard. Input is locked during the flight so no
  double moves; timers clean up on leave.
- **All English:** remaining lobby/Truth-or-Dare strings converted too.

## Games v8 (clean Ludo pawns, Draw & Guess round loop)
- **Ludo:** the "Select your token to move" banner is removed (movable pawn
  pulse is enough). The huge white/beige oval plate under movable pawns is
  gone — pawns are clean pins on a transparent background with only the small
  coloured base ring on the dot and a small thin transparent pulse ring.
- **Draw & Guess round loop fixed (solo + friends/table sync):** correct
  guess or timeout now shows a reveal ("Correct! … word was X" / "Time up!
  Word was X") with scores on every phone, pauses briefly, then the next
  person draws with a new AI word, blank canvas, timer reset and cleared
  guess chat — repeating until everyone has drawn twice, then final scores.
  Root cause: the sync partial-update path kept the old screen after the
  drawer changed, so the new drawer never got a working canvas/word.

## Premium dark luxury interface (2026-12-29)
Black + gold redesign: dark cafe hero ("A 3D Menu Experience"), gold nav pill (Home/Menu/Our Story/Contact), Play Games button, Select Table, category sidebar with search, dark gold-bordered dish cards, featured View in 3D panel (desktop right, mobile stacked), cart bar with Proceed to Checkout. All functionality preserved: Supabase dishes, cart/order/table, hidden Admin, games lazy-loaded only on Play. Swiggy-style backup kept separately; revert by re-uploading its index.html/styles.css/app.js.

## Premium mobile layout + hero image (2026-12-29)
Mobile (<=640px) app layout: gold logo + cart badge + hamburger (nav with
Play Games / Our Story / Contact / Select Table / Share / Owner Admin),
compact hero over `assets/hero-coffee.jpg` (110 KB premium black MUD COFFEE
cup, latte art, steam, dark gold cafe; cup right, dark left for text —
also desktop hero background), badges pill row, search + veg filter button,
horizontal category pills, 2-column dish cards with heart + 3D badge + gold
add button, View in AR banner (Try Now opens first 3D dish), fixed bottom
nav (Home / Search / centre Play Games / Cart badge / More) with safe-area
padding. Upload must include the `assets` folder (`assets/hero-coffee.jpg`)
along with index.html/styles.css/app.js/README.md.

## Light premium interface fix (2026-12-29)
User feedback on the dark interface: the decorative round ellipse/ring under
the featured dish is removed, dish photos were half-cut, and the background
was too dark. Now: warm cream/ivory background, white cards, dark brown
text, gold accents/buttons; hero keeps `assets/hero-coffee.jpg` under a light
cream overlay (cup right, readable headline left). Dish photos use
`object-fit: contain` on a light cream stage in menu cards, the featured
View in 3D panel, the mobile View in AR banner and the dish sheet, so the
full dish/plate is always visible and never cropped. Organised mobile
layout, Play Games, cart/order/table, hidden Admin and games lazy-load are
unchanged. Upload `index.html`, `styles.css`, `app.js`, `README.md` plus the
whole `assets` folder (`assets/hero-coffee.jpg`).

## Mobile-only simple layout fix (2026-12-29)
PC/desktop is good and unchanged — this fix is a single appended
`@media (max-width:640px)` block in `styles.css` only (index.html/app.js
untouched, desktop CSS byte-identical). Mobile cards were huge 1-column with
horizontal overflow (hero badges row was sized to 100vw inside a narrower
hero). Now on phones: no side scroll, compact hero, badges/search/pills fit,
exactly 2-column small dish cards (10px gap, 4:3 contain photos, 13px names,
32px add button), compact View in AR banner, featured panel hidden, bottom
nav fits with content padding. Upload `index.html`, `styles.css`, `app.js`,
`README.md` plus the whole `assets` folder (`assets/hero-coffee.jpg`).

## Update 2026-12-29 — blank space, badges, category filter
- Removed excess blank space: mobile menu is a simple block layout (no grid
  rows), hidden featured panel takes zero height, footer padding reduced,
  View in AR banner now sits before Our Story, footer is last, only ~90px
  bottom-nav safe padding remains. Overscroll blank disabled.
- 3D & AR badge/button only for dishes with a real .glb model URL.
- Category pills/sidebar: tap filters dishes, active state moves, search
  clears, page scrolls to the results heading.

## Loyalty + Takeaway + Email OTP — 2027-01-01
Identity at order time (dine-in and takeaway): **name + mobile number +
email**. Browsing menu/3D/games needs no login. The OTP is emailed (free —
no SMS cost); the mobile number is the loyalty key, and name + number +
email are stored with the order and in Admin → Loyalty, so the owner builds
a customer list with every order.
- **Real email OTP route:** `/api/email-otp` calls Supabase Auth email OTP
  (`signInWithOtp`/`verifyOtp` equivalents) server-side using
  `SUPABASE_ANON_KEY` from Vercel env. No key reaches the browser; the
  service-role key is never used for OTP. After Supabase verifies the
  6-digit code, the server issues a 30-minute signed token bound to
  name+phone+email, and `/api/orders` requires it — a forged
  `otp_verified` flag alone cannot place an order in real mode.
- **Demo fallback only when not configured:** if `SUPABASE_ANON_KEY` is
  missing in Vercel, the site shows a clearly-labelled 6-digit demo code
  on screen and says no email was sent, so the demo never breaks. In that
  mode the server accepts the client flag (demo trust limitation). Add the
  anon key + dashboard steps below to switch to real email; errors/rate
  limits are shown honestly and never fall back silently.
- **Loyalty:** 9 visits within 6 months → 10th visit free dish (owner-chosen
  mocktail/pasta, capped at ₹299; if the dish costs more, customer pays only
  the difference). 4th visit → 10% off reward (max ₹100) on a later order.
  One visit per day per mobile number, only when order subtotal is ₹299+.
  Redeeming the free dish resets the cycle (that order can count as visit 1).
  Progress dots + rewards show in the cart and after ordering. Admin →
  **Loyalty** tab: customer list (name, phone, email, visits, last visit,
  reward status), free-dish/cap settings, demo reset, remove customer.
  Admin Orders show name, phone and email.
- **Demo numbers** (seeded by the SQL, also work on-device before SQL; use
  any name + any email you can read, or the demo code if email OTP is not
  configured yet): `9000000004` = 4 visits, 10% off ready ·
  `9000000007` = 7 visits · `9000000009` = 9 visits, free dish unlocked.
- **Takeaway:** Dine-in/Takeaway toggle in cart. Takeaway = verified
  identity + pickup time (ASAP ~20 min or slots) + **online payment only**
  (demo UPI/card step, clearly labelled, no COD anywhere, no real card
  details collected). After payment: pickup code (e.g. MC-4821), status
  steps Order received → Preparing → Ready for pickup, ready-by time.
  One-tap "Reorder last takeaway" (saved on the customer's phone).
  Admin orders show type, pickup code/time and "Paid online (demo)".
  Real payment gateway (e.g. Razorpay ~2%) is added at client onboarding.
- **One Supabase SQL step:** run `supabase/loyalty-migration.sql` once in
  the Supabase SQL Editor (additive, safe to re-run: `loyalty_customers`
  incl. `customer_email`, order columns `customer_phone/customer_email/
  loyalty_discount/loyalty_note/order_type/pickup_time/pickup_code/
  payment_status`, settings `loyalty_free_dish_id/loyalty_cap`, demo rows).
  Also appended to `supabase/schema-and-seed.sql` for fresh setups.
  **Before the SQL is run**, orders still go through and loyalty progress
  is kept on the customer's phone (demo fallback); only the seeded demo
  numbers can redeem a reward in that state.

### Turn on REAL email OTP (owner, one time, ~10 minutes)
1. Supabase Dashboard → **Project Settings → API** → copy the **anon /
   public** key → Vercel → Project → Settings → Environment Variables →
   add `SUPABASE_ANON_KEY` → **Redeploy** (Deployments → ⋯ → Redeploy).
2. Supabase → **Authentication → Providers → Email**: enable the Email
   provider and email sign-ups; set **Email OTP length = 6** (expiry
   3600s default is fine). Save.
3. Supabase → **Authentication → Email Templates**: edit **Magic Link**
   AND **Confirm sign up** templates so the body shows the code, e.g.
   `<h2>Your Mud Coffee OTP</h2><p>Enter this code to place your order: <strong>{{ .Token }}</strong></p>`
   Without `{{ .Token }}` the email contains a link instead of a code and
   the 6-digit entry will not work. (New customers get the Confirm sign up
   template first, returning customers get Magic Link — both need it.)
4. Supabase → **Authentication → URL Configuration**: set **Site URL** to
   the live site (e.g. `https://mud-coffee-menu.vercel.app`). The code
   flow itself does not redirect, but templates reference the site URL.
5. **Custom SMTP for real customers (important):** Supabase's built-in
   email service is rate-limited and only delivers to project team members
   — real café customers will not receive OTPs through it. Before launch,
   set up custom SMTP (Authentication → Emails → SMTP Settings) with a
   provider such as Resend/Brevo/SES (free tiers exist; a verified sending
   domain is normally required). Until then, test only with team-member
   email addresses.
6. Test: place a test order with your own email → code arrives → verify →
   order appears in Admin with name, phone, email. Wrong/expired code and
   resend-too-fast show clear errors (Supabase allows ~1 OTP/minute/email).
