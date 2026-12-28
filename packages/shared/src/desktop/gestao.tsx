import React, { useEffect, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Slot, usePathname, useRouter } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { MuntuLogo } from '../brand/Logo';
import { API_HOURS, API_KEYS, ATTENTION, DUNNING, GYM_COUNTS, GYM_PLANS, GYM_ST, GYMS, GymPlan, GymSt, LIMITS, MRR, MRR_M, MT_INVOICES, OVERDUE, PAY_ROUTES, PROMO_CODES, SMS_ROUTES, TICKETS, USAGE, planOf } from '../data/gestao';
import { haptic } from '../lib/haptics';
import { kn, kz } from '../lib/format';
import { C, TONES, type } from '../theme/tokens';
import { M, Avatar, Bars, Button, ChipGroup, Dot, Note, Press, Progress, Txt, useToast, Icon, timing } from '../ui';
import { Cols, DPage, KpiRow, Muted, PageHead, Panel, Strong, Table, Tag } from './kit';
import { DeskLayoutProvider, GUT, GUT_PX, RAIL_W, sizeOf } from './layout';

/** Consola de operação da MUNTU (Telas Gestão G1–G8): os ginásios clientes, cobrança e infraestrutura. */

const NAV: [string, string, string?][] = [
  ['', 'Visão geral'],
  ['ginasios', 'Ginásios', '142'],
  ['cobranca', 'Cobrança', '6'],
  ['planos', 'Planos'],
  ['api', 'API'],
  ['sms', 'SMS e pagamentos'],
  ['suporte', 'Suporte', '4'],
];
const T = (tone: keyof typeof TONES, l: string) => <Tag l={l} c={TONES[tone].fg} bg={TONES[tone].bg} />;
const go = (r: string) => `/operacao${r ? `/${r}` : ''}` as any;

function GNav({ seg, width }: { seg: string; width: number }) {
  const router = useRouter();
  const idx = Math.max(0, NAV.findIndex(([r]) => r === seg || (seg === 'ginasio' && r === 'ginasios')));
  const y = useSharedValue(idx * 42);
  useEffect(() => {
    y.value = withTiming(idx * 42, timing(240));
  }, [idx, y]);
  const hl = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ width, backgroundColor: C.sidebar, height: '100%' }}>
      <View style={{ paddingTop: 28, paddingHorizontal: 24, paddingBottom: 18, gap: 10 }}>
        <MuntuLogo size={20} color={C.paper} descriptorColor="#4a4640" descriptorInk="#d9d4c4" />
        <Txt style={[type(9, 600, 0.24, true), { color: C.stone }]}>Operação MUNTU</Txt>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 14 }}>
        <View>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 42, backgroundColor: C.accent }, hl]} />
          {NAV.map(([r, l, b], i) => (
            <Press key={l} feedback="select" scaleTo={1} onPress={() => i !== idx && router.navigate(go(r))} accessibilityRole="link" accessibilityState={{ selected: i === idx }}>
              {({ hovered }) => {
                const on = i === idx;
                const fg = on ? C.ink : hovered ? C.paper : '#b5b0a5';
                return (
                  <View style={{ height: 42, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22 }}>
                    <Icon name={l} desk size={18} color={fg} />
                    <Txt numberOfLines={1} style={[type(11, 600, 0.16, true), { flex: 1, color: fg }]}>
                      {l}
                    </Txt>
                    {b ? <Txt style={[type(11, 600), { color: on ? C.ink : C.accent }]}>{b}</Txt> : null}
                  </View>
                );
              }}
            </Press>
          ))}
        </View>
      </ScrollView>
      <View style={{ marginHorizontal: 24, paddingTop: 14, paddingBottom: 22, borderTopWidth: 1, borderTopColor: '#3a3834', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 36, height: 36, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={type(12, 600, 0.06)}>AL</Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt style={[type(13, 500), { color: C.paper }]}>Ana Lemos</Txt>
          <Txt style={[type(9, 600, 0.24, true), { color: C.stone }]}>Operações</Txt>
        </View>
        <Press feedback="select" onPress={() => router.replace('/')} accessibilityLabel="Terminar sessão">
          {({ hovered }) => <Txt style={[type(10, 600, 0.18, true), { color: hovered ? C.accent : C.lineStrong }]}>Sair</Txt>}
        </Press>
      </View>
    </View>
  );
}

