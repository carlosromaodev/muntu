/**
 * Migração 0003 · salas e conversas.
 *  - rooms: tudo o que junta pessoas à volta de uma partida ou de uma cobrança e que ainda
 *    não tem tabela própria (corrida em grupo, despique ao vivo, Foge!, Grupo vs Grupo, Arena,
 *    eventos, cobranças do grupo, propostas de marcas). As regras de cada modo vivem em `data`.
 *  - room_members: quem está na sala, com papel, estado (convidado, inscrito, pago, pronto…) e equipa.
 *  - messages: chat do grupo, da sala, mensagens directas e comentários de actividades,
 *    numa só tabela com a chave da conversa ('grupo:<id>', 'sala:<id>', 'dm:<a>:<b>', 'act:<id>').
 *  - users.payout: conta para receber bolsas e prémios (A8b). Só o próprio vê.
 */
export default `
CREATE TABLE rooms (
  id uuid PRIMARY KEY,
  kind text NOT NULL,
  owner_id uuid NOT NULL REFERENCES users(id),
  group_id uuid REFERENCES groups(id),
  title text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('rascunho', 'aberta', 'a_decorrer', 'pausada', 'terminada', 'cancelada')),
  visibility text NOT NULL DEFAULT 'convite' CHECK (visibility IN ('publica', 'grupo', 'convite')),
  starts_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rooms_kind_status ON rooms (kind, status);
CREATE INDEX rooms_group ON rooms (group_id);
CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id),
  role text NOT NULL DEFAULT 'participante',
  status text NOT NULL DEFAULT 'convidado' CHECK (status IN ('convidado', 'inscrito', 'pago', 'pronto', 'recusado', 'saiu')),
  team text,
  data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX room_members_user ON room_members (user_id);
CREATE TABLE messages (
  id uuid PRIMARY KEY,
  conv text NOT NULL,
  author_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL DEFAULT 'texto' CHECK (kind IN ('texto', 'alerta', 'cobranca', 'proposta', 'treino', 'sistema')),
  body text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conv_time ON messages (conv, created_at DESC);
CREATE TABLE conv_reads (
  user_id uuid NOT NULL REFERENCES users(id),
  conv text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, conv)
);
ALTER TABLE users ADD COLUMN payout jsonb;
ALTER TABLE users ADD COLUMN territory_name text;
`;
