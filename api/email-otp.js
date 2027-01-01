// Email OTP at order time. Real route: Supabase Auth email OTP
// (signInWithOtp / verifyOtp equivalents over REST), called server-side with
// the anon key from Vercel env — no key ever reaches the browser, and the
// service-role key is never used here.
// If SUPABASE_ANON_KEY is not set, returns {configured:false} and the site
// shows a clearly-labelled on-screen demo code instead, so the demo never
// breaks. It never claims an email was sent when it was not.
const { body, sign, SUPABASE_URL, ANON_KEY, emailOtpConfigured } = require('../lib/db');
const L = require('../lib/loyalty');

async function authFetch(path, payload) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  return { ok: r.ok, status: r.status, data };
}
function friendlyError(status, data, action) {
  const msg = String((data && (data.msg || data.message || data.error_description || data.error)) || '');
  if (status === 429 || /rate|too many|once every/i.test(msg))
    return 'Too many OTP requests — please wait a minute and try again.';
  if (action === 'verify' && (status === 400 || status === 401 || status === 403))
    return 'Wrong or expired code — check the latest email and try again.';
  if (/signups? not allowed|otp_disabled|disabled/i.test(msg))
    return 'Email OTP is not enabled yet in Supabase (Authentication → Providers → Email).';
  return msg || 'Email OTP failed — please try again.';
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { action, name, phone: rawPhone, email: rawEmail, token } = body(req);
  const email = L.normalizeEmail(rawEmail);
  const phone = L.normalizePhone(rawPhone);
  const cleanName = String(name || '').trim().slice(0, 80);
  if (!cleanName) return res.status(400).json({ error: 'Enter your name' });
  if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  if (!email) return res.status(400).json({ error: 'Enter a valid email address' });

  if (!emailOtpConfigured()) {
    // Demo fallback only when real email OTP is not configured.
    return res.json({ configured: false, demo: true, email });
  }
  try {
    if (action === 'send') {
      const r = await authFetch('otp', { email, create_user: true });
      if (!r.ok) return res.status(r.status === 429 ? 429 : 400)
        .json({ error: friendlyError(r.status, r.data, 'send'), configured: true });
      return res.json({ configured: true, sent: true, email });
    }
    if (action === 'verify') {
      const code = String(token || '').trim();
      if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Enter the 6-digit code from your email' });
      const r = await authFetch('verify', { type: 'email', email, token: code });
      if (!r.ok) return res.status(400).json({ error: friendlyError(r.status, r.data, 'verify'), configured: true });
      // Short-lived signed proof binding verified email + phone + name.
      // /api/orders requires it whenever real email OTP is configured, so a
      // forged otp_verified flag alone cannot place an order.
      const verification_token = sign({ kind: 'email_otp', email, phone, name: cleanName, exp: Date.now() + 30 * 60000 });
      return res.json({ configured: true, verified: true, email, verification_token });
    }
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    return res.status(502).json({ error: 'Could not reach the email OTP service — check connection and try again.', configured: true });
  }
};
