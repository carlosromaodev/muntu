/**
 * Migração 0005 · carteira, motor comum de desafios, grupos com caixa, denúncias, publicações e definições.
 *
 *  Dinheiro (CT1–CT5, MP1, MP2, PG2–PG4, CG8·X/R/C e as outras telas de pagamento):
 *  - wallet_entries: livro da carteira de cada pessoa ('u:<id>') e da caixa de cada grupo ('g:<id>').
 *    Cada linha é imutável salvo o estado (cativo → disponível quando o prémio é libertado).
 *  - payments: um pedido de pagamento (carteira, Multicaixa Express, referência ou caixa do grupo).
 *  - holds: dinheiro cativo de uma sala ou cobrança até ao resultado, à entrega ou à devolução.
 *  - withdrawals: levantamentos (confirmados com código SMS).
 *  - payment_methods: números Express e IBAN da pessoa.
 *  - id_verifications: BI validado (documento cifrado), que tira o limite de 200 000 Kz por mês.
 *
 *  Desafios (CP, OR, CT4): resultados por sala, ocorrências, contestações e links de convite.
 *  Grupos (GR1–GR8, FU3, FU3B): identidade, horários, grupos de ritmo, quota, módulos, regulamento e funções.
 *  Denúncias e bloqueios (RP0–RP3), publicações (PF9, PF10) e definições (TM1, EC1, LG1, AC1, PB0).
 */
