import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { AG_KIND, AG_TODAY, CASOS, NEEDS, PAY_LINES, PAY_TIME, PRESC, SHARE_ITEMS, SUBS, TEAM_TEC } from '../../data/tecnico';
import { haptic } from '../../lib/haptics';
import type { Role } from '../../data/mobile';
import { kn, kz } from '../../lib/format';
import { C, GUTTER, type } from '../../theme/tokens';
import { M, Avatar, Badge, Button, Checkbox, Chip, Dot, Field, Note, Press, Reveal, Row, Segmented, Stepper, Toggle, Txt, useToast } from '../../ui';
import { Footer, Section, StackScreen, TabScreen } from '../Layout';

/** Legenda de cores da agenda. */
function Legend({ kinds }: { kinds: (keyof typeof AG_KIND)[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 12 }}>
      {kinds.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, backgroundColor: AG_KIND[k].bg, borderWidth: k === 'turno' ? 1 : 0, borderColor: C.lineStrong }} />
          <Txt v="tiny" c={C.muted}>
            {AG_KIND[k].l}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** mp1 · PT · agenda única (sessões, aulas, turnos e conflitos). */
export function AgendaUnica({ role = 'pt' }: { role?: Role }) {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<'dia' | 'semana'>('dia');
  const [solved, setSolved] = useState(false);
  return (
    <TabScreen role={role} eyebrow={role === 'dt' ? 'Equipa técnica · Qui 31 Out' : 'Nuno Sebastião · Qui 31 Out'} title="Agenda">
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 14 }}>
        <Segmented value={view} onChange={setView} options={[{ v: 'dia', l: 'Dia' }, { v: 'semana', l: 'Semana' }]} />
        <Legend kinds={['sessao', 'aula', 'turno', 'conflito']} />
      </View>
      <Section first>
        {(view === 'dia' ? AG_TODAY : AG_TODAY.filter((a) => a.k !== 'turno')).map((a, i) => {
          const k = solved && a.k === 'conflito' ? 'sessao' : a.k;
          const st = AG_KIND[k];
          return (
            <Reveal key={a.id} i={i}>
              <Row first={i === 0} style={k === 'conflito' ? { backgroundColor: C.badBg, marginHorizontal: -10, paddingHorizontal: 10 } : undefined}>
                <Txt tabular style={[type(15, 300), { width: 48 }]}>
                  {a.h}
                </Txt>
                <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: st.bg, borderWidth: k === 'turno' ? 1 : 0, borderColor: C.lineStrong }} />
                <Press feedback="select" scaleTo={0.99} disabled={a.k !== 'sessao'} onPress={() => router.push('/registar-sessao')} style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyStrong" numberOfLines={1} c={k === 'conflito' ? C.bad : C.ink}>
                    {solved && a.k === 'conflito' ? 'Joana Kiala' : a.t}
                  </Txt>
                  <Txt v="small" c={k === 'conflito' ? C.bad : C.muted}>
                    {solved && a.k === 'conflito' ? 'Força · Délcio passou para 19:00' : a.s}
                  </Txt>
                </Press>
                {a.k === 'conflito' && !solved ? (
                  <Button label="Resolver" size="xs" kind="danger" onPress={() => (setSolved(true), haptic('success'), toast('Délcio passou para as 19:00. Recebe SMS.'))} />
                ) : a.st ? (
                  <Badge label={a.st === 'feita' ? 'Feita' : 'Faltou'} tone={a.st === 'feita' ? 'ok' : 'bad'} />
                ) : null}
              </Row>
            </Reveal>
          );
        })}
      </Section>
      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: C.sand }}>
          <Txt v="small" style={{ flex: 1 }}>
            Férias 18–29 Nov · substituto Leonor Paím
          </Txt>
          <Button label="Ver" kind="ghost" size="xs" onPress={() => router.push('/transferir-cliente')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, paddingTop: 12 }}>
          <Button label="Pedidos · 3" kind="outline" size="sm" style={{ flex: 1 }} onPress={() => router.push('/pt/pedidos')} />
          <Button label="Remuneração" kind="outline" size="sm" style={{ flex: 1 }} onPress={() => router.push('/remuneracao')} />
        </View>
      </Section>
    </TabScreen>
  );
}

