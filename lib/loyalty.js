// Mud Coffee loyalty rules — pure logic, shared by API + tests.
// Rule: 9 visits within 6 months -> 10th visit free dish (cap ₹299).
// Mid reward at 4th visit: 10% off (max ₹100) on a later order.
// One visit per day per phone, only when order subtotal >= ₹299.
const RULES = { visitsNeeded: 9, midAt: 4, minBill: 299, cap: 299, midPercent: 10, midMaxOff: 100, windowMonths: 6 };
const DEMO_PHONES = { '9000000004': 4, '9000000007': 7, '9000000009': 9 };

function normalizeEmail(e) {
  const v = String(e || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 254 ? v : '';
}
function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : '';
}
// IST calendar date (YYYY-MM-DD) so "one visit per day" matches café local day.
function istDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
function addMonths(dateStr, months) {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Clamp to month-end (31 Aug + 6 months = 28/29 Feb, not 3 Mar).
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  const dt = new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
  return dt.toISOString().slice(0, 10);
}
function freshState(phone, today) {
  return { phone, customer_name: '', customer_email: '', visits: 0, total_visits: 0, cycle_started_on: today,
    last_visit_on: null, mid_reward_available: false, mid_reward_used: false,
    free_reward_available: false, updated_at: new Date().toISOString() };
}
function demoState(phone, today) {
  const v = DEMO_PHONES[phone]; if (!v) return null;
  const s = freshState(phone, today);
  s.customer_name = 'Demo customer'; s.customer_email = ''; s.visits = v; s.total_visits = v;
  // last visit yesterday so today's order can count / redeem cleanly
  const y = new Date(today + 'T00:00:00Z'); y.setUTCDate(y.getUTCDate() - 1);
  s.last_visit_on = y.toISOString().slice(0, 10);
  s.mid_reward_available = v >= RULES.midAt;
  s.free_reward_available = v >= RULES.visitsNeeded;
  return s;
}
// Expire a cycle older than 6 months (visits + unredeemed rewards reset).
function applyExpiry(state, today) {
  if (!state || !state.cycle_started_on) return state;
  if (today > addMonths(state.cycle_started_on, RULES.windowMonths)) {
    return { ...state, visits: 0, cycle_started_on: today, last_visit_on: null,
      mid_reward_available: false, mid_reward_used: false, free_reward_available: false, expired: true };
  }
  return state;
}
function statusOf(state, today) {
  const s = applyExpiry(state, today);
  return { phone: s.phone, customer_name: s.customer_name || '', customer_email: s.customer_email || '', visits: s.visits, visits_needed: RULES.visitsNeeded,
    visits_left: Math.max(0, RULES.visitsNeeded - s.visits),
    mid_reward_available: !!s.mid_reward_available, free_reward_available: !!s.free_reward_available,
    cycle_started_on: s.cycle_started_on, cycle_expires_on: addMonths(s.cycle_started_on, RULES.windowMonths),
    last_visit_on: s.last_visit_on, total_visits: s.total_visits || 0 };
}
// Process one placed order. redeem: '' | 'mid' | 'free'.
// Returns {state, visit_counted, reason, redeemed}. Throws on invalid redeem.
function applyOrder(inputState, { today, subtotal, redeem = '', name = '', email = '' }) {
  let s = applyExpiry({ ...inputState }, today);
  let redeemed = '';
  if (redeem === 'free') {
    if (!s.free_reward_available) throw new Error('Free dish is not unlocked yet for this number');
    redeemed = 'free';
    // Cycle resets; this same order can become visit 1 of the new cycle.
    s = { ...s, visits: 0, cycle_started_on: today, last_visit_on: null,
      mid_reward_available: false, mid_reward_used: false, free_reward_available: false };
  } else if (redeem === 'mid') {
    if (!s.mid_reward_available) throw new Error('Mid reward is not available for this number');
    redeemed = 'mid';
    s = { ...s, mid_reward_available: false, mid_reward_used: true };
  }
  let visit_counted = false, reason = '';
  if (s.free_reward_available) reason = 'free dish already unlocked — redeem it on this visit';
  else if (Number(subtotal) < RULES.minBill) reason = `order below ₹${RULES.minBill} minimum for a visit`;
  else if (s.last_visit_on === today) reason = 'visit already counted today';
  else {
    visit_counted = true;
    s.visits += 1; s.total_visits = (s.total_visits || 0) + 1; s.last_visit_on = today;
    if (s.visits === 1) s.cycle_started_on = today;
    if (s.visits >= RULES.midAt && !s.mid_reward_used) s.mid_reward_available = true;
    if (s.visits >= RULES.visitsNeeded) s.free_reward_available = true;
  }
  if (name) s.customer_name = name;
  if (email) s.customer_email = email;
  s.updated_at = new Date().toISOString();
  delete s.expired;
  return { state: s, visit_counted, reason, redeemed };
}
function midDiscount(subtotal) {
  return Math.min(RULES.midMaxOff, Math.round(Number(subtotal) * RULES.midPercent / 100));
}
function freeLinePrice(dishPrice, cap = RULES.cap) {
  return Math.max(0, Number(dishPrice) - Number(cap || RULES.cap));
}
module.exports = { RULES, DEMO_PHONES, normalizePhone, normalizeEmail, istDate, addMonths, freshState, demoState, applyExpiry, statusOf, applyOrder, midDiscount, freeLinePrice };
