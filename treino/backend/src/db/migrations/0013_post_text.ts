/** Text-only social updates; existing publications and visibility stay intact. */
export default `
ALTER TABLE posts DROP CONSTRAINT posts_kind_check;
ALTER TABLE posts ADD CONSTRAINT posts_kind_check CHECK (kind IN ('foto','video','corrida','texto'));
`;