export default `
-- ----------------------------------------------------------------- dinheiro
CREATE TABLE wallet_entries (
  id uuid PRIMARY KEY,
  seq bigserial NOT NULL,
  owner text NOT NULL CHECK (owner ~ '^[ug]:[0-9a-f-]{36}$'),
  amount bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('disponivel', 'cativo', 'anulado')),
  kind text NOT NULL,
  title text NOT NULL,
  sub text NOT NULL DEFAULT '',
  ref text NOT NULL,
  payment_id uuid,
  room_id uuid,
  release_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_entries_owner ON wallet_entries (owner, created_at DESC);

CREATE TABLE payments (
  id uuid PRIMARY KEY,
  payer_id uuid NOT NULL REFERENCES users(id),
  purpose text NOT NULL CHECK (purpose IN ('sala', 'cobranca', 'carregamento')),
  target_id uuid,
  beneficiaries uuid[] NOT NULL DEFAULT '{}',
  label text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('carteira', 'express', 'referencia', 'caixa')),
  phone text,
  entity text,
  reference text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'recusado', 'expirado', 'cancelado')),
  reason text,
  data jsonb NOT NULL DEFAULT '{}',
  expires_at timestamptz NOT NULL,
  confirmed_at timestamptz,
  receipt text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_payer ON payments (payer_id, created_at DESC);
CREATE SEQUENCE receipt_seq;
CREATE SEQUENCE report_seq START 1001;
CREATE INDEX payments_target ON payments (target_id);
CREATE UNIQUE INDEX payments_reference ON payments (reference) WHERE reference IS NOT NULL;

CREATE TABLE holds (
  id uuid PRIMARY KEY,
  payment_id uuid REFERENCES payments(id),
  payer_owner text NOT NULL,
  beneficiary_id uuid REFERENCES users(id),
  scope text NOT NULL CHECK (scope IN ('sala', 'cobranca')),
  scope_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'cativo' CHECK (status IN ('cativo', 'libertado', 'devolvido')),
  data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);
CREATE INDEX holds_scope ON holds (scope, scope_id);
CREATE INDEX holds_payer ON holds (payer_owner, status);

CREATE TABLE withdrawals (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  amount bigint NOT NULL CHECK (amount > 0),
  fee bigint NOT NULL DEFAULT 0,
  destination text NOT NULL CHECK (destination IN ('express', 'iban')),
  target text NOT NULL,
  code_hash text NOT NULL,
  attempts smallint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'por_confirmar' CHECK (status IN ('por_confirmar', 'em_curso', 'concluido', 'falhou', 'cancelado')),
  entry_id uuid,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
CREATE INDEX withdrawals_user ON withdrawals (user_id, created_at DESC);

CREATE TABLE payment_methods (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('express', 'iban')),
  value text NOT NULL,
  holder text,
  bank text,
  verified boolean NOT NULL DEFAULT false,
  main boolean NOT NULL DEFAULT false,
  code_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, value)
);

CREATE TABLE id_verifications (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('pendente', 'validado', 'recusado')),
  name text NOT NULL,
  number_last text NOT NULL,
  valid_until date,
  sealed text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz
);

-- ----------------------------------------------------------------- desafios
ALTER TABLE room_members DROP CONSTRAINT room_members_status_check;
ALTER TABLE room_members ADD CONSTRAINT room_members_status_check CHECK (status IN ('pedido', 'convidado', 'aceite', 'inscrito', 'pago', 'pronto', 'recusado', 'saiu'));
ALTER TABLE room_members ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE room_results (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  activity_id uuid,
  time_s integer,
  distance_m integer NOT NULL DEFAULT 0,
  team text,
  penalty_s integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'valido' CHECK (status IN ('valido', 'anulado', 'desclassificado', 'desistiu')),
  data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE room_incidents (
  id uuid PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('sem_gps', 'desvio', 'ritmo', 'ponto_falhado')),
  km numeric(6,2),
  detail text NOT NULL,
  penalty_s integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'mantida', 'reposta', 'retirada')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX room_incidents_room ON room_incidents (room_id);

CREATE TABLE disputes (
  id uuid PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  against_id uuid REFERENCES users(id),
  reason text NOT NULL CHECK (reason IN ('captura', 'gps', 'batota', 'outro')),
  text text NOT NULL DEFAULT '',
  km numeric(6,2),
  gps_attached boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'rejeitada', 'penalizada', 'desclassificada', 'fiscal')),
  decision_note text,
  decided_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX disputes_room ON disputes (room_id);

CREATE TABLE room_links (
  token text PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX room_links_room ON room_links (room_id);

-- ------------------------------------------------------------------- grupos
ALTER TABLE groups ADD COLUMN sport text NOT NULL DEFAULT 'corrida';
ALTER TABLE groups ADD COLUMN city text;
ALTER TABLE groups ADD COLUMN base text;
ALTER TABLE groups ADD COLUMN lat double precision;
ALTER TABLE groups ADD COLUMN lng double precision;
ALTER TABLE groups ADD COLUMN levels text[] NOT NULL DEFAULT '{}';
ALTER TABLE groups ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE groups ADD COLUMN schedules jsonb NOT NULL DEFAULT '[]';
ALTER TABLE groups ADD COLUMN pace_groups jsonb NOT NULL DEFAULT '[]';
ALTER TABLE groups ADD COLUMN member_limit integer;
ALTER TABLE groups ADD COLUMN min_age smallint NOT NULL DEFAULT 16;
ALTER TABLE groups ADD COLUMN fee_kz integer NOT NULL DEFAULT 0;
ALTER TABLE groups ADD COLUMN free_weeks smallint NOT NULL DEFAULT 0;
ALTER TABLE groups ADD COLUMN waiver boolean NOT NULL DEFAULT false;
ALTER TABLE groups ADD COLUMN modules jsonb NOT NULL DEFAULT '{}';
ALTER TABLE groups ADD COLUMN rules jsonb NOT NULL DEFAULT '[]';
ALTER TABLE groups ADD COLUMN rules_version integer NOT NULL DEFAULT 0;
ALTER TABLE groups ADD COLUMN rules_changed integer[] NOT NULL DEFAULT '{}';
ALTER TABLE groups ADD COLUMN rules_at timestamptz;
ALTER TABLE groups ADD COLUMN permissions jsonb NOT NULL DEFAULT '{}';
ALTER TABLE groups ADD COLUMN slug text UNIQUE;
ALTER TABLE groups ADD COLUMN private boolean NOT NULL DEFAULT false;

ALTER TABLE group_members DROP CONSTRAINT group_members_role_check;
ALTER TABLE group_members ADD CONSTRAINT group_members_role_check CHECK (role IN ('dono', 'admin', 'tesoureiro', 'capitao', 'treinador', 'membro'));
ALTER TABLE group_members ADD COLUMN pace_group text;
ALTER TABLE group_members ADD COLUMN rules_version integer NOT NULL DEFAULT 0;
ALTER TABLE group_members ADD COLUMN paid_until date;
ALTER TABLE group_members ADD COLUMN exempt text;
ALTER TABLE group_members ADD COLUMN suspended_until timestamptz;
ALTER TABLE group_members ADD COLUMN delegation jsonb;
ALTER TABLE group_members ADD COLUMN message text;

-- ----------------------------------------------------- denúncias e bloqueios
CREATE TABLE blocks (
  user_id uuid NOT NULL REFERENCES users(id),
  other_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('bloqueio', 'silencio')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, other_id, kind),
  CHECK (user_id <> other_id)
);
CREATE TABLE reports (
  id uuid PRIMARY KEY,
  ref text NOT NULL UNIQUE,
  reporter_id uuid NOT NULL REFERENCES users(id),
  target_kind text NOT NULL CHECK (target_kind IN ('atleta', 'mensagem', 'publicacao', 'grupo')),
  target_id uuid NOT NULL,
  target_user_id uuid REFERENCES users(id),
  group_id uuid REFERENCES groups(id),
  reason text NOT NULL CHECK (reason IN ('assedio', 'batota', 'conta_falsa', 'fraude', 'improprio', 'outro')),
  text text NOT NULL DEFAULT '',
  evidence jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'arquivada', 'resolvida')),
  action text,
  decided_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX reports_group ON reports (group_id, status);
ALTER TABLE messages ADD COLUMN hidden boolean NOT NULL DEFAULT false;

-- -------------------------------------------------------------- publicações
CREATE TABLE posts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('foto', 'video', 'corrida')),
  caption text NOT NULL DEFAULT '',
  media jsonb NOT NULL DEFAULT '[]',
  activity_id uuid REFERENCES activities(id),
  overlay boolean NOT NULL DEFAULT true,
  hide_ends boolean NOT NULL DEFAULT true,
  visibility text NOT NULL CHECK (visibility IN ('todos', 'seguidores', 'amigos')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_user ON posts (user_id, created_at DESC);
CREATE TABLE post_claps (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- --------------------------------------------------------------- definições
ALTER TABLE users DROP CONSTRAINT users_week_goal_check;
ALTER TABLE users ADD CONSTRAINT users_week_goal_check CHECK (week_goal BETWEEN 1 AND 7);
ALTER TABLE users ADD COLUMN goal text;
ALTER TABLE users ADD COLUMN days_per_week smallint;
ALTER TABLE users ADD COLUMN bio text NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN terms_version text;
ALTER TABLE users ADD COLUMN terms_at timestamptz;
ALTER TABLE users ADD COLUMN emergency jsonb;
ALTER TABLE users ADD COLUMN prefs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE users ADD COLUMN media_kit jsonb;
ALTER TABLE users ADD COLUMN dm_friends_only boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN deleted_at timestamptz;
ALTER TABLE users ADD COLUMN purge_at timestamptz;
`;