/** mp2 · PT · clientes que precisam de atenção. */
export function PrecisaDeTi() {
  const router = useRouter();
  const toast = useToast();
  const [done, setDone] = useState<Record<string, true>>({});
  return (
    <TabScreen role="pt" eyebrow="9 clientes activos" title="Precisa de ti">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: GUTTER, paddingTop: 14, gap: 8 }}>
        {NEEDS.map((n, i) => (
          <Reveal key={n.k} i={i} style={{ width: '48.5%' }}>
            <View style={{ borderWidth: 1, borderColor: C.line, padding: 12, gap: 4, backgroundColor: '#fff' }}>
              <Txt style={type(26, 300)}>{n.n}</Txt>
              <Txt v="small" c={C.muted}>
                {n.l}
              </Txt>
            </View>
          </Reveal>
        ))}
      </View>
      {NEEDS.map((g) => (
        <Section key={g.k} title={g.k}>
          {g.items.map((c, i) => {
            const ok = done[c.n + g.k];
            return (
              <Row key={c.n} first={i === 0}>
                <Avatar initials={c.i} />
                <Press feedback="select" scaleTo={0.99} onPress={() => router.push('/prescricao')} style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyStrong">{c.n}</Txt>
                  <Txt v="small" c={C.muted}>
                    {c.s}
                  </Txt>
                </Press>
                <Button
                  label={ok ? 'Feito ✓' : c.a}
                  size="xs"
                  kind={ok ? 'soft' : 'outline'}
                  onPress={() => {
                    if (c.a === 'Rever') return router.push('/prescricao');
                    setDone((d) => ({ ...d, [c.n + g.k]: true }));
                    haptic('success');
                    toast(c.a === 'Ligar' ? `A ligar a ${c.n.split(' ')[0]}…` : c.a === 'Marcar' ? 'Avaliação proposta para Qua 18:00' : 'Mensagem enviada na app');
                  }}
                />
              </Row>
            );
          })}
        </Section>
      ))}
    </TabScreen>
  );
}

const FEEL = ['Bem', 'Cansada', 'Dor ligeira', 'Motivada'];

