/** Sessões privadas e gratuitas de corrida no mapa. Só a última posição, nunca o histórico. */
export default `
CREATE TABLE map_runs (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, closed_at timestamptz
);
CREATE TABLE map_run_members (
 run_id uuid NOT NULL REFERENCES map_runs(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id),
 status text NOT NULL CHECK(status IN ('convidado','aceite','recusado','saiu')),
 sharing boolean NOT NULL DEFAULT false,
 PRIMARY KEY(run_id,user_id)
);
CREATE INDEX map_run_members_user ON map_run_members(user_id);
`;
