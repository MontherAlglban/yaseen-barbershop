-- YASEEN BARBERSHOP - Supabase/PostgreSQL schema
-- Run this entire file once in Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_he text not null,
  price numeric(10,2) not null check (price >= 0),
  duration_minutes integer not null default 30 check (duration_minutes between 15 and 240),
  icon text default '✂',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.working_days (
  weekday integer primary key check (weekday between 0 and 6),
  name_ar text not null,
  name_he text not null,
  is_open boolean not null default true,
  open_time time not null default '10:00',
  close_time time not null default '17:00',
  slot_minutes integer not null default 30 check (slot_minutes between 15 and 120)
);

create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  shop_name_ar text not null default 'ياسين',
  shop_name_he text not null default 'יאסין',
  tagline_ar text not null default 'للحلاقة الرجالية',
  tagline_he text not null default 'מספרת גברים',
  hero_text_ar text not null default 'ستايلك يبدأ من هنا',
  hero_text_he text not null default 'הסטייל שלך מתחיל כאן',
  whatsapp_number text not null default '972535245543',
  phone_display text not null default '+972 53-524-5543',
  location_ar text not null default 'عرعرة النقب بجانب مشاوي أبو معروف',
  location_he text not null default 'ערערה בנגב, ליד מסעדת אבו מערוף',
  maps_query text not null default 'عرعرة النقب مشاوي ابو معروف',
  instagram_url text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.gallery (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  category text not null default 'adult' check (category in ('adult','kids','shop')),
  title_ar text default '',
  title_he text default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  customer_phone text not null,
  service_id uuid not null references public.services(id),
  booking_date date not null,
  booking_time time not null,
  status text not null default 'confirmed'
    check (status in ('confirmed','completed','cancelled','no_show')),
  notes text default '',
  source text not null default 'website' check (source in ('website','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz
);

-- Prevent two active bookings for the same time.
create unique index if not exists bookings_unique_active_slot
on public.bookings (booking_date, booking_time)
where status = 'confirmed';

-- Default services
insert into public.services (name_ar, name_he, price, duration_minutes, icon, sort_order)
select * from (values
  ('حلاقة شعر','תספורת',30,30,'✂',1),
  ('حلاقة شعر مع دقن','תספורת + זקן',50,30,'◉',2),
  ('حلاقة شعر للصغار','תספורת לילדים',25,30,'★',3)
) as v(name_ar,name_he,price,duration_minutes,icon,sort_order)
where not exists (select 1 from public.services);

-- Default working week: Sunday through Thursday open, Friday/Saturday closed.
insert into public.working_days (weekday,name_ar,name_he,is_open,open_time,close_time,slot_minutes)
values
(0,'الأحد','יום ראשון',true,'10:00','17:00',30),
(1,'الاثنين','יום שני',true,'10:00','17:00',30),
(2,'الثلاثاء','יום שלישי',true,'10:00','17:00',30),
(3,'الأربعاء','יום רביעי',true,'10:00','17:00',30),
(4,'الخميس','יום חמישי',true,'10:00','17:00',30),
(5,'الجمعة','יום שישי',false,'10:00','17:00',30),
(6,'السبت','שבת',false,'10:00','17:00',30)
on conflict (weekday) do nothing;

insert into public.site_settings (id)
values (1)
on conflict (id) do nothing;

-- Gallery rows use local website assets initially.
insert into public.gallery (image_url,category,title_ar,title_he,sort_order)
select * from (values
('/assets/gallery/adult-1.jpg','adult','قصة شعر رجالية','תספורת גברים',1),
('/assets/gallery/adult-2.jpg','adult','ستايل رجالي','סטייל גברים',2),
('/assets/gallery/kids-1.jpg','kids','حلاقة أطفال','תספורת ילדים',3),
('/assets/gallery/shop-1.jpg','shop','المحل','המספרה',4),
('/assets/gallery/shop-2.jpg','shop','ياسين للحلاقة','יאסין ברברשופ',5)
) as v(image_url,category,title_ar,title_he,sort_order)
where not exists (select 1 from public.gallery);

-- Public API access is only through the server secret key.
alter table public.services enable row level security;
alter table public.working_days enable row level security;
alter table public.site_settings enable row level security;
alter table public.gallery enable row level security;
alter table public.bookings enable row level security;

-- Optional storage bucket for gallery uploads from the admin dashboard.
insert into storage.buckets (id, name, public)
values ('gallery', 'gallery', true)
on conflict (id) do update set public = true;