/** mp3 · PT · registar sessão em menos de um minuto. */
export function RegistarSessao() {
  const router = useRouter();
  const toast = useToast();
  const ex = PRESC.v3.ex.slice(0, 3);
  const [pres, setPres] = useState<'presente' | 'atrasou' | 'faltou'>('presente');
  const [done, setDone] = useState<boolean[]>([true, true, false]);
  const [kg, setKg] = useState(ex.map((e, i) => (i === 0 ? e.kg : i === 1 ? 40 : 35)));
  const [rpe, setRpe] = useState(7);
  const [feel, setFeel] = useState<Record<string, boolean>>({ Bem: true });
  const [goal, setGoal] = useState('Agachamento 65 kg na sessão 8');
  const [flag, setFlag] = useState(false);
  const save = () => {
    haptic('success');
    toast(flag ? 'Sessão guardada. O director técnico foi avisado.' : 'Sessão guardada · 00:42');
    router.back();
  };
  return (
    <StackScreen back="Agenda" eyebrow="Kátia Muondo · 07:30 · 00:42" title="Registar sessão" size={26} right={<Badge label="Plano v3" />} footer={<Footer label="Guardar sessão" onPress={save} />}>
      <Section first title="1 · Presença">
        <Segmented
          value={pres}
          onChange={setPres}
          options={[
            { v: 'presente', l: 'Presente' },
            { v: 'atrasou', l: 'Atrasou' },
            { v: 'faltou', l: 'Faltou' },
          ]}
        />
      </Section>
      {pres !== 'faltou' ? (
        <Animated.View entering={M.enter()} exiting={M.fadeOut()}>
          <Section title="2 · Exercícios e carga · kg">
            {ex.map((e, i) => (
              <Row key={e.n} first={i === 0}>
                <Checkbox on={done[i]!} onChange={(v) => setDone((d) => d.map((x, k) => (k === i ? v : x)))} />
                <View style={{ flex: 1 }}>
                  <Txt v="bodyStrong">{e.n.replace(' com barra', '').replace(' com halteres', '').replace(' sentada', '')}</Txt>
                  <Txt v="tiny" c={C.muted}>
                    {e.sets} × {e.reps} · prescrito {e.load}
                  </Txt>
                </View>
                <Stepper value={kg[i]!} step={2.5} min={0} max={300} format={(v) => String(v).replace('.', ',')} onChange={(v) => setKg((k) => k.map((x, j) => (j === i ? v : x)))} width={110} />
              </Row>
            ))}
          </Section>
          <Section title="3 · Esforço percebido">
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <Press key={n} feedback="select" onPress={() => setRpe(n)} accessibilityLabel={`Esforço ${n}`} accessibilityState={{ selected: rpe === n }} style={{ flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: rpe === n ? C.ink : C.sand }}>
                  <Txt style={[type(12, 500), { color: rpe === n ? C.paper : C.ink }]}>{n}</Txt>
                </Press>
              ))}
            </View>
          </Section>
          <Section title="4 · Como se sentiu">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {FEEL.map((f) => (
                <Chip key={f} label={f} size="sm" on={!!feel[f]} onPress={() => setFeel((x) => ({ ...x, [f]: !x[f] }))} />
              ))}
            </View>
          </Section>
          <Section title="5 · Próximo objectivo">
            <Field value={goal} onChangeText={setGoal} />
          </Section>
        </Animated.View>
      ) : (
        <Section>
          <Note tone="warn" text="Falta registada. A cliente recebe uma mensagem para remarcar e a sessão conta como no-show." />
        </Section>
      )}
      <Section>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line }}>
          <View style={{ flex: 1 }}>
            <Txt v="bodyStrong">6 · Precisa de acompanhamento</Txt>
            <Txt v="small" c={C.muted}>
              Avisa o director técnico
            </Txt>
          </View>
          <Toggle on={flag} onChange={setFlag} accent />
        </View>
      </Section>
    </StackScreen>
  );
}

