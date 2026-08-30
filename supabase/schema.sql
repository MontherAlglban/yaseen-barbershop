-- =========================================================
-- YASEEN BARBERSHOP
-- Secure Supabase / PostgreSQL Schema
--
-- Designed for:
-- Node.js / Express backend
-- Supabase service secret used ONLY on the server
-- RLS enabled
-- Direct anon/authenticated table access blocked
-- =========================================================


begin;


-- =========================================================
-- EXTENSIONS
-- =========================================================

create extension if not exists pgcrypto;



-- =========================================================
-- SERVICES
-- =========================================================

create table if not exists public.services (

  id uuid
    primary key
    default gen_random_uuid(),

  name_ar text
    not null,

  name_he text
    not null,

  price numeric(10,2)
    not null
    default 0,

  duration_minutes integer
    not null
    default 30,

  icon text
    not null
    default '✂',

  sort_order integer
    not null
    default 0,

  active boolean
    not null
    default true,

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()

);


-- =========================================================
-- WORKING DAYS
-- =========================================================

create table if not exists public.working_days (

  weekday integer
    primary key,

  name_ar text
    not null,

  name_he text
    not null,

  is_open boolean
    not null
    default true,

  open_time time
    not null
    default '10:00',

  close_time time
    not null
    default '17:00',

  slot_minutes integer
    not null
    default 30

);



-- =========================================================
-- SITE SETTINGS
-- =========================================================

create table if not exists public.site_settings (

  id integer
    primary key
    default 1,

  shop_name_ar text
    not null
    default 'ياسين',

  shop_name_he text
    not null
    default 'יאסין',

  tagline_ar text
    not null
    default 'للحلاقة الرجالية',

  tagline_he text
    not null
    default 'מספרת גברים',

  hero_text_ar text
    not null
    default 'ستايلك يبدأ من هنا',

  hero_text_he text
    not null
    default 'הסטייל שלך מתחיל כאן',

  whatsapp_number text
    not null
    default '972535245543',

  phone_display text
    not null
    default '+972 53-524-5543',

  location_ar text
    not null
    default 'عرعرة النقب بجانب مشاوي أبو معروف',

  location_he text
    not null
    default 'ערערה בנגב, ליד מסעדת אבו מערוף',

  maps_query text
    not null
    default 'عرعرة النقب مشاوي ابو معروف',

  instagram_url text
    not null
    default '',

  updated_at timestamptz
    not null
    default now()

);



-- =========================================================
-- GALLERY
-- =========================================================

create table if not exists public.gallery (

  id uuid
    primary key
    default gen_random_uuid(),

  image_url text
    not null,

  category text
    not null
    default 'adult',

  title_ar text
    not null
    default '',

  title_he text
    not null
    default '',

  sort_order integer
    not null
    default 0,

  active boolean
    not null
    default true,

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now()

);


-- Add updated_at if this project was created using the old schema.

alter table public.gallery
  add column if not exists updated_at timestamptz
  not null default now();



-- =========================================================
-- BOOKINGS
-- =========================================================

create table if not exists public.bookings (

  id uuid
    primary key
    default gen_random_uuid(),

  customer_name text
    not null,

  customer_phone text
    not null,

  service_id uuid
    not null
    references public.services(id)
    on update restrict
    on delete restrict,

  booking_date date
    not null,

  booking_time time
    not null,

  status text
    not null
    default 'confirmed',

  notes text
    not null
    default '',

  source text
    not null
    default 'website',

  created_at timestamptz
    not null
    default now(),

  updated_at timestamptz
    not null
    default now(),

  cancelled_at timestamptz

);



-- =========================================================
-- ADMIN AUDIT LOG
-- =========================================================

create table if not exists public.admin_audit_logs (

  id uuid
    primary key
    default gen_random_uuid(),

  action text
    not null,

  actor text,

  entity_type text,

  entity_id text,

  metadata jsonb
    not null
    default '{}'::jsonb,

  created_at timestamptz
    not null
    default now()

);



-- =========================================================
-- SECURITY CONSTRAINTS
--
-- Added through DO blocks so the script can also upgrade
-- an existing project without dropping tables.
-- =========================================================


