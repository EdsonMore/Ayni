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
  invite_code     char(6) unique check (invite_code ~ '^[0-9]{6}$'), -- se conserva al vincularse (se muestra en el perfil)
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

-- ---------- Fase 3 · Alcancía y distancia ----------

-- Alcancía: dinero simbólico (sin pagos reales).
alter table couples add column savings numeric(8,2) not null default 0;

-- Un rescate por día perdido. amount 0 = misión gratis.
create table rescues (
  id         uuid primary key default gen_random_uuid(),
  couple_id  uuid not null references couples(id) on delete cascade,
  day        date not null,
  amount     numeric(4,2) not null check (amount in (0, 0.90)),
  created_at timestamptz not null default now(),
  unique (couple_id, day)
);

-- Misión gratis: último corazón de cada uno (el servidor verifica que fueron con ≤ 1 min de diferencia).
alter table couples
  add column a_heart_at timestamptz,
  add column b_heart_at timestamptz;

-- Privacidad: numeric(_,2) solo admite 2 decimales (~1.1 km). La DB no puede guardar coordenadas exactas.
alter table users
  add column last_lat numeric(4,2) check (last_lat between -90 and 90),
  add column last_lng numeric(5,2) check (last_lng between -180 and 180),
  add column last_location_at timestamptz;

alter table couples
  add column distance_km int check (distance_km >= 0),
  add column distance_at timestamptz;

-- ---------- Fase 4 · Estado de ánimo ----------

-- Un ánimo por persona por día (hora de Lima). 1 = 😄 … 5 = 😢.
create table moods (
  couple_id uuid not null references couples(id) on delete cascade,
  user_id   uuid not null references users(id),
  day       date not null,
  mood      smallint not null check (mood between 1 and 5),
  primary key (couple_id, day, user_id)
);

-- ---------- Fase 4.5 · Perfil y alcancía con meta ----------

-- ponytail: foto de perfil como bytea igual que la bóveda; al migrar pasa a Storage.
alter table users
  add column avatar bytea,
  add column avatar_type text check (avatar_type in ('image/jpeg','image/png','image/webp','image/heic')),
  add column avatar_at timestamptz, -- versión de la foto (la app la usa para no mostrar la vieja en caché)
  add column current_status text check (length(current_status) <= 40);

alter table couples add column savings_goal numeric(8,2) not null default 0 check (savings_goal >= 0);
-- Parejas vinculadas antes de conservar el código: se les asigna uno para mostrar en el perfil.
update couples set invite_code = lpad(floor(random() * 1000000)::int::text, 6, '0') where invite_code is null;
-- El rescate pagado ahora descuenta del fondo: nunca negativo.
alter table couples add constraint savings_nonneg check (savings >= 0);

-- ---------- Fase 5 · Historial, misiones y puntos de amor ----------

-- Las respuestas necesitan un id propio para poder reaccionarles (las filas viejas reciben uno al aplicar esto).
alter table answers add column id uuid not null default gen_random_uuid() unique;

-- "❤️ Me gustó" en una respuesta de la pareja. Uno por persona por respuesta.
create table reactions (
  id        uuid primary key default gen_random_uuid(),
  answer_id uuid not null references answers(id) on delete cascade,
  user_id   uuid not null references users(id),
  unique (answer_id, user_id)
);

-- Puntos de amor: virtuales, sin pagos reales.
alter table couples add column love_points int not null default 0 check (love_points >= 0);

-- 3 misiones por pareja por día (hora de Lima). Se crean al pedirlas y se completan al hacer la acción.
create table missions (
  id        uuid primary key default gen_random_uuid(),
  couple_id uuid not null references couples(id) on delete cascade,
  day       date not null,
  type      text not null check (type in ('latido','recuerdo','pregunta')),
  completed boolean not null default false,
  points    int not null check (points > 0),
  unique (couple_id, day, type)
);

-- ---------- Fase 5.1 · Límite diario de la ruleta ----------

-- Retos completados hoy (hora de Lima). Si challenges_day no es hoy, el conteo vale 0. Máx. 3 por día (pg.ts).
alter table couples
  add column challenges_day date,
  add column challenges_count int not null default 0 check (challenges_count between 0 and 3);
