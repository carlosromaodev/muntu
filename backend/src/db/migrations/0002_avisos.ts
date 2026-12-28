/** Avisos internos. A entrega é uma fotografia dos perfis na data do envio. */
export default /* sql */ `
ALTER TABLE staff DROP CONSTRAINT staff_role_check;
ALTER TABLE staff ADD CONSTRAINT staff_role_check CHECK (role IN ('dono','gerente','rececao','financas','pt','vigilante','dt'));

CREATE TABLE notices (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id),
  sender_id uuid NOT NULL REFERENCES users(id),
  sender_name text NOT NULL,
  target text NOT NULL CHECK (target IN ('equipa','rececao','financas','pt','dt','membro','dono')),
  priority text NOT NULL CHECK (priority IN ('normal','urgente')),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 1000),
  context text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id,id),
  CHECK (context IS NULL OR (target,context) IN (
    ('rececao','entradas'),('financas','cobrancas'),('pt','agenda'),('dt','casos'),
    ('membro','plano'),('membro','actividades'),('dono','aprovacoes')
  ))
);
CREATE INDEX notices_by_sender ON notices(org_id,sender_id,created_at DESC,id DESC);

CREATE TABLE notice_deliveries (
  org_id uuid NOT NULL,
  notice_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id),
  profile text NOT NULL CHECK (profile IN ('rececao','financas','pt','dt','membro','dono')),
  read_at timestamptz,
  PRIMARY KEY (org_id,notice_id,user_id,profile),
  FOREIGN KEY (org_id,notice_id) REFERENCES notices(org_id,id)
);
CREATE INDEX notice_inbox ON notice_deliveries(org_id,user_id,profile,notice_id);

ALTER TABLE notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE notices FORCE ROW LEVEL SECURITY;
ALTER TABLE notice_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE notice_deliveries FORCE ROW LEVEL SECURITY;

CREATE POLICY entrega_ver ON notice_deliveries FOR SELECT USING (
  org_id = muntu_org() AND (user_id = muntu_user() OR EXISTS (
    SELECT 1 FROM staff WHERE org_id = muntu_org() AND user_id = muntu_user() AND role = 'dono' AND active
  ))
);
CREATE POLICY entrega_criar ON notice_deliveries FOR INSERT WITH CHECK (
  org_id = muntu_org() AND read_at IS NULL AND EXISTS (
    SELECT 1 FROM staff WHERE org_id = muntu_org() AND user_id = muntu_user() AND role = 'dono' AND active
  )
);
CREATE POLICY entrega_ler ON notice_deliveries FOR UPDATE
  USING (org_id = muntu_org() AND user_id = muntu_user() AND read_at IS NULL)
  WITH CHECK (org_id = muntu_org() AND user_id = muntu_user() AND read_at IS NOT NULL);

CREATE POLICY aviso_ver ON notices FOR SELECT USING (
  org_id = muntu_org() AND (sender_id = muntu_user() OR EXISTS (
    SELECT 1 FROM notice_deliveries d WHERE d.org_id = notices.org_id AND d.notice_id = notices.id AND d.user_id = muntu_user()
  ))
);
CREATE POLICY aviso_criar ON notices FOR INSERT WITH CHECK (
  org_id = muntu_org() AND sender_id = muntu_user() AND EXISTS (
    SELECT 1 FROM staff WHERE org_id = muntu_org() AND user_id = muntu_user() AND role = 'dono' AND active
  )
);
GRANT SELECT, INSERT ON notices, notice_deliveries TO muntu_app;
GRANT UPDATE(read_at) ON notice_deliveries TO muntu_app;
`;