/** mp4 · PT · prescrição versionada. */
export function Prescricao() {
  const toast = useToast();
  const [v, setV] = useState<'v3' | 'v2' | 'v1'>('v3');
  const p = PRESC[v];
  return (
    <StackScreen back="Kátia Muondo · Força" title="Prescrição" footer={<Footer label="Nova versão do plano" onPress={() => (haptic('success'), toast('Rascunho da v4 criado a partir da v3'))} />}>
      <Section first>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(['v3', 'v2', 'v1'] as const).map((k) => (
            <Chip key={k} label={PRESC[k].label} size="sm" on={v === k} onPress={() => setV(k)} />
          ))}
        </View>
        <Animated.View key={v} entering={M.fade(220)}>
          <View style={{ backgroundColor: C.sand, padding: 12, marginTop: 12 }}>
            <Txt v="small" c={C.grey} style={{ lineHeight: 18 }}>
              {p.note}
            </Txt>
          </View>
          {p.ex.map((e, i) => (
            <Row key={e.n} first={i === 0} style={{ alignItems: 'flex-start', marginTop: i === 0 ? 8 : 0 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Txt v="bodyStrong">{e.n}</Txt>
                  {e.changed ? <Dot color={C.accent} size={6} /> : null}
                </View>
                <Txt v="tiny" c={C.ok}>
                  ↑ {e.up}
                </Txt>
                <Txt v="tiny" c={C.muted}>
                  ↓ {e.down}
                </Txt>
              </View>
              <Txt v="small">
                {e.sets} × {e.reps} · {e.load}
              </Txt>
            </Row>
          ))}
        </Animated.View>
        <Note tone="bad" style={{ marginTop: 14 }} text="Saúde · lesão antiga no joelho esquerdo. Evitar impacto. Visível para PT e director técnico." />
      </Section>
    </StackScreen>
  );
}

/** mp5 · PT · remuneração do mês. */
export function Remuneracao() {
  const toast = useToast();
  const total = PAY_LINES.reduce((a, l) => a + l[4], 0);
  return (
    <StackScreen back="Agenda" eyebrow="Outubro · fecha a 31" title="Remuneração">
      <Section first>
        <Txt style={type(34, 300)}>{kz(total)}</Txt>
        <Txt v="small" c={C.muted}>
          Estimativa · confirmada pelas finanças a 3 Nov
        </Txt>
      </Section>
      <Section>
        {PAY_LINES.map(([o, r, q, u, t], i) => (
          <Reveal key={o} i={i}>
            <Row first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{o}</Txt>
                <Txt v="tiny" c={C.muted}>
                  {q !== '—' ? `${q} × ${u} · ` : ''}
                  {r}
                </Txt>
              </View>
              <Txt v="small" c={t < 0 ? C.bad : t ? C.ink : C.faint}>
                {t < 0 ? '−' : ''}
                {kn(t)}
              </Txt>
            </Row>
          </Reveal>
        ))}
      </Section>
      <Section title="Tempo">
        {PAY_TIME.map(([k, v], i) => (
          <Row key={k} first={i === 0} pad={9}>
            <Txt v="small" style={{ flex: 1 }}>
              {k}
            </Txt>
            <Txt v="small" c={C.muted}>
              {v}
            </Txt>
          </Row>
        ))}
        <Press feedback="select" onPress={() => toast('Pedido de revisão enviado às finanças. Respondem em 3 dias úteis.', 'info')} style={{ paddingTop: 14 }}>
          <Txt style={[type(13, 400), { color: '#9a4c08' }]}>Algo não bate certo? Pedir revisão →</Txt>
        </Press>
      </Section>
    </StackScreen>
  );
}

/** mp6 · PT · transferir cliente durante as férias (com consentimento). */
export function TransferirCliente() {
  const router = useRouter();
  const toast = useToast();
  const [to, setTo] = useState(0);
  const [share, setShare] = useState(SHARE_ITEMS.map(([, on]) => on));
  const sub = SUBS[to]!;
  return (
    <StackScreen
      back="Agenda"
      eyebrow="Férias 18–29 Nov"
      title="Transferir cliente"
      size={26}
      footer={<Footer label="Pedir consentimento à cliente" onPress={() => (haptic('success'), toast('Pedido enviado à Kátia na app e por SMS'), router.back())} />}
    >
      <Section first>
        <Row first>
          <Avatar initials="KM" />
          <View style={{ flex: 1 }}>
            <Txt v="bodyStrong">Kátia Muondo</Txt>
            <Txt v="small" c={C.muted}>
              4 sessões nas tuas férias
            </Txt>
          </View>
        </Row>
      </Section>
      <Section title="Para">
        {SUBS.map((s, i) => (
          <Press key={s.n} feedback="select" scaleTo={0.99} onPress={() => setTo(i)} accessibilityRole="radio" accessibilityState={{ selected: to === i }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 8, borderWidth: to === i ? 2 : 1, borderColor: to === i ? C.ink : C.line }}>
            <Avatar initials={s.i} bg={to === i ? C.ink : C.sand} fg={to === i ? C.paper : C.ink} />
            <View style={{ flex: 1 }}>
              <Txt v="bodyStrong">{s.n}</Txt>
              <Txt v="small" c={C.muted}>
                {s.s}
              </Txt>
            </View>
          </Press>
        ))}
      </Section>
      <Section title={`O que a ${sub.n.split(' ')[0]} vai ver`}>
        {SHARE_ITEMS.map(([l, , can], i) => (
          <Row key={l} first={i === 0} pad={11} style={{ opacity: can ? 1 : 0.5 }}>
            <Txt v="small" style={{ flex: 1 }}>
              {l}
            </Txt>
            <Checkbox on={share[i]!} onChange={(v) => can && setShare((x) => x.map((y, k) => (k === i ? v : y)))} />
          </Row>
        ))}
        <Note style={{ marginTop: 12 }} text="A Kátia recebe um pedido na app e tem de aceitar. O acesso termina sozinho a 29 Nov e fica registado." />
      </Section>
    </StackScreen>
  );
}