-- -----------------------
-- SERVICES CONSTRAINTS
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'services_name_ar_length_check'
      and conrelid = 'public.services'::regclass
  ) then

    alter table public.services
      add constraint services_name_ar_length_check
      check (
        char_length(name_ar) between 1 and 100
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'services_name_he_length_check'
      and conrelid = 'public.services'::regclass
  ) then

    alter table public.services
      add constraint services_name_he_length_check
      check (
        char_length(name_he) between 1 and 100
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'services_price_range_check'
      and conrelid = 'public.services'::regclass
  ) then

    alter table public.services
      add constraint services_price_range_check
      check (
        price >= 0
        and price <= 10000
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'services_duration_check'
      and conrelid = 'public.services'::regclass
  ) then

    alter table public.services
      add constraint services_duration_check
      check (
        duration_minutes between 5 and 240
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'services_icon_length_check'
      and conrelid = 'public.services'::regclass
  ) then

    alter table public.services
      add constraint services_icon_length_check
      check (
        char_length(icon) <= 10
      );

  end if;

end
$$;



-- -----------------------
-- WORKING DAYS
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'working_days_weekday_check'
      and conrelid = 'public.working_days'::regclass
  ) then

    alter table public.working_days
      add constraint working_days_weekday_check
      check (
        weekday between 0 and 6
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'working_days_slot_check'
      and conrelid = 'public.working_days'::regclass
  ) then

    alter table public.working_days
      add constraint working_days_slot_check
      check (
        slot_minutes between 15 and 120
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'working_days_time_order_check'
      and conrelid = 'public.working_days'::regclass
  ) then

    alter table public.working_days
      add constraint working_days_time_order_check
      check (
        not is_open
        or open_time < close_time
      );

  end if;

end
$$;



-- -----------------------
-- SITE SETTINGS
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'site_settings_single_row_check'
      and conrelid = 'public.site_settings'::regclass
  ) then

    alter table public.site_settings
      add constraint site_settings_single_row_check
      check (
        id = 1
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'site_settings_whatsapp_check'
      and conrelid = 'public.site_settings'::regclass
  ) then

    alter table public.site_settings
      add constraint site_settings_whatsapp_check
      check (
        whatsapp_number ~ '^[0-9]{8,15}$'
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'site_settings_instagram_check'
      and conrelid = 'public.site_settings'::regclass
  ) then

    alter table public.site_settings
      add constraint site_settings_instagram_check
      check (
        instagram_url = ''
        or instagram_url ~* '^https://([a-z0-9-]+\.)*instagram\.com(/|$)'
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'site_settings_text_length_check'
      and conrelid = 'public.site_settings'::regclass
  ) then

    alter table public.site_settings
      add constraint site_settings_text_length_check
      check (
        char_length(shop_name_ar) <= 300
        and char_length(shop_name_he) <= 300
        and char_length(tagline_ar) <= 300
        and char_length(tagline_he) <= 300
        and char_length(hero_text_ar) <= 300
        and char_length(hero_text_he) <= 300
        and char_length(phone_display) <= 300
        and char_length(location_ar) <= 300
        and char_length(location_he) <= 300
        and char_length(maps_query) <= 300
        and char_length(instagram_url) <= 1000
      );

  end if;

end
$$;



-- -----------------------
-- GALLERY
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'gallery_category_check'
      and conrelid = 'public.gallery'::regclass
  ) then

    alter table public.gallery
      add constraint gallery_category_check
      check (
        category in (
          'adult',
          'kids',
          'shop'
        )
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'gallery_image_url_check'
      and conrelid = 'public.gallery'::regclass
  ) then

    alter table public.gallery
      add constraint gallery_image_url_check
      check (
        image_url ~ '^/assets/[A-Za-z0-9/_\-.%]+$'
        or image_url ~* '^https://'
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'gallery_text_length_check'
      and conrelid = 'public.gallery'::regclass
  ) then

    alter table public.gallery
      add constraint gallery_text_length_check
      check (
        char_length(image_url) <= 1000
        and char_length(title_ar) <= 100
        and char_length(title_he) <= 100
      );

  end if;

end
$$;



