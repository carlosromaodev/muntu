import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { PT_REQUESTS } from '../../data/mobile';
import { ACCESS_LOG, AG_KIND, AgKind, CASOS, PAY_LINES, PAY_TIME, PRESC, SQUAT, TEAM_TEC, VISIT_ST, VISITS, VisitSt, WEEK_DAYS_PT, WEEK_GRID, WEEK_HOURS } from '../../data/tecnico';
import { haptic } from '../../lib/haptics';
import { kn, kz } from '../../lib/format';
import { useMuntu } from '../../store/useMuntu';
import { C, TONES, type } from '../../theme/tokens';
import { M, Avatar, Bars, Button, Checkbox, ChipGroup, Dot, Field, Note, Press, Segmented, Toggle, Txt, useToast } from '../../ui';
import { Cols, DPage, KpiRow, Muted, PageHead, Panel, Strong, Table, Tag } from '../kit';

const T = (tone: keyof typeof TONES, l: string) => <Tag l={l} c={TONES[tone].fg} bg={TONES[tone].bg} />;

function Legend({ kinds }: { kinds: AgKind[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {kinds.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, backgroundColor: AG_KIND[k].bg, borderWidth: k === 'turno' || k === 'ferias' ? 1 : 0, borderColor: C.lineStrong }} />
          <Muted size={12}>{AG_KIND[k].l}</Muted>
        </View>
      ))}
    </View>
  );
}