/** mp7 · Director técnico · casos clínicos. */
export function Casos() {
  const toast = useToast();
  const [tab, setTab] = useState<'rever' | 'enc' | 'fech'>('rever');
  const [moved, setMoved] = useState<Record<string, 'enc' | 'fech'>>({});
  const stOf = (c: (typeof CASOS)[number]) => moved[c.id] ?? c.st;
  const list = CASOS.filter((c) => stOf(c) === tab);
  const count = (s: string) => CASOS.filter((c) => stOf(c) === s).length;
  return (
    <TabScreen role="dt" eyebrow="Director técnico · Leonor Paím" title="Casos">
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 14 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { v: 'rever', l: 'Por rever', n: count('rever') },
            { v: 'enc', l: 'Encaminhados', n: count('enc') },
            { v: 'fech', l: 'Fechados', n: count('fech') },
          ]}
        />
      </View>
      <Section first>
        {list.map((c, i) => (
          <Animated.View key={c.id} entering={M.enter(i * 30)} exiting={M.fadeOut()} layout={M.layout()} style={{ borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', padding: 14, gap: 6, marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Txt v="bodyStrong">{c.n}</Txt>
              <Badge label={c.tag} tone={c.tone} />
            </View>
            <Txt v="small">{c.d}</Txt>
            <Txt v="tiny" c={C.muted}>
              PT · {c.pt}
            </Txt>
            {tab !== 'fech' ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingTop: 6 }}>
                {tab === 'rever' ? <Button label="Encaminhar a saúde" kind="outline" size="xs" style={{ flex: 1 }} onPress={() => (setMoved((m) => ({ ...m, [c.id]: 'enc' })), toast('Encaminhado para fisioterapia'))} /> : null}
                <Button label={tab === 'rever' ? 'Aprovar plano' : 'Fechar caso'} size="xs" style={{ flex: 1 }} feedback="success" onPress={() => (setMoved((m) => ({ ...m, [c.id]: 'fech' })), toast(tab === 'rever' ? 'Plano aprovado. O PT foi avisado.' : 'Caso fechado'))} />
              </View>
            ) : null}
          </Animated.View>
        ))}
        {!list.length ? <Txt v="small" c={C.muted}>Nada nesta lista.</Txt> : null}
        <Txt v="tiny" c={C.muted} style={{ paddingTop: 6, lineHeight: 16 }}>
          Cada abertura de nota de saúde fica no registo de acessos. Retenção: 2 anos após a saída do membro.
        </Txt>
      </Section>
    </TabScreen>
  );
}

/** Director técnico · equipa técnica. */
export function EquipaTecnica() {
  return (
    <TabScreen role="dt" eyebrow="8 profissionais · semana 45" title="Equipa">
      <View style={{ flexDirection: 'row', backgroundColor: C.sand }}>
        {[
          ['78%', 'Ocupação'],
          ['9', 'Aval. atraso'],
          ['6,2%', 'No-shows'],
        ].map(([v, l], i) => (
          <View key={l} style={{ flex: 1, padding: 14, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.paper }}>
            <Txt style={type(24, 300)}>{v}</Txt>
            <Txt v="label" c={C.muted}>
              {l}
            </Txt>
          </View>
        ))}
      </View>
      <Section first>
        {TEAM_TEC.map((t, i) => (
          <Reveal key={t.n} i={i}>
            <Row first={i === 0}>
              <Avatar initials={t.i} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{t.n}</Txt>
                <Txt v="tiny" c={C.muted}>
                  {t.r} · {t.f} · ocupação {t.occ} · {t.pl} planos a rever
                </Txt>
              </View>
              <Badge label={t.st} tone={t.tone} />
            </Row>
          </Reveal>
        ))}
      </Section>
    </TabScreen>
  );
}
