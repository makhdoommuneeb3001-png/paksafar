
-- ============ GUIDES ============
create table if not exists guides (
  id text primary key,
  name text not null,
  photo text default '',
  region text default '',
  languages jsonb default '["Urdu","English"]'::jsonb,
  rating numeric(3,1) default 4.8,
  rate_per_day int default 5000,      -- PKR per day
  verified boolean default true,
  bio text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ PROMO CODES ============
create table if not exists promo_codes (
  id text primary key,
  code text unique not null,
  discount_pct int not null default 10,
  expiry date,
  usage_count int default 0,
  active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ PRICE ALERTS ============
create table if not exists price_alerts (
  id text primary key,
  user_id text references users(id),
  trip_id text references trips(id),
  target_price int not null,
  status text default 'active',      -- 'active' | 'triggered'
  created_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ GROUP DEPARTURES (Trip Buddy) ============
create table if not exists group_departures (
  id text primary key,
  trip_id text references trips(id) on delete cascade,
  travel_date date,
  people_joined int default 1,
  max_size int default 30,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