-- -----------------------
-- BOOKINGS
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_customer_name_check'
      and conrelid = 'public.bookings'::regclass
  ) then

    alter table public.bookings
      add constraint bookings_customer_name_check
      check (
        char_length(customer_name) between 2 and 80
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_phone_check'
      and conrelid = 'public.bookings'::regclass
  ) then

    alter table public.bookings
      add constraint bookings_phone_check
      check (
        customer_phone ~ '^\+?[0-9]{8,15}$'
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_status_check_secure'
      and conrelid = 'public.bookings'::regclass
  ) then

    alter table public.bookings
      add constraint bookings_status_check_secure
      check (
        status in (
          'confirmed',
          'completed',
          'cancelled',
          'no_show'
        )
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_source_check_secure'
      and conrelid = 'public.bookings'::regclass
  ) then

    alter table public.bookings
      add constraint bookings_source_check_secure
      check (
        source in (
          'website',
          'admin'
        )
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_notes_length_check'
      and conrelid = 'public.bookings'::regclass
  ) then

    alter table public.bookings
      add constraint bookings_notes_length_check
      check (
        char_length(notes) <= 500
      );

  end if;

end
$$;



-- -----------------------
-- AUDIT LOG
-- -----------------------

do $$
begin

  if not exists (
    select 1
    from pg_constraint
    where conname = 'admin_audit_action_length_check'
      and conrelid = 'public.admin_audit_logs'::regclass
  ) then

    alter table public.admin_audit_logs
      add constraint admin_audit_action_length_check
      check (
        char_length(action) between 1 and 100
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'admin_audit_actor_length_check'
      and conrelid = 'public.admin_audit_logs'::regclass
  ) then

    alter table public.admin_audit_logs
      add constraint admin_audit_actor_length_check
      check (
        actor is null
        or char_length(actor) <= 120
      );

  end if;


  if not exists (
    select 1
    from pg_constraint
    where conname = 'admin_audit_entity_length_check'
      and conrelid = 'public.admin_audit_logs'::regclass
  ) then

    alter table public.admin_audit_logs
      add constraint admin_audit_entity_length_check
      check (
        (
          entity_type is null
          or char_length(entity_type) <= 100
        )
        and
        (
          entity_id is null
          or char_length(entity_id) <= 120
        )
      );

  end if;

end
$$;



-- =========================================================
-- UPDATED_AT TRIGGER
-- =========================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$

begin

  new.updated_at =
    now();

  return new;

end;

$$;



drop trigger if exists
  services_set_updated_at
  on public.services;

create trigger services_set_updated_at
before update
on public.services
for each row
execute function public.set_updated_at();



drop trigger if exists
  bookings_set_updated_at
  on public.bookings;

create trigger bookings_set_updated_at
before update
on public.bookings
for each row
execute function public.set_updated_at();



drop trigger if exists
  site_settings_set_updated_at
  on public.site_settings;

create trigger site_settings_set_updated_at
before update
on public.site_settings
for each row
execute function public.set_updated_at();



drop trigger if exists
  gallery_set_updated_at
  on public.gallery;

create trigger gallery_set_updated_at
before update
on public.gallery
for each row
execute function public.set_updated_at();



-- =========================================================
-- INDEXES
-- =========================================================


-- Prevent double booking of an active slot.

create unique index if not exists
  bookings_unique_active_slot
on public.bookings (
  booking_date,
  booking_time
)
where status = 'confirmed';



-- Faster slot lookup.

create index if not exists
  bookings_date_status_idx
on public.bookings (
  booking_date,
  status
);



-- Faster abuse-check lookup by phone.

create index if not exists
  bookings_phone_status_date_idx
on public.bookings (
  customer_phone,
  status,
  booking_date
);



-- Faster admin booking sorting.

create index if not exists
  bookings_date_time_idx
on public.bookings (
  booking_date desc,
  booking_time desc
);



-- Public service loading.

create index if not exists
  services_active_sort_idx
on public.services (
  active,
  sort_order
);



-- Public gallery loading.

create index if not exists
  gallery_active_sort_idx
on public.gallery (
  active,
  sort_order
);



-- Audit log browsing.

create index if not exists
  admin_audit_created_at_idx
on public.admin_audit_logs (
  created_at desc
);



create index if not exists
  admin_audit_action_idx
on public.admin_audit_logs (
  action
);



-- =========================================================
-- DEFAULT SERVICES
-- =========================================================

insert into public.services (
  name_ar,
  name_he,
  price,
  duration_minutes,
  icon,
  sort_order
)

select *
from (
  values

    (
      'حلاقة شعر',
      'תספורת',
      30,
      30,
      '✂',
      1
    ),

    (
      'حلاقة شعر مع دقن',
      'תספורת + זקן',
      50,
      30,
      '◉',
      2
    ),

    (
      'حلاقة شعر للصغار',
      'תספורת לילדים',
      25,
      30,
      '★',
      3
    )

) as v(
  name_ar,
  name_he,
  price,
  duration_minutes,
  icon,
  sort_order
)

