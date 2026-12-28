/**
 * Migração 0002 · perfil público do novo registo (A4 · Quem és).
 *  - username: @utilizador, único sem distinguir maiúsculas.
 *  - photo: foto de perfil pequena (data URL JPEG, até ~400 KB), escolhida pela pessoa.
 *  - city e birth_date: cidade e data de nascimento (birth_year continua a servir as categorias).
 */
export default `
ALTER TABLE users ADD COLUMN username text;
ALTER TABLE users ADD COLUMN photo text;
ALTER TABLE users ADD COLUMN city text;
ALTER TABLE users ADD COLUMN birth_date date;
CREATE UNIQUE INDEX users_username_key ON users (lower(username)) WHERE username IS NOT NULL;
`;
