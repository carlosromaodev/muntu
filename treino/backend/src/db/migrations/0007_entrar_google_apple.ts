/**
 * Migração 0007 · "Continuar com Google / Apple" (A2, A2b).
 *
 *  A conta continua a ser do número: a primeira vez confirma-se o número por SMS e a identidade
 *  fica ligada (social_identities); depois entra-se directo com um código de uso único (social_logins).
 */
export default `
CREATE TABLE social_identities (
  provider text NOT NULL CHECK (provider IN ('google', 'apple')),
  subject text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id),
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject)
);
CREATE INDEX social_identities_user ON social_identities (user_id);
CREATE TABLE social_logins (
  code_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
`;