where not exists (
  select 1
  from public.services
);



-- =========================================================
-- DEFAULT WORKING DAYS
-- =========================================================

insert into public.working_days (
  weekday,
  name_ar,
  name_he,
  is_open,
  open_time,
  close_time,
  slot_minutes
)

values

(
  0,
  'الأحد',
  'יום ראשון',
  true,
  '10:00',
  '17:00',
  30
),

(
  1,
  'الاثنين',
  'יום שני',
  true,
  '10:00',
  '17:00',
  30
),

(
  2,
  'الثلاثاء',
  'יום שלישי',
  true,
  '10:00',
  '17:00',
  30
),

(
  3,
  'الأربعاء',
  'יום רביעי',
  true,
  '10:00',
  '17:00',
  30
),

(
  4,
  'الخميس',
  'יום חמישי',
  true,
  '10:00',
  '17:00',
  30
),

(
  5,
  'الجمعة',
  'יום שישי',
  false,
  '10:00',
  '17:00',
  30
),

(
  6,
  'السبت',
  'שבת',
  false,
  '10:00',
  '17:00',
  30
)

on conflict (
  weekday
)
do nothing;



-- =========================================================
-- DEFAULT SITE SETTINGS
-- =========================================================

insert into public.site_settings (
  id
)

values (
  1
)

on conflict (
  id
)
do nothing;



-- =========================================================
-- DEFAULT GALLERY
-- =========================================================

insert into public.gallery (
  image_url,
  category,
  title_ar,
  title_he,
  sort_order
)

select *
from (
  values

    (
      '/assets/gallery/adult-1.jpg',
      'adult',
      'قصة شعر رجالية',
      'תספורת גברים',
      1
    ),

    (
      '/assets/gallery/adult-2.jpg',
      'adult',
      'ستايل رجالي',
      'סטייל גברים',
      2
    ),

    (
      '/assets/gallery/kids-1.jpg',
      'kids',
      'حلاقة أطفال',
      'תספורת ילדים',
      3
    ),

    (
      '/assets/gallery/shop-1.jpg',
      'shop',
      'المحل',
      'המספרה',
      4
    ),

    (
      '/assets/gallery/shop-2.jpg',
      'shop',
      'ياسين للحلاقة',
      'יאסין ברברשופ',
      5
    )

) as v(
  image_url,
  category,
  title_ar,
  title_he,
  sort_order
)

where not exists (
  select 1
  from public.gallery
);



-- =========================================================
-- ROW LEVEL SECURITY
-- =========================================================

alter table public.services
  enable row level security;

alter table public.working_days
  enable row level security;

alter table public.site_settings
  enable row level security;

alter table public.gallery
  enable row level security;

alter table public.bookings
  enable row level security;

alter table public.admin_audit_logs
  enable row level security;



-- =========================================================
-- BLOCK DIRECT CLIENT DATABASE ACCESS
--
-- Website data is intentionally accessed through Express.
-- The Supabase secret/server role performs backend queries.
--
-- This prevents somebody using the anon key directly
-- against these tables.
-- =========================================================

revoke all
on table public.services
from anon,
     authenticated;


revoke all
on table public.working_days
from anon,
     authenticated;


revoke all
on table public.site_settings
from anon,
     authenticated;


revoke all
on table public.gallery
from anon,
     authenticated;


revoke all
on table public.bookings
from anon,
     authenticated;


revoke all
on table public.admin_audit_logs
from anon,
     authenticated;



-- =========================================================
-- FUNCTION PERMISSIONS
-- =========================================================

revoke all
on function public.set_updated_at()
from public;

revoke all
on function public.set_updated_at()
from anon;

revoke all
on function public.set_updated_at()
from authenticated;



-- =========================================================
-- STORAGE
-- =========================================================
--
-- Gallery images are public because the website must display
-- them, but uploads are made only from the protected backend.
-- =========================================================

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)

values (
  'gallery',
  'gallery',
  true,
  5242880,
  array[
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)

on conflict (
  id
)

do update set

  public =
    true,

  file_size_limit =
    5242880,

  allowed_mime_types =
    array[
      'image/jpeg',
      'image/png',
      'image/webp'
    ];



commit;