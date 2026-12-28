/**
 * Migração 0001 · esquema inicial do MUNTU Treinos.
 *
 * Decisões que vivem na própria base de dados:
 *  - O livro de pontos e as conquistas de território só aceitam INSERT (RNF-T21):
 *    um trigger recusa UPDATE, DELETE e TRUNCATE. O saldo é sempre a soma do livro.
 *  - O território é um conjunto de células H3 (resolução 11, ~2 100 m² cada) por
 *    temporada: a célula é a chave primária, por isso duas pessoas nunca têm a
 *    mesma célula ao mesmo tempo (RN-T22).
 *  - A morada (zona privada) fica numa tabela à parte que nenhuma consulta de
 *    leitura pública junta (RNF-T11).
 *  - Ids UUID v7 gerados também nas apps, para registos feitos sem rede (RNF-T30).
 */
export default /* sql */ `
CREATE OR REPLACE FUNCTION treinos_somente_acrescentar() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Registo imutável: % não permite %', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END $$;

-- ---------------------------------------------------------------- identidade
CREATE TABLE gyms (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  city text NOT NULL,
  members_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id uuid PRIMARY KEY,
  phone text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT '',
  interests smallint[] NOT NULL DEFAULT '{}',
  level smallint NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 2),
  week_goal smallint NOT NULL DEFAULT 3 CHECK (week_goal BETWEEN 2 AND 7),
  sex text CHECK (sex IN ('f', 'm')),
  birth_year smallint,
  color text NOT NULL DEFAULT '#c8640c',
  privacy jsonb NOT NULL DEFAULT '{}',
  notify jsonb NOT NULL DEFAULT '{}',
  gym_id uuid REFERENCES gyms(id),
  gym_share jsonb NOT NULL DEFAULT '{}',
  onboarded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Morada aproximada para a zona privada (500 m). Nunca sai da API.
CREATE TABLE private_zones (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  radius_m integer NOT NULL DEFAULT 500,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE otp_codes (
  id uuid PRIMARY KEY,
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_phone ON otp_codes(phone, created_at DESC);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  family_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  device text,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_family ON refresh_tokens(family_id);

-- Mensagens a enviar (SMS, push), gravadas na mesma transacção que o facto.
CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  channel text NOT NULL CHECK (channel IN ('sms', 'push')),
  target text NOT NULL,
  template text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  dedupe_key text UNIQUE,
  send_after timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX outbox_pending ON outbox(send_after) WHERE sent_at IS NULL;

-- Avisos na app (FU10). Os push contam para o limite diário.
CREATE TABLE notices (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  delivery text NOT NULL CHECK (delivery IN ('push', 'resumo', 'so_app')),
  deliver_at timestamptz NOT NULL,
  day date NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notices_user ON notices(user_id, created_at DESC);

-- ------------------------------------------------------------- comunidade
CREATE TABLE follows (
  follower_id uuid NOT NULL REFERENCES users(id),
  followee_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id <> followee_id)
);
CREATE INDEX follows_followee ON follows(followee_id);

CREATE TABLE invite_codes (
  code text PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE invite_uses (
  invited_id uuid PRIMARY KEY REFERENCES users(id),
  code text NOT NULL REFERENCES invite_codes(code),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE groups (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  kinds text[] NOT NULL DEFAULT '{}',
  entry text NOT NULL CHECK (entry IN ('publica', 'aprovacao', 'convite')),
  internal_ranking boolean NOT NULL DEFAULT true,
  members_create_challenges boolean NOT NULL DEFAULT false,
  invite_code text NOT NULL UNIQUE,
  owner_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE group_members (
  group_id uuid NOT NULL REFERENCES groups(id),
  user_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL DEFAULT 'membro' CHECK (role IN ('dono', 'admin', 'membro')),
  status text NOT NULL CHECK (status IN ('activo', 'pendente')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

-- ------------------------------------------------------------- actividades
CREATE TABLE activities (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  sport text NOT NULL CHECK (sport IN ('corrida', 'caminhada', 'bicicleta', 'musculacao', 'outro')),
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  day date NOT NULL,
  moving_s integer NOT NULL,
  distance_m integer NOT NULL DEFAULT 0,
  valid_distance_m integer NOT NULL DEFAULT 0,
  avg_hr smallint,
  has_hr boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'telefone',
  status text NOT NULL CHECK (status IN ('valida', 'revisao', 'em_analise')),
  visibility text NOT NULL CHECK (visibility IN ('todos', 'seguidores', 'amigos', 'eu')),
  flags jsonb NOT NULL DEFAULT '[]',
  splits integer[] NOT NULL DEFAULT '{}',
  track jsonb,
  shadow jsonb,
  review_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ended_at >= started_at)
);
CREATE INDEX activities_user_day ON activities(user_id, day DESC);
CREATE INDEX activities_started ON activities(started_at DESC);

CREATE TABLE claps (
  activity_id uuid NOT NULL REFERENCES activities(id),
  user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, user_id)
);

-- Marcas pessoais: cada melhoria é uma linha nova; a marca actual é a menor.
CREATE TABLE records (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  metric text NOT NULL,
  seconds integer NOT NULL,
  activity_id uuid REFERENCES activities(id),
  official boolean NOT NULL,
  achieved_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX records_user_metric ON records(user_id, metric, seconds);
CREATE TRIGGER records_imutavel BEFORE UPDATE OR DELETE ON records FOR EACH ROW EXECUTE FUNCTION treinos_somente_acrescentar();

CREATE TABLE achievements (
  user_id uuid NOT NULL REFERENCES users(id),
  code text NOT NULL,
  achieved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, code)
);

-- Séries e cargas no ginásio (EQ3/EQ4), sincronizadas em lote.
CREATE TABLE strength_sets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  session_id uuid NOT NULL,
  session_name text,
  exercise text NOT NULL,
  machine_code text,
  set_no smallint NOT NULL,
  kg numeric(6,2) NOT NULL DEFAULT 0,
  reps smallint NOT NULL,
  done_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX strength_sets_user ON strength_sets(user_id, done_at DESC);

CREATE TABLE timers (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('tabata', 'emom', 'hiit', 'descanso', 'livre')),
  work_s smallint NOT NULL,
  rest_s smallint NOT NULL,
  rounds smallint NOT NULL,
  exercises text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -------------------------------------------------------------- território
-- Células excluídas pela equipa MUNTU: vias rápidas, vias sem passeio, zonas perigosas.
CREATE TABLE excluded_cells (
  cell text PRIMARY KEY,
  reason text NOT NULL
);

CREATE TABLE territory_claims (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  activity_id uuid NOT NULL UNIQUE REFERENCES activities(id),
  season text NOT NULL,
  zone text NOT NULL,
  cells integer NOT NULL,
  area_m2 integer NOT NULL,
  perimeter_m integer NOT NULL,
  taken jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER territory_claims_imutavel BEFORE UPDATE OR DELETE ON territory_claims FOR EACH ROW EXECUTE FUNCTION treinos_somente_acrescentar();

CREATE TABLE territory_cells (
  season text NOT NULL,
  cell text NOT NULL,
  zone text NOT NULL,
  owner_id uuid NOT NULL REFERENCES users(id),
  claim_id uuid NOT NULL REFERENCES territory_claims(id),
  area_m2 real NOT NULL,
  claimed_at timestamptz NOT NULL,
  PRIMARY KEY (season, cell)
);
CREATE INDEX territory_cells_owner ON territory_cells(season, owner_id);
CREATE INDEX territory_cells_zone ON territory_cells(season, zone);

-- ------------------------------------------------------------- competições
CREATE TABLE races (
  id uuid PRIMARY KEY,
  organizer_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  distance_m integer NOT NULL CHECK (distance_m BETWEEN 1000 AND 100000),
  opens_at timestamptz NOT NULL,
  closes_at timestamptz NOT NULL,
  capacity integer CHECK (capacity > 0),
  categories text[] NOT NULL DEFAULT '{geral}',
  group_id uuid REFERENCES groups(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);

CREATE TABLE race_entries (
  race_id uuid NOT NULL REFERENCES races(id),
  user_id uuid NOT NULL REFERENCES users(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  activity_id uuid UNIQUE REFERENCES activities(id),
  time_s integer,
  checkpoints integer[],
  finished_at timestamptz,
  PRIMARY KEY (race_id, user_id)
);

CREATE TABLE race_cheers (
  id uuid PRIMARY KEY,
  race_id uuid NOT NULL REFERENCES races(id),
  from_id uuid NOT NULL REFERENCES users(id),
  to_id uuid NOT NULL REFERENCES users(id),
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE relays (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  goal_m integer NOT NULL CHECK (goal_m > 0),
  starts_at timestamptz NOT NULL,
  deadline timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deadline > starts_at)
);
CREATE TABLE relay_members (
  relay_id uuid NOT NULL REFERENCES relays(id),
  user_id uuid NOT NULL REFERENCES users(id),
  leg smallint NOT NULL,
  PRIMARY KEY (relay_id, user_id)
);

CREATE TABLE chases (
  id uuid PRIMARY KEY,
  chaser_id uuid NOT NULL REFERENCES users(id),
  runner_id uuid NOT NULL REFERENCES users(id),
  distance_m integer NOT NULL,
  head_start_s integer,
  head_start_m integer,
  win_chance real NOT NULL,
  status text NOT NULL CHECK (status IN ('enviado', 'aceite', 'recusado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (chaser_id <> runner_id),
  CHECK ((head_start_s IS NULL) <> (head_start_m IS NULL))
);

-- ------------------------------------------------------------ recompensas
CREATE TABLE points_ledger (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  delta integer NOT NULL,
  reason text NOT NULL,
  ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, reason, ref)
);
CREATE TRIGGER points_ledger_imutavel BEFORE UPDATE OR DELETE ON points_ledger FOR EACH ROW EXECUTE FUNCTION treinos_somente_acrescentar();

CREATE TABLE reward_items (
  id uuid PRIMARY KEY,
  partner text NOT NULL,
  title text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('ginasio', 'parceiro')),
  gym_id uuid REFERENCES gyms(id),
  cost integer NOT NULL CHECK (cost > 0),
  stock integer CHECK (stock >= 0),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE redemptions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  item_id uuid NOT NULL REFERENCES reward_items(id),
  code text NOT NULL UNIQUE,
  cost integer NOT NULL,
  idempotency_key text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
`;
