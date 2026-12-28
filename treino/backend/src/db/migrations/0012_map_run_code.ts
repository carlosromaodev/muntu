/** Convite por código privado, opcional e revogável ao fechar a sessão. */
export default `
ALTER TABLE map_runs ADD COLUMN join_code text UNIQUE;
ALTER TABLE map_run_members ADD COLUMN via_code boolean NOT NULL DEFAULT false;
`;
