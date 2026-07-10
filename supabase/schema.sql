-- Run this once in the Supabase SQL editor for this project.

create extension if not exists "pgcrypto";

create table if not exists hotels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text not null,
  description text not null default '',
  image_url text,
  rating numeric(2, 1) not null default 0,
  reviews_count integer not null default 0,
  amenities text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references hotels(id) on delete cascade,
  type text not null,
  price numeric(10, 2) not null,
  capacity integer not null,
  available_count integer not null default 0
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  user_sub text,
  guest_name text not null,
  guest_email text not null,
  hotel_id uuid not null references hotels(id),
  room_id uuid not null references rooms(id),
  check_in date not null,
  check_out date not null,
  guests integer not null,
  total_price numeric(10, 2) not null,
  status text not null default 'confirmed',
  calendar_event_id text,
  -- Set only for bookings made through the B2B app: the Auth0 organization
  -- the booking belongs to, and the sub of whoever actually made it (which
  -- may differ from user_sub/guest_email when a booker books for a colleague).
  org_id text,
  booked_by_sub text,
  created_at timestamptz not null default now()
);

-- No calendar_connections table: Google Calendar access goes through Auth0
-- Token Vault (My Account API connected-accounts), so tokens are stored and
-- refreshed by Auth0, not by us.

create index if not exists rooms_hotel_id_idx on rooms(hotel_id);
create index if not exists bookings_user_sub_idx on bookings(user_sub);
create index if not exists bookings_guest_email_idx on bookings(guest_email);
create index if not exists bookings_org_id_idx on bookings(org_id);

-- Seed data, consolidating the hotels previously hardcoded across the app.
with seeded as (
  insert into hotels (name, location, description, image_url, rating, reviews_count, amenities)
  values
    ('The Savoy London', 'London, England',
     'Experience luxury at its finest in the heart of London. The Savoy offers world-class service, elegant rooms, and exceptional dining.',
     '/luxury-hotel-london-savoy.jpg', 4.8, 284,
     array['Free Wifi', 'Restaurant', 'Spa', 'Room Service', 'Bar', 'Gym', 'Concierge', 'Parking']),
    ('Premier Inn Manchester', 'Manchester, England',
     'Modern comfort in the heart of Manchester. Perfect for both business and leisure travelers with excellent transport links.',
     '/premier-inn-manchester-hotel.jpg', 4.5, 156,
     array['Free Wifi', 'Restaurant', 'Bar', 'Room Service', 'Parking']),
    ('Edinburgh Grand Hotel', 'Edinburgh, Scotland',
     'Historic elegance meets modern luxury in Scotland''s capital. Stunning views of Edinburgh Castle and the Royal Mile.',
     '/grand-hotel-edinburgh-scotland.jpg', 4.7, 203,
     array['Free Wifi', 'Restaurant', 'Spa', 'Bar', 'Room Service', 'Gym', 'Parking']),
    ('The Balmoral Hotel', 'Edinburgh, Scotland',
     'An iconic Edinburgh landmark offering timeless elegance, fine dining, and a full-service spa.',
     '/scottish-hotel-edinburgh.jpg', 4.7, 156,
     array['Free Wifi', 'Restaurant', 'Bar', 'Spa']),
    ('Cotswold Country Resort', 'Cotswolds, England',
     'A tranquil countryside retreat with award-winning spa facilities and locally sourced dining.',
     '/cotswolds-country-hotel.jpg', 4.9, 342,
     array['Free Wifi', 'Spa', 'Restaurant']),
    ('The Peninsula Manchester', 'Manchester, England',
     'A striking modern hotel in Manchester city centre with a rooftop gym and celebrated restaurant.',
     '/modern-manchester-hotel.jpg', 4.6, 521,
     array['Free Wifi', 'Gym', 'Restaurant']),
    ('Portmeirion Hotel', 'North Wales, Wales',
     'A charming coastal escape in the heart of the Italianate village of Portmeirion.',
     '/welsh-coastal-hotel.jpg', 4.8, 198,
     array['Free Wifi', 'Spa', 'Restaurant']),
    ('The Goring Hotel', 'London, England',
     'A family-owned five-star hotel moments from Buckingham Palace, blending British tradition with modern luxury.',
     '/elegant-london-hotel.jpg', 4.7, 412,
     array['Free Wifi', 'Restaurant', 'Bar'])
  returning id, name
)
insert into rooms (hotel_id, type, price, capacity, available_count)
select id, room.type, room.price, room.capacity, room.available_count
from seeded
join (
  values
    ('The Savoy London', 'Standard Room', 350.00, 2, 5),
    ('The Savoy London', 'Deluxe Room', 450.00, 2, 3),
    ('The Savoy London', 'Suite', 750.00, 4, 2),
    ('Premier Inn Manchester', 'Standard Room', 120.00, 2, 8),
    ('Premier Inn Manchester', 'Family Room', 180.00, 4, 4),
    ('Edinburgh Grand Hotel', 'Classic Room', 180.00, 2, 6),
    ('Edinburgh Grand Hotel', 'Executive Room', 250.00, 2, 4),
    ('Edinburgh Grand Hotel', 'Suite', 400.00, 4, 2),
    ('The Balmoral Hotel', 'Classic Room', 280.00, 2, 6),
    ('The Balmoral Hotel', 'Deluxe Room', 380.00, 2, 3),
    ('Cotswold Country Resort', 'Standard Room', 320.00, 2, 6),
    ('Cotswold Country Resort', 'Garden Suite', 480.00, 4, 2),
    ('The Peninsula Manchester', 'Standard Room', 240.00, 2, 7),
    ('The Peninsula Manchester', 'Executive Room', 320.00, 2, 3),
    ('Portmeirion Hotel', 'Standard Room', 220.00, 2, 5),
    ('Portmeirion Hotel', 'Sea View Room', 300.00, 2, 3),
    ('The Goring Hotel', 'Classic Room', 300.00, 2, 5),
    ('The Goring Hotel', 'Deluxe Suite', 550.00, 4, 2)
) as room(hotel_name, type, price, capacity, available_count)
  on room.hotel_name = seeded.name;
