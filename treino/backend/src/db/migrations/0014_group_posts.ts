/** Group-scoped social posts. Existing publications retain their audiences. */
export default `
ALTER TABLE posts ADD COLUMN group_id uuid REFERENCES groups(id) ON DELETE CASCADE;
CREATE INDEX posts_group_created ON posts(group_id, created_at DESC) WHERE group_id IS NOT NULL;
`;
