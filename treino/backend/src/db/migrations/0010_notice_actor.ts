/** Identidade explícita de quem originou um aviso; avisos antigos continuam válidos. */
export default `
ALTER TABLE notices ADD COLUMN actor_id uuid REFERENCES users(id) ON DELETE SET NULL;
`;