/** Estrutura da consola: menu lateral próprio (ou faixa de separadores em janelas estreitas). */
export function GestaoShell() {
  const path = usePathname();
  const router = useRouter();
  const seg = path.replace(/^\/operacao\/?/, '').split('/')[0] ?? '';
  const { width, height } = useWindowDimensions();
  const size = sizeOf(width);
  const rail = RAIL_W[size];
  const label = NAV.find(([r]) => r === seg)?.[1] ?? (seg === 'ginasio' ? 'Ginásios · Mwangolé Fit' : 'Visão geral');
  return (
    <DeskLayoutProvider value={{ size, window: width, content: width - rail, gut: GUT_PX[size], drawer: rail === 0 }}>
      <View style={{ flexDirection: 'row', width, height, backgroundColor: C.canvas, overflow: 'hidden' }}>
        {rail ? <GNav seg={seg} width={rail} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: GUT, backgroundColor: C.paper, borderBottomWidth: 1, borderBottomColor: C.line }}>
            <Txt style={[type(10, 600, 0.22, true), { color: C.muted }]}>MUNTU</Txt>
            <Txt style={{ color: '#c9c3b1' }}>/</Txt>
            <Txt numberOfLines={1} style={[type(10, 600, 0.22, true), { flexShrink: 1 }]}>
              {label}
            </Txt>
            <View style={{ flex: 1 }} />
            <Press feedback="select" onPress={() => router.navigate(go('ginasios'))} style={({ hovered }) => ({ flexBasis: 320, flexShrink: 1, minWidth: 120, height: 40, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: hovered ? '#e0d9c5' : C.sand })}>
              <Txt numberOfLines={1} style={[type(10, 600, 0.18, true), { color: C.grey }]}>
                Procurar · ginásio, NIF, factura
              </Txt>
            </Press>
          </View>
          {rail ? null : (
            <ScrollView horizontal style={{ flexGrow: 0, backgroundColor: C.sidebar }} contentContainerStyle={{ paddingHorizontal: 8 }}>
              {NAV.map(([r, l]) => {
                const on = r === seg || (seg === 'ginasio' && r === 'ginasios');
                return (
                  <Press key={l} feedback="select" onPress={() => router.navigate(go(r))} style={{ height: 40, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: on ? C.accent : 'transparent' }}>
                    <Txt style={[type(10, 600, 0.16, true), { color: on ? C.ink : '#b5b0a5' }]}>{l}</Txt>
                  </Press>
                );
              })}
            </ScrollView>
          )}
          <Slot />
        </View>
      </View>
    </DeskLayoutProvider>
  );
}