/** t1 / pt2 · PT · hoje e semana (agenda unificada com conflitos). */
export function DHoje() {
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<'semana' | 'dia' | 'mes'>('semana');
  const [opt, setOpt] = useState(0);
  const [solved, setSolved] = useState(false);
  const opts = [
    ['Propor 19:00 à Kátia', 'Livre na tua agenda e na sala 1'],
    ['Pedir substituto para a aula', 'Leonor Paím está livre'],
    ['Recusar o pedido', 'A Kátia mantém terça 07:00'],
  ];
  return (
    <DPage>
      <PageHead
        title="Agenda"
        sub="Sessões, aulas, turnos, avaliações e ausências no mesmo calendário"
        actions={[
          { label: 'Marcar férias', kind: 'outline', onPress: () => router.navigate('/transferencias' as any) },
          { label: '+ Marcação', onPress: () => router.navigate('/registar-sessao' as any) },
        ]}
      />
      <Cols flex={[2.2, 1]}>
        <Panel title="Semana 28 Out – 2 Nov" right={<Segmented value={view} onChange={setView} options={[{ v: 'semana', l: 'Semana' }, { v: 'dia', l: 'Dia' }, { v: 'mes', l: 'Mês' }]} style={{ width: 260 }} />}>
          <Legend kinds={['sessao', 'aula', 'turno', 'falta', 'conflito', 'aval', 'subst']} />
          <View style={{ flexDirection: 'row', paddingTop: 6 }}>
            <View style={{ width: 34 }} />
            {WEEK_DAYS_PT.map((d, i) => (
              <Txt key={d} style={[type(10, 600, 0.16, true), { flex: 1, textAlign: 'center', color: i === 3 ? C.accentDeep : C.muted }]}>{d}</Txt>
            ))}
          </View>
          {WEEK_HOURS.map((h, r) => (
            <Animated.View key={h} entering={M.fade(200, r * 20)} style={{ flexDirection: 'row', minHeight: 34, borderTopWidth: 1, borderTopColor: C.line }}>
              <Txt style={[type(11, 400), { width: 34, color: C.faint, paddingTop: 4 }]}>{h}</Txt>
              {WEEK_DAYS_PT.map((d, c) => {
                const cell = WEEK_GRID[h]?.[c];
                const k: AgKind | null = cell && cell[0] ? (solved && cell[1] === 'conflito' ? 'sessao' : cell[1]) : null;
                return (
                  <View key={d} style={{ flex: 1, padding: 2 }}>
                    {k ? (
                      <Press feedback="select" scaleTo={0.98} onPress={() => (k === 'sessao' ? router.navigate('/registar-sessao' as any) : null)} style={{ flex: 1, backgroundColor: AG_KIND[k].bg, paddingHorizontal: 6, paddingVertical: 4, borderWidth: k === 'turno' ? 1 : 0, borderColor: C.lineStrong }}>
                        <Txt numberOfLines={1} style={[type(11, 500), { color: AG_KIND[k].fg }]}>
                          {solved && cell![1] === 'conflito' ? 'Kátia M. 19:00' : cell![0]}
                        </Txt>
                      </Press>
                    ) : null}
                  </View>
                );
              })}
            </Animated.View>
          ))}
          <Muted size={12}>O sistema não deixa marcar duas actividades no mesmo horário.</Muted>
        </Panel>
        <View style={{ gap: 20 }}>
          {!solved ? (
            <Panel title="Conflito · Qui 18:00" dot={C.bad} i={1}>
              <Muted>Kátia Muondo pediu remarcação para quinta 18:00. Tens a aula Funcional à mesma hora.</Muted>
              {opts.map(([l, d], i) => (
                <Press key={l} feedback="select" scaleTo={0.99} onPress={() => setOpt(i)} accessibilityRole="radio" accessibilityState={{ selected: opt === i }} style={{ padding: 12, borderWidth: opt === i ? 2 : 1, borderColor: opt === i ? C.ink : C.line, gap: 2 }}>
                  <Strong>{l}</Strong>
                  <Muted size={12}>{d}</Muted>
                </Press>
              ))}
              <Button label="Confirmar" onPress={() => (setSolved(true), haptic('success'), toast(opt === 0 ? 'Proposta enviada à Kátia: quinta 19:00' : opt === 1 ? 'Pedido enviado à Leonor' : 'Pedido recusado'))} />
            </Panel>
          ) : (
            <Animated.View entering={M.pop()}>
              <Note tone="ok" text="Conflito resolvido. A agenda foi actualizada." />
            </Animated.View>
          )}
          <Panel title="Precisa de ti" right={<Muted size={12}>Actualizado 09:41</Muted>} i={2}>
            {[
              ['3', 'Clientes que faltaram', 'Mário 2× seguidas · Délcio · Rosa'],
              ['2', 'Avaliações em atraso', 'Edson há 94 dias · Joana há 61'],
              ['4', 'Planos a rever', 'Prescrição com 6+ semanas sem progressão'],
              ['2', 'Sem contacto há 14 dias', 'Hélder Pinto · Sara Domingos'],
            ].map(([n, l, d], i) => (
              <Press key={l} feedback="select" scaleTo={0.99} onPress={() => router.navigate((i === 2 ? '/prescricoes' : '/clientes') as any)} style={{ flexDirection: 'row', gap: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <Txt style={[type(26, 300), { width: 28 }]}>{n}</Txt>
                <View style={{ flex: 1 }}>
                  <Strong>{l}</Strong>
                  <Muted size={12}>{d}</Muted>
                </View>
              </Press>
            ))}
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** t2 · PT · ficha do cliente e prescrição. */
export function DClientes() {
  const router = useRouter();
  const toast = useToast();
  return (
    <DPage>
      <PageHead
        title="Edson Mateus"
        sub="Hipertrofia · Rede Mensal · cliente desde Jun 2026"
        actions={[
          { label: 'Transferir cliente', kind: 'outline', onPress: () => router.navigate('/transferencias' as any) },
          { label: 'Registar sessão', onPress: () => router.navigate('/registar-sessao' as any) },
        ]}
      />
      <Cols flex={[1, 1]}>
        <Panel title="Avaliação" right={T('bad', 'Em atraso · 94 dias')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {[
              ['Peso', '82,4 kg', '+1,8'],
              ['Massa gorda', '18%', '−2'],
              ['Perímetro braço', '36 cm', '+1,5'],
              ['FC repouso', '64 bpm', '−4'],
            ].map(([l, v, d]) => (
              <View key={l} style={{ flexBasis: 140, flexGrow: 1, padding: 12, backgroundColor: C.canvas, gap: 2 }}>
                <Muted size={12}>{l}</Muted>
                <Txt style={type(20, 300)}>{v}</Txt>
                <Txt style={[type(12, 500), { color: C.ok }]}>{d}</Txt>
              </View>
            ))}
          </View>
          <Button label="Marcar avaliação" kind="outline" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => (haptic('success'), toast('Avaliação proposta para Qua 18:00'))} />
        </Panel>
        <Panel title="Saúde" right={T('warn', 'Restrito')} i={1}>
          <Strong>Evitar flexão profunda do joelho direito</Strong>
          <Muted>O diagnóstico está visível só para o director técnico. O PT vê a restrição para treinar com segurança.</Muted>
          {T('ok', 'Liberado pela fisioterapeuta · 12 Set')}
          <Muted size={12}>Último acesso: Nuno Sebastião · hoje 09:12</Muted>
        </Panel>
      </Cols>
      <PrescPanel />
    </DPage>
  );
}

function PrescPanel({ withChart }: { withChart?: boolean }) {
  const toast = useToast();
  const [v, setV] = useState<'v3' | 'v2' | 'v1'>('v3');
  const p = PRESC[v];
  return (
    <Cols flex={withChart ? [2, 1] : [1]}>
      <Panel title={`Exercícios · ${v}`} right={<ChipGroup size="sm" value={v} onChange={setV} options={(['v3', 'v2', 'v1'] as const).map((k) => [k, PRESC[k].label] as const)} />}>
        <Animated.View key={v} entering={M.fade(220)} style={{ gap: 12 }}>
          <Muted>{p.note}</Muted>
          <Table
            cols={[{ l: 'Exercício', flex: 2 }, { l: 'Séries', w: 56 }, { l: 'Reps', w: 56 }, { l: 'Carga' }, { l: 'Progressão', flex: 1.4 }, { l: 'Regressão', flex: 1.3 }]}
            rows={p.ex}
            render={(e) => [
              <View key="n" style={{ gap: 2 }}>
                <Strong>{e.n}</Strong>
                {e.changed ? <Txt style={[type(11, 500), { color: C.accentDeep }]}>Alterado face à versão anterior</Txt> : null}
              </View>,
              e.sets,
              e.reps,
              e.load,
              <Txt key="u" style={[type(12, 400), { color: C.ok }]}>{e.up}</Txt>,
              <Muted key="d" size={12}>{e.down}</Muted>,
            ]}
          />
        </Animated.View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Comparar versões" kind="outline" size="sm" onPress={() => setV(v === 'v3' ? 'v2' : 'v3')} />
          <Button label="Nova versão" size="sm" onPress={() => (haptic('success'), toast('Rascunho da v4 criado. Cada alteração guarda motivo e autor.'))} />
        </View>
      </Panel>
      {withChart ? (
        <View style={{ gap: 20 }}>
          <Panel title="Saúde" right={<Muted size={12}>Acesso registado</Muted>} i={1}>
            {T('warn', 'Lombar · atenção')}
            <Muted>Dor ligeira ao flectir com carga. Sem diagnóstico médico. Vês só o necessário para treinar; o detalhe clínico fica com a direcção técnica.</Muted>
            <Muted size={12}>Consentimento de partilha: assinado 3 Jul · válido até Jul 2027</Muted>
          </Panel>
          <Panel title="Evolução · agachamento kg" i={2}>
            <Bars data={SQUAT} height={110} colors={(i) => (i === SQUAT.length - 1 ? C.accent : C.ink)} labels={SQUAT.map((_, i) => `S${i + 1}`)} values={(i) => String(SQUAT[i]).replace('.', ',')} />
            <Muted size={12}>Sessões 1 a 6 · RPE médio 7,2 · próxima avaliação 14 Nov</Muted>
          </Panel>
        </View>
      ) : null}
    </Cols>
  );
}

/** pt3 · PT · prescrição versionada. */
export function DPrescricoes() {
  return (
    <DPage>
      <PageHead title="Kátia Muondo · Força" sub="Prescrição v3 · desde 19 Set · objectivo: +10% de força em 12 semanas" />
      <PrescPanel withChart />
    </DPage>
  );
}

/** dr · PT · pedidos de reserva feitos pelos membros. */
export function DPedidos() {
  const toast = useToast();
  const { ptRequests, answerRequest } = useMuntu();
  const [sel, setSel] = useState(PT_REQUESTS[0]!.id);
  const [tab, setTab] = useState<'abertos' | 'aceite' | 'recusado'>('abertos');
  const [alt, setAlt] = useState<string | null>(null);
  const rows = PT_REQUESTS.filter((r) => (tab === 'abertos' ? !ptRequests[r.id] : ptRequests[r.id] === tab));
  const r = PT_REQUESTS.find((x) => x.id === sel) ?? PT_REQUESTS[0]!;
  const count = (t: string) => PT_REQUESTS.filter((x) => (t === 'abertos' ? !ptRequests[x.id] : ptRequests[x.id] === t)).length;
  return (
    <DPage>
      <PageHead title="Pedidos" sub="Reservas de PT feitas pelos membros na app" />
      <Cols flex={[1, 1.3]}>
        <Panel>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { v: 'abertos', l: 'Por responder', n: count('abertos') },
              { v: 'aceite', l: 'Aceites', n: count('aceite') },
              { v: 'recusado', l: 'Recusados', n: count('recusado') },
            ]}
          />
          {rows.map((x) => (
            <Press key={x.id} feedback="select" scaleTo={1} onPress={() => setSel(x.id)} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, backgroundColor: sel === x.id ? C.sand : hovered ? C.canvas : 'transparent' })}>
              <Avatar initials={x.i} size={32} />
              <View style={{ flex: 1 }}>
                <Strong>{x.n}</Strong>
                <Muted size={12}>{x.dias}</Muted>
              </View>
              <Txt style={type(13, 400)}>{kz(x.v)}</Txt>
            </Press>
          ))}
          {!rows.length ? <Muted>Nada nesta lista.</Muted> : null}
        </Panel>
        <Panel title={r.n} right={<Muted>{r.plan}</Muted>} i={1}>
          {[
            ['Frequência', r.dias],
            ['Horário', r.hora],
            ['Pacote', `8 sessões · ${kz(r.v)}`],
          ].map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line }}>
              <Muted>{k}</Muted>
              <Strong>{v}</Strong>
            </View>
          ))}
          {r.id === 'q1' ? <Note text="Quer ganhar força para corrida. Treinou com a Leonor em 2025." /> : null}
          {r.id === 'q1' ? T('warn', 'Saúde · 1 lesão antiga no joelho') : null}
          <Muted>Não dá esse horário? Propõe outro</Muted>
          <ChipGroup size="sm" value={alt ?? ''} onChange={(v) => setAlt(v)} options={['Ter 07:30', 'Qua 18:00', 'Qui 19:00', 'Sáb 10:00'].map((v) => [v, v] as const)} />
          {ptRequests[r.id] ? (
            T(ptRequests[r.id] === 'aceite' ? 'ok' : 'neutral', ptRequests[r.id] === 'aceite' ? 'Aceite' : 'Recusado')
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Recusar" kind="outline" onPress={() => (answerRequest(r.id, 'recusado'), toast('Pedido recusado', 'info'))} />
              <Button label={alt ? `Propor ${alt}` : 'Aceitar pedido'} style={{ flex: 1 }} onPress={() => (answerRequest(r.id, 'aceite'), haptic('success'), toast(alt ? `Proposta enviada: ${alt}` : `${r.n.split(' ')[0]} recebe a confirmação`))} />
            </View>
          )}
        </Panel>
      </Cols>
    </DPage>
  );
}

