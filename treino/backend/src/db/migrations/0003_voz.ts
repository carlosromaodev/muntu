/**
 * Migração 0003 · voz (src/voice).
 *  - users.voice_name: como se diz o nome da pessoa, só para a voz (ex.: "Nzínga"). Vazio = o nome normal.
 *  - voice_clips: cada áudio gerado uma vez. A chave (hash) junta provedor, voz, modelo, língua,
 *    expressão e texto: o mesmo texto nunca volta ao provedor, venha de quem vier.
 */
export default `
ALTER TABLE users ADD COLUMN voice_name text;
CREATE TABLE voice_clips (
  hash text PRIMARY KEY,
  provider text NOT NULL,
  voice text NOT NULL,
  model text NOT NULL,
  lang text NOT NULL,
  style text NOT NULL,
  text text NOT NULL,
  personal boolean NOT NULL DEFAULT false,
  bytes integer NOT NULL,
  created_by uuid,
  day date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX voice_clips_creator_day ON voice_clips (created_by, day);
`;