/** g1 · Visão geral. */
export function GVisao() {
  const router = useRouter();
  const toast = useToast();
  const paid = GYM_PLANS.filter((p) => p.p);
  return (
    <DPage>
      <PageHead title="Visão geral" sub="Outubro 2026 · todos os ginásios na MUNTU" />
      <KpiRow
        hero={{ label: 'Receita recorrente', value: 9840000, format: (v) => kz(v), sub: '+6,2% face a Setembro' }}
        tiles={[
          { v: '142', l: 'Ginásios activos', sub: '11 novos · 3 cancelaram' },
          { v: '38 410', l: 'Membros na rede', sub: '+1 920 este mês' },
          { v: '2,1%', l: 'Cancelamentos', sub: 'Meta abaixo de 2,5%', c: C.ok },
        ]}
      />
      <Cols>
        <Panel title="Receita recorrente por mês" right={<Muted size={12}>Kz · últimos 12 meses</Muted>}>
          <Bars data={MRR} height={160} colors={(i) => (i === MRR.length - 1 ? C.accent : C.ink)} labels={MRR_M} values={(i) => (i === MRR.length - 1 ? `${String(MRR[i]).replace('.', ',')} M` : null)} />
        </Panel>
        <Panel title="Por plano" right={<Muted size={12}>142 ginásios</Muted>} i={1}>
          {GYM_PLANS.map((p) => (
            <View key={p.id} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Strong>{p.n}</Strong>
                <Muted size={12}>
                  {p.gyms} · {p.p ? kz(p.p * p.gyms) : '—'}
                </Muted>
              </View>
              <Progress value={p.gyms / 60} color={p.id === 'forca' ? C.accent : C.ink} height={4} />
            </View>
          ))}
          <Muted size={12}>{paid.reduce((a, p) => a + p.gyms, 0)} ginásios pagantes</Muted>
        </Panel>
      </Cols>
      <Cols flex={[1]}>
        <Panel title="Precisa de atenção" right={<Button label="Ver tudo →" kind="ghost" size="xs" onPress={() => router.navigate(go('ginasios'))} />} i={2}>
          <Table
            cols={[{ l: 'Ginásio', flex: 1.6 }, { l: 'Situação', flex: 1.4 }, { l: 'Desde' }, { l: 'Valor' }, { l: '', w: 110, align: 'right' }]}
            rows={ATTENTION}
            render={(a) => [
              <View key="g" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={a.i} size={30} />
                <View>
                  <Strong>{a.n}</Strong>
                  <Muted size={12}>{a.s}</Muted>
                </View>
              </View>,
              T(a.tone, a.st),
              a.since,
              a.v,
              <Button key="b" label={a.act} size="xs" kind="outline" onPress={() => (a.act === 'Ver uso' ? router.navigate(go('api')) : toast(`A ligar a ${a.n}…`, 'info'))} />,
            ]}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

/** g2 · Ginásios clientes. */
export function GGinasios() {
  const router = useRouter();
  const toast = useToast();
  const [st, setSt] = useState<'todos' | GymSt>('todos');
  const [plan, setPlan] = useState<'todos' | GymPlan>('todos');
  const rows = GYMS.filter((g) => (st === 'todos' || g.st === st) && (plan === 'todos' || g.plan === plan));
  return (
    <DPage>
      <PageHead
        title="Ginásios"
        sub="142 clientes · 3 em risco"
        actions={[
          { label: 'Exportar', kind: 'outline', onPress: () => toast('Exportado para Excel', 'info') },
          { label: '+ Novo ginásio', onPress: () => router.navigate('/criar-conta' as any) },
        ]}
      />
      <Cols flex={[1]}>
        <Panel title="Clientes" right={<Muted size={12}>Ordenado por última actividade</Muted>}>
          <ChipGroup
            size="sm"
            value={st}
            onChange={setSt}
            options={[
              { v: 'todos' as const, l: 'Todos', n: GYM_COUNTS.todos },
              { v: 'activo' as const, l: 'Activos', n: GYM_COUNTS.activo },
              { v: 'teste' as const, l: 'Em teste', n: GYM_COUNTS.teste },
              { v: 'falhou' as const, l: 'Pagamento falhou', n: GYM_COUNTS.falhou },
              { v: 'suspenso' as const, l: 'Suspensos', n: GYM_COUNTS.suspenso },
            ]}
          />
          <ChipGroup size="sm" value={plan} onChange={setPlan} options={[{ v: 'todos' as const, l: 'Todos os planos' }, ...GYM_PLANS.map((p) => ({ v: p.id, l: p.n }))]} />
          <Table
            cols={[{ l: 'Ginásio', flex: 1.8 }, { l: 'Plano' }, { l: 'Filiais', align: 'right', w: 60 }, { l: 'Membros', align: 'right' }, { l: 'Mensalidade', align: 'right' }, { l: 'Estado', flex: 1.3 }, { l: 'Último acesso' }]}
            rows={rows}
            keyOf={(g) => g.id}
            empty="Nenhum ginásio com estes filtros."
            onRow={() => router.navigate(go('ginasio'))}
            render={(g) => [
              <View key="g" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={g.i} size={30} />
                <View>
                  <Strong>{g.n}</Strong>
                  <Muted size={12}>{g.city}</Muted>
                </View>
              </View>,
              planOf(g.plan).n,
              String(g.fil),
              kn(g.mem),
              planOf(g.plan).p ? kz(planOf(g.plan).p) : 'Grátis',
              T(GYM_ST[g.st].tone, GYM_ST[g.st].l),
              g.last,
            ]}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

/** g3 · Detalhe do ginásio. */
export function GGinasio() {
  const toast = useToast();
  const [susp, setSusp] = useState(false);
  const [note, setNote] = useState(false);
  return (
    <DPage>
      <PageHead
        title="Mwangolé Fit"
        sub="Cliente desde Mar 2025 · NIF 5417 0021 88 · Luanda"
        actions={[
          { label: 'Entrar como suporte', kind: 'outline', onPress: () => toast('Sessão de suporte aberta · fica no registo do ginásio', 'info') },
          { label: susp ? 'Reactivar' : 'Suspender', kind: susp ? 'outline' : 'danger', onPress: () => (setSusp((s) => !s), toast(susp ? 'Conta reactivada' : 'Conta suspensa · membros mantêm acesso 7 dias', 'info')) },
          { label: 'Mudar plano', onPress: () => (haptic('success'), toast('Proposta de Titã enviada ao dono')) },
        ]}
      />
      <KpiRow
        hero={{ label: 'Plano', value: 'Força', sub: '69 000 Kz por mês', dark: true }}
        tiles={[
          { v: '69 000 Kz', l: 'Próxima factura', sub: '1 Nov · Multicaixa Express' },
          { v: '1 243', l: 'Membros activos', sub: '+48 este mês' },
          { v: susp ? 'Suspensa' : 'Boa', l: 'Saúde da conta', sub: 'Entra todos os dias · 0 tickets', c: susp ? C.bad : C.ok },
        ]}
      />
      <Cols>
        <Panel title="Uso face ao plano" right={T('warn', 'Perto do limite')}>
          {USAGE.map(([l, v, max, txt]) => (
            <View key={l} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt style={type(13, 400)}>{l}</Txt>
                <Muted size={12}>{txt}</Muted>
              </View>
              <Progress value={v / max} color={v / max > 0.8 ? C.accent : C.ink} height={4} />
            </View>
          ))}
          <Note text="Ao abrir uma 4.ª filial precisa do plano Titã. Sugestão enviada ao dono a 22 Out." />
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="Facturas da MUNTU" i={1}>
            <Table cols={[{ l: 'Factura', flex: 1.4 }, { l: 'Mês' }, { l: 'Valor', align: 'right' }, { l: 'Estado' }]} rows={[...MT_INVOICES]} render={([f, m, v]) => [f, m, kz(v), T('ok', 'Paga')]} />
          </Panel>
          <Panel title="Contactos" i={2}>
            {[
              ['PN', 'Paulo Neto', 'Dono · 927 220 001'],
              ['JA', 'Jorge Afonso', 'Finanças · 925 700 410'],
            ].map(([i, n, d]) => (
              <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={i!} size={30} />
                <View>
                  <Strong>{n}</Strong>
                  <Muted size={12}>{d}</Muted>
                </View>
              </View>
            ))}
          </Panel>
          <Panel title="Notas da equipa MUNTU" right={<Button label={note ? 'Guardada' : '+ Nota'} kind="ghost" size="xs" onPress={() => setNote(true)} />} i={3}>
            <Muted>Passou de Impulso para Força em Setembro. Interessado em marca branca para a abertura no Kilamba.</Muted>
            <Muted size={12}>Ana Lemos · 22 Out</Muted>
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

const OD_ST = { aviso: ['bad', 'Aviso de suspensão', 'Ligar'], tentar: ['warn', 'A tentar', 'Reenviar'], suspenso: ['neutral', 'Suspenso', 'Reactivar'] } as const;

/** g4 · Cobrança das subscrições. */
export function GCobranca() {
  const toast = useToast();
  const [done, setDone] = useState<Record<string, true>>({});
  return (
    <DPage>
      <PageHead
        title="Cobrança"
        sub="Subscrições dos ginásios · Outubro 2026"
        actions={[
          { label: 'Exportar SAF-T', kind: 'outline', onPress: () => toast('SAF-T de Outubro exportado', 'info') },
          { label: 'Emitir factura', onPress: () => toast('Escolhe o ginásio e o período', 'info') },
        ]}
      />
      <KpiRow
        hero={{ label: 'Facturado', value: 6449935, format: (v) => kz(v), sub: '104 facturas' }}
        tiles={[
          { v: '6 104 936 Kz', l: 'Recebido', sub: '98 pagas · 95%' },
          { v: '344 999 Kz', l: 'Em atraso', sub: '6 facturas', c: C.bad },
          { v: '206 997 Kz', l: 'Recuperado', sub: '3 depois de lembrete', c: C.ok },
        ]}
      />
      <Cols flex={[1, 2.2]}>
        <Panel title="Recuperação de pagamentos">
          {DUNNING.map(([l, n, d], i) => (
            <View key={l} style={{ flexDirection: 'row', gap: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <Txt style={[type(24, 300), { width: 24 }]}>{n}</Txt>
              <View style={{ flex: 1 }}>
                <Strong>{l}</Strong>
                <Muted size={12}>{d}</Muted>
              </View>
            </View>
          ))}
        </Panel>
        <Panel title="Facturas em atraso" right={<Muted size={12}>6 facturas</Muted>} i={1}>
          <Table
            cols={[{ l: 'Ginásio', flex: 1.6 }, { l: 'Factura', flex: 1.2 }, { l: 'Meio' }, { l: 'Valor', align: 'right' }, { l: 'Tentativas', align: 'right' }, { l: 'Estado', flex: 1.3 }, { l: '', w: 100, align: 'right' }]}
            rows={OVERDUE}
            keyOf={(o) => o.id}
            render={(o) => {
              const [tone, l, a] = OD_ST[o.st];
              return [
                <View key="g" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar initials={o.i} size={30} />
                  <View>
                    <Strong>{o.n}</Strong>
                    <Muted size={12}>{o.plan}</Muted>
                  </View>
                </View>,
                o.fac,
                o.meio,
                kz(o.v),
                `${o.tries} de 3`,
                done[o.id] ? T('ok', a === 'Reactivar' ? 'Reactivado' : 'Feito') : T(tone, l),
                done[o.id] ? null : <Button key="b" label={a} size="xs" kind="outline" onPress={() => (setDone((d) => ({ ...d, [o.id]: true })), haptic('success'), toast(a === 'Ligar' ? `A ligar a ${o.n}…` : a === 'Reenviar' ? 'Pedido de pagamento reenviado' : 'Conta reactivada'))} />,
              ];
            }}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

/** g5 · Planos e preços. */
export function GPlanos() {
  const toast = useToast();
  const [codes, setCodes] = useState(PROMO_CODES);
  return (
    <DPage>
      <PageHead
        title="Planos e preços"
        sub="O que cada ginásio paga e pode usar"
        actions={[
          { label: 'Histórico de preços', kind: 'outline', onPress: () => toast('Último ajuste: Força passou de 64 900 para 69 000 Kz em Jan 2026', 'info') },
          { label: 'Novo plano', onPress: () => toast('Novo plano: nome, preço e limites', 'info') },
        ]}
      />
      <KpiRow tiles={GYM_PLANS.map((p) => ({ v: p.p ? kz(p.p) : 'Grátis', l: p.n, sub: `${p.gyms} ginásios · ${p.p ? 'por mês · IVA incluído' : 'para sempre'}`, c: p.id === 'forca' ? C.accentDeep : undefined }))} />
      <Cols flex={[2, 1]}>
        <Panel title="Limites por plano" right={<Button label="Editar →" kind="ghost" size="xs" onPress={() => toast('Edição de limites aberta', 'info')} />}>
          <Table cols={[{ l: '', flex: 1.3 }, { l: 'Base' }, { l: 'Impulso' }, { l: 'Força' }, { l: 'Titã', flex: 1.4 }]} rows={LIMITS} render={([l, ...v]) => [<Strong key="l">{l}</Strong>, ...v]} />
        </Panel>
        <Panel title="Códigos promocionais" right={<Button label="+ Código" kind="ghost" size="xs" onPress={() => setCodes((c) => [{ c: 'NATAL26', on: true, d: '−10% durante 2 meses · Todos', uses: 0 }, ...c])} />} i={1}>
          {codes.map((c, i) => (
            <Animated.View key={c.c} entering={M.enter()} style={{ gap: 4, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt style={type(14, 600, 0.12)}>{c.c}</Txt>
                {T(c.on ? 'ok' : 'neutral', c.on ? 'Activo' : 'Terminado')}
              </View>
              <Muted size={12}>{c.d}</Muted>
              <Muted size={12}>{c.uses} usos</Muted>
            </Animated.View>
          ))}
        </Panel>
      </Cols>
    </DPage>
  );
}

/** g6 · API. */
export function GApi() {
  const toast = useToast();
  const [revoked, setRevoked] = useState<Record<string, true>>({});
  return (
    <DPage>
      <PageHead
        title="API"
        sub="Chaves, uso e webhooks dos ginásios"
        actions={[
          { label: 'Registo de pedidos', kind: 'outline', onPress: () => toast('Registo dos últimos 7 dias', 'info') },
          { label: 'Webhooks', kind: 'outline', onPress: () => toast('12 webhooks falhados em 3 ginásios', 'info') },
        ]}
      />
      <KpiRow
        tiles={[
          { v: '182 400', l: 'Pedidos hoje', sub: 'Pico às 07:00' },
          { v: '0,4%', l: 'Taxa de erro', sub: 'Meta abaixo de 1%', c: C.ok },
          { v: '84 ms', l: 'Tempo de resposta', sub: 'Percentil 95 · 212 ms' },
          { v: '12', l: 'Webhooks falhados', sub: '3 ginásios', c: C.bad },
        ]}
      />
      <Cols>
        <Panel title="Pedidos por hora" right={<Muted size={12}>Hoje · todas as chaves</Muted>}>
          <Bars data={API_HOURS} height={140} colors={(i) => (i === 7 ? C.accent : C.ink)} labels={API_HOURS.map((_, i) => (i % 6 === 0 || i === 23 ? String(i).padStart(2, '0') : ''))} />
        </Panel>
        <Panel title="Exemplo de pedido" i={1}>
          <View style={{ backgroundColor: C.ink, padding: 16, gap: 6 }}>
            {['GET /v1/membros?filial=talatona', 'Authorization: Bearer mk_live_••••8f2a', '200 OK · 84 ms · 1 243 resultados'].map((l, i) => (
              <Txt key={l} style={[type(12, 400), { color: i === 2 ? '#7fbf95' : C.sand, fontFamily: 'monospace' }]}>
                {l}
              </Txt>
            ))}
          </View>
          <Muted size={12}>Documentação em muntu.ao/api · versão 1.4</Muted>
        </Panel>
      </Cols>
      <Cols flex={[1]}>
        <Panel title="Chaves activas" right={<Button label="+ Nova chave" kind="ghost" size="xs" onPress={() => toast('Nova chave: escolhe o ginásio e as permissões', 'info')} />} i={2}>
          <Table
            cols={[{ l: 'Nome', flex: 1.6 }, { l: 'Ginásio', flex: 1.2 }, { l: 'Chave', flex: 1.3 }, { l: 'Permissões', flex: 1.2 }, { l: 'Pedidos 24 h', align: 'right' }, { l: 'Último uso', flex: 1.1 }, { l: '', w: 80, align: 'right' }]}
            rows={API_KEYS.filter((k) => !revoked[k.id])}
            keyOf={(k) => k.id}
            render={(k) => [
              <View key="n" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={k.i} size={30} />
                <View>
                  <Strong>{k.n}</Strong>
                  <Muted size={12}>{k.s}</Muted>
                </View>
              </View>,
              k.gym,
              k.key,
              T('ink', k.perm),
              k.req,
              k.warn ? T('warn', k.last) : k.last,
              <Button key="r" label="Revogar" kind="ghost" size="xs" onPress={() => (setRevoked((r) => ({ ...r, [k.id]: true })), toast('Chave revogada', 'info'))} />,
            ]}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

function RouteRow({ r, i }: { r: { n: string; s: string; st: string; ok: boolean; pct: number }; i: number }) {
  return (
    <View style={{ gap: 6, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Dot color={r.ok ? C.ok : C.warn} />
        <View style={{ flex: 1 }}>
          <Strong>{r.n}</Strong>
          <Muted size={12}>{r.s}</Muted>
        </View>
        {T(r.ok ? 'ok' : 'warn', r.st)}
        <Txt style={[type(14, 500), { width: 44, textAlign: 'right' }]}>{r.pct}%</Txt>
      </View>
      <Progress value={r.pct / 100} color={r.ok ? C.ok : C.warn} height={3} />
    </View>
  );
}

/** g7 · SMS e pagamentos. */
export function GSms() {
  const toast = useToast();
  return (
    <DPage>
      <PageHead
        title="SMS e pagamentos"
        sub="Fornecedores ligados à MUNTU"
        actions={[
          { label: 'Comprar créditos', kind: 'outline', onPress: () => toast('Pedido de 500 000 créditos enviado à Unitel', 'info') },
          { label: 'Ver falhas', kind: 'outline', onPress: () => toast('9 083 SMS falharam: 71% números inválidos', 'info') },
        ]}
      />
      <KpiRow
        tiles={[
          { v: '412 880', l: 'SMS enviados · Out', sub: 'Todos os ginásios' },
          { v: '97,8%', l: 'Entregues', sub: '9 083 falharam' },
          { v: '1 240 000', l: 'Créditos SMS', sub: 'Chega para ~11 dias', c: C.warn },
          { v: '48 210', l: 'Pagamentos processados', sub: 'Membros a pagar aos ginásios' },
        ]}
      />
      <Cols flex={[1, 1]}>
        <Panel title="Envio de SMS" right={<Muted size={12}>Entrega nas últimas 24 h</Muted>}>
          {SMS_ROUTES.map((r, i) => (
            <RouteRow key={r.n} r={r} i={i} />
          ))}
          <Muted size={12}>Remetentes aprovados: 96 ginásios usam o próprio nome. 4 pedidos à espera da operadora.</Muted>
        </Panel>
        <Panel title="Pagamentos dos membros" right={<Muted size={12}>Hoje</Muted>} i={1}>
          {PAY_ROUTES.map((r, i) => (
            <RouteRow key={r.n} r={r} i={i} />
          ))}
        </Panel>
      </Cols>
    </DPage>
  );
}

/** g8 · Suporte. */
export function GSuporte() {
  const toast = useToast();
  const [who, setWho] = useState<Record<string, string>>({});
  const PR = { Alta: 'bad', Média: 'warn', Baixa: 'neutral' } as const;
  return (
    <DPage>
      <PageHead
        title="Suporte"
        sub="Pedidos de ajuda dos ginásios"
        actions={[
          { label: 'Base de conhecimento', kind: 'outline', onPress: () => toast('48 artigos · o mais lido: importar membros', 'info') },
          { label: 'Novo pedido', onPress: () => toast('Novo pedido: ginásio, assunto e prioridade', 'info') },
        ]}
      />
      <KpiRow
        hero={{ label: 'Abertos', value: '14', sub: '4 sem resposta' }}
        tiles={[
          { v: '38 min', l: 'Primeira resposta', sub: 'Meta 1 hora', c: C.ok },
          { v: '212', l: 'Resolvidos · Out', sub: '94% no prazo' },
          { v: '4,7', l: 'Satisfação', sub: 'De 5 · 168 respostas' },
        ]}
      />
      <Cols flex={[1]}>
        <Panel title="Fila" right={<Muted size={12}>Mais antigos primeiro</Muted>}>
          <Table
            cols={[{ l: 'Pedido', w: 70 }, { l: 'Ginásio', flex: 1.2 }, { l: 'Assunto', flex: 2.2 }, { l: 'Prioridade' }, { l: 'Responsável', flex: 1.3 }, { l: 'Há', w: 50, align: 'right' }]}
            rows={TICKETS}
            keyOf={(t) => t.id}
            render={(t) => {
              const w = t.who ?? who[t.id] ?? null;
              return [
                <Strong key="i">{t.id}</Strong>,
                t.gym,
                t.t,
                T(PR[t.pr], t.pr),
                w ? (
                  <View key="w" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar initials={w.split(' ').map((x) => x[0]).join('')} size={26} />
                    <View>
                      <Txt style={type(13, 500)}>{w}</Txt>
                      {t.role ? <Muted size={11}>{t.role}</Muted> : null}
                    </View>
                  </View>
                ) : (
                  <Button key="a" label="Atribuir a mim" kind="outline" size="xs" onPress={() => (setWho((x) => ({ ...x, [t.id]: 'Ana Lemos' })), haptic('success'), toast(`${t.id} atribuído a ti`))} />
                ),
                t.h,
              ];
            }}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}
