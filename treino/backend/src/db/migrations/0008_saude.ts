/**
 * Migração 0008 · dados de saúde por dia (MO3, MO8): FC em repouso, VO2 máx., sono e passos.
 * Vêm do telemóvel (Apple Saúde, Health Connect) ou do relógio; só a própria pessoa os vê.
 */
export default `
CREATE TABLE health_days (
  user_id uuid NOT NULL REFERENCES users(id),
  day date NOT NULL,
  rest_hr smallint CHECK (rest_hr BETWEEN 25 AND 140),
  vo2 real CHECK (vo2 BETWEEN 10 AND 95),
  sleep_min smallint CHECK (sleep_min BETWEEN 0 AND 1440),
  steps integer CHECK (steps BETWEEN 0 AND 200000),
  source text NOT NULL DEFAULT 'telefone',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
`;
