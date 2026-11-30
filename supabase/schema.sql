-- AYNI · Fase 1 · PostgreSQL 13+ (gen_random_uuid nativo)
-- Al migrar a Supabase: users.id pasa a referenciar auth.users(id) y se agregan políticas RLS.

create table users (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email)),
  name       text,
  couple_id  uuid,
  created_at timestamptz not null default now()
);

create table couples (
  id              uuid primary key default gen_random_uuid(),
  invite_code     char(6) unique check (invite_code ~ '^[0-9]{6}$'), -- null cuando ya se vincularon
  user_a          uuid not null references users(id),
  user_b          uuid references users(id),
  start_date      date,
  last_heart_at   timestamptz,
  last_heart_from uuid references users(id),
  created_at      timestamptz not null default now(),
  check (user_a <> user_b)
);

alter table users
  add constraint users_couple_fk foreign key (couple_id) references couples(id) on delete set null;

-- Una fila por pareja por día (hora de Lima). Día "ok" = a_ok y b_ok.
create table streaks (
  couple_id uuid not null references couples(id) on delete cascade,
  day       date not null,
  a_ok      boolean not null default false,
  b_ok      boolean not null default false,
  primary key (couple_id, day)
);

create table answers (
  couple_id   uuid not null references couples(id) on delete cascade,
  day         date not null,
  user_id     uuid not null references users(id),
  question_id int  not null,
  text        text not null check (length(text) between 1 and 2000),
  created_at  timestamptz not null default now(),
  primary key (couple_id, day, user_id)
);

-- ---------- Fase 2 · Recuerdos y tiempo ----------

-- ponytail: foto/video como bytea en la misma fila; al migrar a Supabase pasa a Storage (guardar solo la ruta).
create table memories (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references couples(id) on delete cascade,
  author_id   uuid not null references users(id),
  day         date not null,
  title       text not null check (length(title) between 1 and 120),
  description text check (length(description) <= 2000),
  media       bytea,
  media_type  text check (media_type in ('image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime')),
  created_at  timestamptz not null default now()
);
create index on memories (couple_id, day desc);

-- Cápsula del tiempo y "No lo dije": texto oculto hasta unlock_at. El bloqueo lo aplica pg.ts.
create table sealed_notes (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references couples(id) on delete cascade,
  author_id  uuid not null references users(id),
  kind       text not null check (kind in ('capsula','no_lo_dije')),
  body       text not null check (length(body) between 1 and 4000),
  unlock_at  timestamptz not null,
  created_at timestamptz not null default now()
);
create index on sealed_notes (couple_id, unlock_at);
