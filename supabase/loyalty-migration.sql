-- Mud Coffee Loyalty — run ONCE in Supabase SQL Editor (additive, safe to re-run)
-- Rule: 9 visits within 6 months -> 10th visit free dish (cap ₹299).
-- Mid reward at 4th visit: 10% off (max ₹100). One visit/day/phone, min bill ₹299.
create table if not exists public.loyalty_customers(
  phone text primary key,
  customer_name text default '',
  customer_email text default '',
  visits int not null default 0,
  total_visits int not null default 0,
  cycle_started_on date not null default current_date,
  last_visit_on date,
  mid_reward_available boolean not null default false,
  mid_reward_used boolean not null default false,
  free_reward_available boolean not null default false,
  last_order_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.loyalty_customers enable row level security;
-- No public policies: browser never talks to Supabase directly; Vercel API uses service-role key.

alter table public.orders add column if not exists customer_phone text default '';
alter table public.orders add column if not exists customer_email text default '';
-- Existing installs: add email to loyalty customers (safe to re-run)
alter table public.loyalty_customers add column if not exists customer_email text default '';
alter table public.orders add column if not exists loyalty_discount numeric not null default 0;
alter table public.orders add column if not exists loyalty_note text default '';

alter table public.settings add column if not exists loyalty_free_dish_id bigint;
alter table public.settings add column if not exists loyalty_cap numeric not null default 299;

-- Demo customers so the owner can see every state immediately (delete in Admin > Loyalty anytime):
-- 9000000004 = 4 visits, mid reward ready · 9000000007 = 7 visits · 9000000009 = 9 visits, free dish unlocked
insert into public.loyalty_customers(phone,customer_name,visits,total_visits,cycle_started_on,last_visit_on,mid_reward_available,free_reward_available)
values
 ('9000000004','Demo customer',4,4,current_date,current_date-1,true,false),
 ('9000000007','Demo customer',7,7,current_date,current_date-1,true,false),
 ('9000000009','Demo customer',9,9,current_date,current_date-1,true,true)
on conflict(phone) do nothing;

-- Takeaway columns (online payment only; demo payment status until real gateway)
alter table public.orders add column if not exists order_type text not null default 'dine_in';
alter table public.orders add column if not exists pickup_time timestamptz;
alter table public.orders add column if not exists pickup_code text default '';
alter table public.orders add column if not exists payment_status text default '';

-- Email OTP identity (2027-01-01): name + mobile + email stored per customer.
-- (Columns above are additive; re-running this whole file is safe.)
