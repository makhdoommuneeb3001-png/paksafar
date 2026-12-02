create index if not exists price_history_trip_idx on price_history (trip_id);

-- ============ USERS ============
create table if not exists users (
  id text primary key,
  name text not null,
  email text unique not null,
  password_hash text not null,
  phone text default '',
  role text default 'user',           -- 'user' or 'admin'
  wishlist jsonb default '[]'::jsonb, -- [trip_id]
  blocked boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);

-- ============ BOOKINGS ============
create table if not exists bookings (
  id text primary key,
  booking_code text unique not null,
  user_id text references users(id),
  trip_id text references trips(id),
  trip_name text default '',
  trip_image text default '',
  travel_date date,
  travellers int not null default 1,
  guide_id text,
  amount int not null,                -- total PKR actually charged
  discount int default 0,             -- PKR discount applied (group discount etc.)
  payment_method text default '',     -- jazzcash | easypaisa | bank | card
  transaction_id text default '',
  status text default 'Payment Pending', -- 'Payment Pending' | 'Confirmed' | 'Cancelled'
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists bookings_user_idx on bookings (user_id);
create index if not exists bookings_trip_idx on bookings (trip_id);

-- ============ REVIEWS ============
create table if not exists reviews (
  id text primary key,
  trip_id text references trips(id) on delete cascade,
  user_id text references users(id),
  user_name text default 'Traveller',
  rating int not null default 5,
  text text default '',
  photos jsonb default '[]'::jsonb,
  approved boolean default true,
  created_at timestamptz default now(),
  deleted_at timestamptz
);
create index if not exists reviews_trip_idx on reviews (trip_id);
