/** Migração 0009 · percursos guardados (MO4 · Guardados): os que desenhaste com o lápis. */
export default `
CREATE TABLE saved_routes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  distance_m integer NOT NULL CHECK (distance_m > 0),
  points jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_routes_user ON saved_routes (user_id, created_at DESC);
`;