/** t3 · PT · registar sessão. */
export function DRegistarSessao() {
  const router = useRouter();
  const toast = useToast();
  const ex = PRESC.v3.ex;
  const [pres, setPres] = useState<'presente' | 'atrasado' | 'faltou' | 'cancelou'>('presente');
  const [done, setDone] = useState(ex.map((_, i) => i !== 3));
  const [rpe, setRpe] = useState<number[]>(ex.map((_, i) => (i === 1 ? 8 : 7)));
  const [fb, setFb] = useState('Bom');
  const [obs, setObs] = useState('Ligeiro desconforto no joelho no 4.º set. Reduzi amplitude.');
  const [next, setNext] = useState('Agachamento 65 kg · manter RPE 7');
  const [flag, setFlag] = useState(true);
  const [rev, setRev] = useState(false);
  const save = () => {
    haptic('success');
    toast(flag ? 'Sessão guardada. O director técnico foi sinalizado.' : 'Sessão guardada');
    router.navigate('/hoje' as any);
  };
  return (
    <DPage>
      <PageHead
        title="Registar sessão"
        sub="Edson Mateus · Qua 4 Nov 07:00 · sessão 6 de 12"
        actions={[
          { label: 'Cancelar', kind: 'outline', onPress: () => router.navigate('/hoje' as any) },
          { label: 'Guardar sessão', onPress: save },
        ]}
      />
      <KpiRow hero={{ label: 'Tempo de registo', value: '0:38', sub: 'Pré-preenchido com a prescrição v3', dark: true }} tiles={[]} />
      <Cols flex={[2, 1]}>
        <Panel title="1 · Presença">
          <Segmented value={pres} onChange={setPres} options={[{ v: 'presente', l: 'Presente' }, { v: 'atrasado', l: 'Atrasado' }, { v: 'faltou', l: 'Faltou' }, { v: 'cancelou', l: 'Cancelou' }]} />
          <Strong>2 · Exercícios e 3 · Carga e esforço (RPE)</Strong>
          {ex.map((e, i) => (
            <View key={e.n} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line, opacity: pres === 'faltou' || pres === 'cancelou' ? 0.4 : 1 }}>
              <Checkbox on={done[i]!} onChange={(v) => setDone((d) => d.map((x, k) => (k === i ? v : x)))} />
              <View style={{ flex: 1 }}>
                <Strong>{e.n}</Strong>
                <Muted size={12}>{i === 0 ? '62,5 kg' : e.load}</Muted>
              </View>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[6, 7, 8, 9].map((n) => (
                  <Press key={n} feedback="select" onPress={() => setRpe((r) => r.map((x, k) => (k === i ? n : x)))} style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: rpe[i] === n ? C.ink : C.sand }}>
                    <Txt style={[type(12, 500), { color: rpe[i] === n ? C.paper : C.ink }]}>{n}</Txt>
                  </Press>
                ))}
              </View>
            </View>
          ))}
          <Field label="Observações" value={obs} onChangeText={setObs} />
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="4 · Feedback do cliente" i={1}>
            <ChipGroup size="sm" value={fb} onChange={setFb} options={['Muito difícil', 'Difícil', 'Bom', 'Fácil', 'Muito fácil'].map((v) => [v, v] as const)} />
            <Muted>Disse: “Senti mais força no agachamento.”</Muted>
          </Panel>
          <Panel title="5 · Próximo objectivo" i={2}>
            <Field label="Na próxima sessão" value={next} onChangeText={setNext} />
          </Panel>
          <Panel title="6 · Acompanhamento" i={3}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Strong>Sinalizar ao director técnico</Strong>
                <Muted size={12}>Desconforto no joelho · restrição activa</Muted>
              </View>
              <Toggle on={flag} onChange={setFlag} accent />
            </View>
            <Checkbox on={rev} onChange={setRev} label="Pedir revisão da prescrição" />
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** t4 · PT · remuneração linha a linha. */
export function DRemuneracao() {
  const toast = useToast();
  const total = PAY_LINES.reduce((a, l) => a + l[4], 0);
  return (
    <DPage>
      <PageHead title="Remuneração" sub="Outubro 2026 · fecho a 31 Out · como o valor é calculado" />
      <KpiRow
        hero={{ label: 'A receber', value: total, format: (v) => kz(v), sub: 'Pagamento a 5 Nov' }}
        tiles={[
          { v: '42', l: 'Sessões realizadas', sub: '+3 oferecidas' },
          { v: '12', l: 'Aulas', sub: 'Funcional e HIIT' },
          { v: '16 450 Kz', l: 'Comissões', sub: 'Produtos e planos' },
        ]}
      />
      <Cols flex={[2.2, 1]}>
        <Panel title="Cálculo linha a linha" right={<Button label="Exportar PDF" kind="ghost" size="xs" onPress={() => toast('PDF exportado', 'info')} />}>
          <Table
            cols={[{ l: 'Origem', flex: 1.3 }, { l: 'Regra', flex: 2 }, { l: 'Qtd', w: 44, align: 'right' }, { l: 'Unitário', align: 'right' }, { l: 'Total', align: 'right' }]}
            rows={PAY_LINES}
            render={([o, r, q, u, t]) => [<Strong key="o">{o}</Strong>, <Muted key="r" size={12}>{r}</Muted>, q, u, <Txt key="t" style={[type(14, 500), { color: t < 0 ? C.bad : C.ink }]}>{`${t < 0 ? '−' : ''}${kn(t)} Kz`}</Txt>]}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: C.ink }}>
            <Strong>Total</Strong>
            <Txt style={type(20, 400)}>{kz(total)}</Txt>
          </View>
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="Tempo" i={1}>
            {PAY_TIME.map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Muted>{k}</Muted>
                <Strong>{v}</Strong>
              </View>
            ))}
          </Panel>
          <Panel title="Discordas de uma linha?" i={2}>
            <Muted>Abre um pedido de revisão. As finanças respondem em 3 dias úteis e a linha fica marcada até à decisão.</Muted>
            <Button label="Pedir revisão" kind="outline" onPress={() => (haptic('success'), toast('Pedido de revisão enviado às finanças'))} />
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** t5 · Director técnico · equipa técnica. */
export function DEquipaTecnica() {
  const router = useRouter();
  const toast = useToast();
  const [prop, setProp] = useState(false);
  return (
    <DPage>
      <PageHead title="Equipa técnica" sub="8 profissionais · 3 filiais · semana 45" />
      <KpiRow
        tiles={[
          { v: '78%', l: 'Ocupação média', sub: 'Meta 75–85%' },
          { v: '9', l: 'Avaliações em atraso', sub: '4 PT com atrasos', c: C.bad },
          { v: '14', l: 'Planos sem revisão', sub: '6+ semanas' },
          { v: '6,2%', l: 'No-shows', sub: '−1,1 pts face a Set' },
        ]}
      />
      <Cols>
        <Panel title="Profissionais" right={<Muted>Esta semana</Muted>}>
          <Table
            cols={[{ l: 'Profissional', flex: 1.8 }, { l: 'Função' }, { l: 'Ocupação', align: 'right' }, { l: 'Clientes', align: 'right' }, { l: 'Aval. atraso', align: 'right' }, { l: 'Planos a rever', align: 'right' }, { l: 'Estado', flex: 1.2 }]}
            rows={TEAM_TEC}
            render={(t) => [
              <View key="n" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={t.i} size={30} />
                <View>
                  <Strong>{t.n}</Strong>
                  <Muted size={12}>{t.f}</Muted>
                </View>
              </View>,
              t.r,
              t.occ,
              t.cli,
              t.av,
              t.pl,
              T(t.tone, t.st),
            ]}
          />
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="Casos clínicos" right={T('bad', '2 por encaminhar')} i={1}>
            {CASOS.filter((c) => c.st === 'enc').map((c) => (
              <View key={c.id} style={{ gap: 4, paddingVertical: 6 }}>
                <Strong>{c.n}</Strong>
                <Muted size={12}>
                  {c.pt.split(' ')[0]} · {c.d}
                </Muted>
              </View>
            ))}
            <Button label="Abrir casos" kind="outline" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => router.navigate('/casos' as any)} />
          </Panel>
          <Panel title="Substituto para Sex 6" i={2}>
            <Muted>Nuno de férias. 4 sessões precisam de outro PT.</Muted>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar initials="LP" size={30} />
              <View style={{ flex: 1 }}>
                <Strong>Leonor Paím</Strong>
                <Muted size={12}>Disponível 07:00–11:00 · já viu 2 destes clientes</Muted>
              </View>
            </View>
            <Button label={prop ? 'Proposta enviada ✓' : 'Propor transferência'} disabled={prop} onPress={() => (setProp(true), haptic('success'), toast('Pedido de consentimento enviado ao Edson'))} />
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** Director técnico · casos clínicos. */
export function DCasos() {
  const toast = useToast();
  const [tab, setTab] = useState<'rever' | 'enc' | 'fech'>('rever');
  const [moved, setMoved] = useState<Record<string, 'enc' | 'fech'>>({});
  const stOf = (c: (typeof CASOS)[number]) => moved[c.id] ?? c.st;
  const count = (s: string) => CASOS.filter((c) => stOf(c) === s).length;
  return (
    <DPage>
      <PageHead title="Casos clínicos" sub="Sintomas, condições e planos a adaptar sinalizados pelos PT" />
      <Cols flex={[1]}>
        <Panel title="Casos" right={<Segmented value={tab} onChange={setTab} options={[{ v: 'rever', l: 'Por rever', n: count('rever') }, { v: 'enc', l: 'Encaminhados', n: count('enc') }, { v: 'fech', l: 'Fechados', n: count('fech') }]} style={{ width: 420 }} />}>
          <Table
            cols={[{ l: 'Cliente', flex: 1.2 }, { l: 'Tipo' }, { l: 'Descrição', flex: 2 }, { l: 'PT', flex: 1.2 }, { l: '', flex: 1.6, align: 'right' }]}
            rows={CASOS.filter((c) => stOf(c) === tab)}
            keyOf={(c) => c.id}
            empty="Nada nesta lista."
            render={(c) => [
              <Strong key="n">{c.n}</Strong>,
              T(c.tone, c.tag),
              c.d,
              c.pt,
              tab === 'fech' ? null : (
                <View key="a" style={{ flexDirection: 'row', gap: 6 }}>
                  {tab === 'rever' ? <Button label="Encaminhar" kind="outline" size="xs" onPress={() => (setMoved((m) => ({ ...m, [c.id]: 'enc' })), toast('Encaminhado para fisioterapia'))} /> : null}
                  <Button label={tab === 'rever' ? 'Aprovar plano' : 'Fechar'} size="xs" onPress={() => (setMoved((m) => ({ ...m, [c.id]: 'fech' })), haptic('success'), toast('Feito. O PT foi avisado.'))} />
                </View>
              ),
            ]}
          />
          <Muted size={12}>Cada abertura de nota de saúde fica no registo de acessos. Retenção: 2 anos após a saída do membro.</Muted>
        </Panel>
      </Cols>
    </DPage>
  );
}

/** t6 · Director técnico · transferência consentida. */
export function DTransferencias() {
  const toast = useToast();
  const [st, setSt] = useState<'aberta' | 'concluida' | 'revogada'>('aberta');
  return (
    <DPage>
      <PageHead
        title="Transferência de cliente"
        sub="Edson Mateus · de Nuno Sebastião para Leonor Paím · Sex 6 a Seg 9"
        actions={
          st === 'aberta'
            ? [
                { label: 'Revogar acesso', kind: 'danger', onPress: () => (setSt('revogada'), toast('Acesso revogado', 'info')) },
                { label: 'Concluir transferência', onPress: () => (setSt('concluida'), haptic('success'), toast('Transferência concluída')) },
              ]
            : [T(st === 'concluida' ? 'ok' : 'neutral', st === 'concluida' ? 'Concluída' : 'Revogada')]
        }
      />
      <Cols flex={[1, 1]}>
        <View style={{ gap: 20 }}>
          <Panel title="1 · O que passa para o substituto">
            {[
              ['Prescrição v3 e histórico de cargas', true],
              ['Últimas 3 sessões e observações', true],
              ['Restrição do joelho', true],
              ['Objetivo e feedback do cliente', true],
              ['Diagnóstico clínico', false],
              ['Pagamentos e dados de contacto', false],
            ].map(([l, on]) => (
              <View key={l as string} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                <Txt style={[type(13, 600), { width: 16, color: on ? C.ok : C.faint }]}>{on ? '✓' : '—'}</Txt>
                <Txt style={[type(14, 400), { flex: 1, color: on ? C.ink : C.muted }]}>{l as string}</Txt>
                {!on ? <Muted size={12}>Não partilhado</Muted> : null}
              </View>
            ))}
            <Muted size={12}>Só o necessário para treinar com segurança. O acesso termina a Seg 9.</Muted>
          </Panel>
          <Panel title="2 · Consentimento do cliente" right={T('ok', 'Aceite')} i={1}>
            <Note text="“Olá Edson, o Nuno está de férias até Seg 9. A Leonor Paím pode dar as tuas sessões de Sex. Aceitas partilhar o teu plano com ela?”" />
            {[
              ['Enviado por SMS e na app', 'Ontem 18:20'],
              ['Edson respondeu SIM', 'Ontem 18:34'],
            ].map(([a, b]) => (
              <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Dot color={C.ok} size={8} />
                <Txt style={[type(13, 400), { flex: 1 }]}>{a}</Txt>
                <Muted size={12}>{b}</Muted>
              </View>
            ))}
          </Panel>
        </View>
        <View style={{ gap: 20 }}>
          <Panel title="3 · Passagem de contexto" i={2}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar initials="NS" size={30} />
              <Strong>Nota do Nuno para a Leonor</Strong>
            </View>
            <Muted>Edson aguenta bem volume. Agachamento a 62,5 kg com RPE 7, mas reduzir amplitude se o joelho reclamar. Gosta de saber o porquê de cada exercício.</Muted>
            {T('ok', 'Leonor confirmou leitura · hoje 08:05')}
          </Panel>
          <Panel title="Registo de acessos" right={<Muted size={12}>Guardado 5 anos</Muted>} i={3}>
            <Table cols={[{ l: 'Quando' }, { l: 'Quem' }, { l: 'O quê', flex: 1.3 }, { l: 'Motivo', flex: 1.3 }]} rows={[...ACCESS_LOG]} render={(r) => [...r]} />
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

const NEXT: Partial<Record<VisitSt, VisitSt>> = { 'por-confirmar': 'confirmada', confirmada: 'chegou', lembrete: 'chegou', dt: 'chegou' };

/** t7 · Recepção · visitas e experiências. */
export function DVisitas() {
  const toast = useToast();
  const [k, setK] = useState<'todas' | 'Visita guiada' | 'Aula experimental' | 'Avaliação'>('todas');
  const [st, setSt] = useState<Record<string, VisitSt>>({});
  return (
    <DPage>
      <PageHead title="Visitas e experiências" sub="Marcadas pelos interessados na app ou no site" actions={[{ label: '+ Marcar visita', onPress: () => toast('Nova visita: nome, telefone e objectivo', 'info') }]} />
      <KpiRow
        hero={{ label: 'Hoje', value: '5', sub: '2 visitas · 2 aulas · 1 avaliação' }}
        tiles={[
          { v: '23', l: 'Esta semana', sub: '+8 face à anterior' },
          { v: '38%', l: 'Convertidos', sub: 'Inscreveram-se em 7 dias' },
          { v: '3', l: 'Não vieram', sub: 'Ligar hoje', c: C.bad },
        ]}
      />
      <Cols flex={[1]}>
        <Panel title="Agenda de hoje" right={<ChipGroup size="sm" value={k} onChange={setK} options={[['todas', 'Todas'], ['Visita guiada', 'Visita'], ['Aula experimental', 'Aula experimental'], ['Avaliação', 'Avaliação']] as const} />}>
          <Table
            cols={[{ l: 'Hora', w: 56 }, { l: 'Pessoa', flex: 1.6 }, { l: 'Tipo', flex: 1.2 }, { l: 'Objetivo' }, { l: 'Com quem', flex: 1.2 }, { l: 'Estado', flex: 1.3 }, { l: '', w: 110, align: 'right' }]}
            rows={VISITS.filter((v) => k === 'todas' || v.k === k)}
            keyOf={(v) => v.id}
            render={(v) => {
              const s = st[v.id] ?? v.st;
              const nx = NEXT[s];
              return [
                v.h,
                <View key="p" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar initials={v.i} size={30} />
                  <View>
                    <Strong>{v.n}</Strong>
                    <Muted size={12}>{v.tel}</Muted>
                  </View>
                </View>,
                v.k,
                v.goal,
                v.with,
                T(VISIT_ST[s].tone, VISIT_ST[s].l),
                s === 'chegou' ? null : (
                  <Button key="b" label={s === 'por-confirmar' ? 'Ligar' : 'Check-in'} size="xs" kind={s === 'por-confirmar' ? 'outline' : 'solid'} onPress={() => nx && (setSt((x) => ({ ...x, [v.id]: nx })), haptic('success'), toast(nx === 'chegou' ? `${v.n.split(' ')[0]} fez check-in` : 'Visita confirmada'))} />
                ),
              ];
            }}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}
