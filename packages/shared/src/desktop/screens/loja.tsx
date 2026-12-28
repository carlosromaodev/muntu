import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { BY_CAT, CATS, Cat, MARGIN_BY_CAT, MOVES, MY_RECS, MoveKind, PRODUCTS, PROMO_ST, PROMO_TYPES, REC_CLIENTS, RESTOCK, SALES_TODAY, TOP_SOLD, priceOf, product } from '../../data/loja';
import { haptic } from '../../lib/haptics';
import { kn, kz } from '../../lib/format';
import { cartTotals, lineFull, lineTotal, useLoja } from '../../store/loja';
import { C, TONES, type } from '../../theme/tokens';
import { M, Avatar, Button, Checkbox, Chip, ChipGroup, Field, Note, Press, Progress, Segmented, Stepper, TextArea, Toggle, Txt, useToast } from '../../ui';
import { Cols, DPage, KpiRow, Muted, PageHead, Panel, Strong, Table, Tag, Wrap } from '../kit';

type Fil = 'talatona' | 'kilamba' | 'maianga';
const FILS: { v: Fil; l: string }[] = [
  { v: 'talatona', l: 'Talatona' },
  { v: 'kilamba', l: 'Kilamba' },
  { v: 'maianga', l: 'Maianga' },
];
const T = (tone: keyof typeof TONES, l: string) => <Tag l={l} c={TONES[tone].fg} bg={TONES[tone].bg} />;

/** Separadores do módulo de loja do dono (Produtos · Vendas ao vivo · Promoções). */
function stockState(n: number, min: number) {
  return n === 0 ? T('bad', 'Esgotado') : n < min ? T('warn', 'Abaixo do mínimo') : T('ok', 'OK');
}

/** l1 · Dono · produtos e stock. */
export function DProdutos() {
  const toast = useToast();
  const stock = useLoja((s) => s.stock);
  const [cat, setCat] = useState<'todos' | Cat>('todos');
  const [fil, setFil] = useState<Fil>('talatona');
  const rows = PRODUCTS.filter((p) => cat === 'todos' || p.cat === cat);
  const low = PRODUCTS.filter((p) => stock[p.id]![fil] < p.min);
  const value = PRODUCTS.reduce((a, p) => a + p.cost * (stock[p.id]!.talatona + stock[p.id]!.kilamba + stock[p.id]!.maianga), 0);
  return (
    <DPage>
      <PageHead
        title="Produtos e stock"
        sub="Consumíveis, suplementos e acessórios nas 3 filiais"
        actions={[
          { label: 'Contagem de stock', kind: 'outline', onPress: () => toast('Contagem aberta para a Talatona', 'info') },
          { label: '+ Produto', onPress: () => toast('Novo produto: preenche nome, preço e custo', 'info') },
        ]}
      />
      <KpiRow
        hero={{ label: 'Valor em stock', value: value, format: (v) => kz(v), sub: 'A preço de custo' }}
        tiles={[
          { v: '612 400 Kz', l: 'Vendas · Out', sub: '+18% face a Setembro' },
          { v: '39%', l: 'Margem bruta', sub: 'Suplementos 31% · bebidas 58%' },
          { v: String(low.length), l: 'Precisam de reposição', sub: `${low.filter((p) => !stock[p.id]![fil]).length} esgotado`, c: C.bad },
        ]}
      />
      <Cols flex={[1]}>
        <Panel
          title={`Produtos · ${FILS.find((f) => f.v === fil)!.l}`}
          right={<ChipGroup size="sm" value={fil} onChange={setFil} options={FILS.map((f) => [f.v, f.l] as const)} />}
        >
          <ChipGroup size="sm" value={cat} onChange={setCat} options={[{ v: 'todos' as const, l: 'Todos', n: PRODUCTS.length }, ...CATS.map((c) => ({ v: c.v, l: c.l, n: PRODUCTS.filter((p) => p.cat === c.v).length }))]} />
          <Muted>Preço de venda e custo em Kz</Muted>
          <Table
            cols={[{ l: 'Produto', flex: 2 }, { l: 'Categoria' }, { l: 'Preço', align: 'right' }, { l: 'Custo', align: 'right' }, { l: 'Stock', align: 'right' }, { l: 'Mínimo', align: 'right' }, { l: 'Estado', flex: 1.4 }]}
            rows={rows}
            keyOf={(p) => p.id}
            render={(p) => {
              const n = stock[p.id]![fil];
              return [<Strong key="n">{p.n}</Strong>, CATS.find((c) => c.v === p.cat)!.l, kn(p.p), kn(p.cost), <Strong key="s" c={n === 0 ? C.bad : n < p.min ? C.warn : C.ink}>{String(n)}</Strong>, String(p.min), stockState(n, p.min)];
            }}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

/** l2 · Vendas ao vivo (dono, finanças e recepção). */
export function DVendas() {
  const toast = useToast();
  const { transfer } = useLoja();
  const [per, setPer] = useState<'hoje' | 'semana' | 'mes'>('hoje');
  const [ago, setAgo] = useState(4);
  const [done, setDone] = useState<Record<string, true>>({});
  useEffect(() => {
    const t = setInterval(() => setAgo((a) => (a >= 9 ? 1 : a + 1)), 1000);
    return () => clearInterval(t);
  }, []);
  const k = per === 'hoje' ? 1 : per === 'semana' ? 6.4 : 27.1;
  return (
    <DPage>
      <PageHead title="Vendas ao vivo" sub={`Ao vivo · actualizado há ${ago} s`} actions={[<Segmented key="p" value={per} onChange={setPer} options={[{ v: 'hoje', l: 'Hoje' }, { v: 'semana', l: 'Semana' }, { v: 'mes', l: 'Mês' }]} style={{ width: 300 }} />]} />
      <KpiRow
        hero={{ label: 'Vendido', value: Math.round(86400 * k), format: (v) => kz(v), sub: '+18% em relação a ontem' }}
        tiles={[
          { v: String(Math.round(43 * k)), l: 'Vendas', sub: '31 na recepção · 12 na app' },
          { v: '2 010 Kz', l: 'Ticket médio', sub: 'Bebidas em 64% das vendas' },
          { v: kz(Math.round(6500 * k)), l: 'Descontos dados', sub: 'Promoção whey · 3 usos' },
        ]}
      />
      <Cols>
        <Panel title="Compras em tempo real" right={<Muted>Todas as filiais</Muted>}>
          <Table
            cols={[{ l: 'Hora', w: 60 }, { l: 'Cliente' }, { l: 'Produtos', flex: 2 }, { l: 'Filial' }, { l: 'Meio' }, { l: 'Valor', align: 'right' }]}
            rows={SALES_TODAY}
            render={(s) => [s.h, <Strong key="w">{s.who}</Strong>, s.items, s.fil, s.m, kz(s.v)]}
          />
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="Mais vendidos hoje" i={1}>
            {TOP_SOLD.map((t, i) => (
              <View key={t.n} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <Txt style={[type(18, 300), { width: 20 }]}>{i + 1}</Txt>
                <View style={{ flex: 1 }}>
                  <Strong>{t.n}</Strong>
                  <Muted size={12}>{t.s}</Muted>
                </View>
                {t.tag ? T(t.tag === 'Stock baixo' ? 'warn' : 'ink', t.tag) : null}
              </View>
            ))}
          </Panel>
          <Panel title="Por categoria" i={2}>
            {BY_CAT.map(([c, v]) => (
              <View key={c} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt style={type(13, 400)}>{c}</Txt>
                  <Muted>{v}%</Muted>
                </View>
                <Progress value={v / 100} color={c === 'Suplementos' ? C.accent : C.ink} height={4} />
              </View>
            ))}
          </Panel>
          <Panel title="Reposição sugerida" right={T('accent', '3 produtos')} i={3}>
            {RESTOCK.map((r) => (
              <View key={r.id} style={{ gap: 6, paddingVertical: 6 }}>
                <Strong>{r.n}</Strong>
                <Muted size={12}>{r.s}</Muted>
                <Button
                  label={done[r.id] ? 'Feito ✓' : r.a}
                  size="sm"
                  kind={done[r.id] ? 'soft' : 'outline'}
                  style={{ alignSelf: 'flex-start' }}
                  onPress={() => {
                    if (r.id === 'whey') transfer('whey', 'kilamba', 'talatona', 4);
                    setDone((d) => ({ ...d, [r.id]: true }));
                    haptic('success');
                    toast(r.id === 'whey' ? 'Transferência registada' : 'Encomenda enviada à NutriAngola');
                  }}
                />
              </View>
            ))}
            <Muted size={12}>Fornecedor principal: NutriAngola · entrega em 48 h.</Muted>
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** l2 · Dono · promoções e nova promoção. */
export function DPromocoes() {
  const toast = useToast();
  const { promos, decidePromo, addPromo } = useLoja();
  const [f, setF] = useState<'todas' | 'activa' | 'agendada' | 'terminada'>('todas');
  const [kind, setKind] = useState<(typeof PROMO_TYPES)[number]['v']>('pct');
  const [nome, setNome] = useState('Natal em forma');
  const [aplica, setAplica] = useState('Whey e ganho de massa');
  const [pct, setPct] = useState(12);
  const [sms, setSms] = useState(true);
  const margin = 34 - pct;
  const rows = promos.filter((p) => f === 'todas' || p.st === f || (f === 'agendada' && p.st === 'aprovar'));
  return (
    <DPage>
      <PageHead title="Promoções" sub="Descontos em planos, serviços e produtos" actions={[{ label: 'Regras de desconto', kind: 'outline', onPress: () => toast('Mínimo de margem: 15% · desconto máximo na recepção: 10%', 'info') }]} />
      <KpiRow
        tiles={[
          { v: String(promos.filter((p) => p.st === 'activa').length), l: 'Activas', sub: '1 agendada · 1 por aprovar' },
          { v: '2 651 750 Kz', l: 'Receita com promoções', sub: 'Outubro' },
          { v: '412 300 Kz', l: 'Custo dos descontos', sub: '15,5% da receita' },
          { v: '23', l: 'Membros recuperados', sub: 'Com a promoção Novembro forte' },
        ]}
      />
      <Cols>
        <Panel title="Todas as promoções" right={<ChipGroup size="sm" value={f} onChange={setF} options={[['todas', 'Todas'], ['activa', 'Activas'], ['agendada', 'Agendadas'], ['terminada', 'Terminadas']] as const} />}>
          <Table
            cols={[{ l: 'Promoção', flex: 2 }, { l: 'Aplica a' }, { l: 'Público', flex: 1.3 }, { l: 'Estado', flex: 1.2 }, { l: 'Uso' }, { l: 'Receita', align: 'right' }]}
            rows={rows}
            keyOf={(p) => p.id}
            render={(p) => [
              <View key="n" style={{ gap: 2 }}>
                <Strong>{p.n}</Strong>
                <Muted size={12}>{p.d}</Muted>
              </View>,
              p.to,
              p.pub,
              p.st === 'aprovar' ? (
                <View key="a" style={{ flexDirection: 'row', gap: 6 }}>
                  <Button label="Recusar" kind="outline" size="xs" onPress={() => (decidePromo(p.id, false), toast('Recusada', 'info'))} />
                  <Button label="Aprovar" size="xs" onPress={() => (decidePromo(p.id, true), haptic('success'), toast('Aprovada · começa a 27 Nov'))} />
                </View>
              ) : (
                T(PROMO_ST[p.st].tone === 'accent' ? 'accent' : PROMO_ST[p.st].tone, PROMO_ST[p.st].l)
              ),
              p.uses,
              p.rev,
            ]}
          />
        </Panel>
        <Panel title="Nova promoção" i={1}>
          <ChipGroup size="sm" value={kind} onChange={setKind} options={PROMO_TYPES} />
          <Field label="Nome" value={nome} onChangeText={setNome} />
          <Field label="Aplica a" value={aplica} onChangeText={setAplica} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Muted>Desconto</Muted>
            <Stepper value={pct} min={1} max={50} onChange={setPct} format={(v) => `${v}%`} />
          </View>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Field style={{ flex: 1 }} label="Início" value="1 Dez 2026" editable={false} />
            <Field style={{ flex: 1 }} label="Fim" value="31 Dez 2026" editable={false} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt style={type(13, 400)}>Avisar por SMS e na app</Txt>
            <Toggle on={sms} onChange={setSms} />
          </View>
          <Note tone={margin < 15 ? 'bad' : 'ok'} text={`Margem do whey com desconto: ${margin}%. ${margin < 15 ? 'Abaixo' : 'Acima'} do mínimo de 15% definido nas regras.`} />
          <Button
            label="Publicar promoção"
            disabled={margin < 15 || nome.trim().length < 3}
            onPress={() => {
              addPromo({ id: `p${Date.now()}`, n: nome.trim(), d: `−${pct}% · ${aplica}`, to: 'Produtos', pub: 'Todos', st: 'agendada', uses: 'Começa 1 Dez', rev: '—' });
              haptic('success');
              toast(sms ? 'Publicada. Os membros recebem aviso a 1 Dez.' : 'Publicada');
            }}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}

/** l3 · Recepção · loja no balcão. */
export function DLoja() {
  const toast = useToast();
  const { counter, addCounter, clearCounter, sell, saleSeq, stock } = useLoja();
  const { ids, total, saved } = cartTotals(counter);
  const [cat, setCat] = useState<'todos' | Cat>('todos');
  const [meio, setMeio] = useState<'tpa' | 'din' | 'exp' | 'conta'>('tpa');
  const list = PRODUCTS.filter((p) => cat === 'todos' || p.cat === cat);
  return (
    <DPage>
      <PageHead title="Loja" sub="Venda no balcão · turno da tarde" actions={[{ label: 'Levantamentos da app · 2', kind: 'outline', onPress: () => toast('Kátia Muondo: cinto e isotónica · pago', 'info') }]} />
      <Cols flex={[1.7, 1]}>
        <View style={{ gap: 16 }}>
          <ChipGroup size="sm" value={cat} onChange={setCat} options={[{ v: 'todos' as const, l: 'Todos' }, ...CATS]} />
          <Wrap min={170}>
            {list.map((p, i) => {
              const n = stock[p.id]!.talatona;
              const q = counter[p.id] ?? 0;
              return (
                <Animated.View key={p.id} entering={M.enter(i * 25)}>
                  <Press feedback={n ? 'select' : 'error'} disabled={!n} onPress={() => addCounter(p.id)} style={({ hovered }) => ({ padding: 16, gap: 6, backgroundColor: q ? C.sand : hovered ? '#fff' : C.paper, borderWidth: 1, borderColor: q ? C.ink : C.line, opacity: n ? 1 : 0.5, minHeight: 120, justifyContent: 'space-between' })}>
                    <View style={{ gap: 4 }}>
                      <Strong>{p.n}</Strong>
                      <Txt style={type(16, 300)}>{kz(p.p)}</Txt>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Muted size={12}>{n ? `${n} em stock` : 'Esgotado'}</Muted>
                      {p.promo ? T('ink', p.id === 'agua' ? 'Leva 2 por 250' : '−10% veteranos') : q ? T('accent', `× ${q}`) : null}
                    </View>
                  </Press>
                </Animated.View>
              );
            })}
          </Wrap>
        </View>
        <Panel title={`Venda #${saleSeq}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 }}>
            <Avatar initials="KM" />
            <View style={{ flex: 1 }}>
              <Strong>Kátia Muondo</Strong>
              <Muted size={12}>Rede Mensal · 14 meses</Muted>
            </View>
            <Button label="Trocar" kind="ghost" size="xs" />
          </View>
          {ids.map((id) => {
            const p = product(id);
            const n = counter[id]!;
            const disc = lineFull(id, n) - lineTotal(id, n);
            return (
              <Animated.View key={id} entering={M.enter()} layout={M.layout()} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
                <View style={{ flex: 1 }}>
                  <Strong>{p.n}</Strong>
                  {disc ? <Txt style={[type(12, 400), { color: C.ok }]}>{p.promo?.l} · −{kn(disc)}</Txt> : null}
                </View>
                <Stepper value={n} min={0} max={stock[id]!.talatona} onChange={(v) => addCounter(id, v - n)} width={100} />
                <Txt style={[type(13, 400), { width: 80, textAlign: 'right' }]}>{kz(lineTotal(id, n))}</Txt>
              </Animated.View>
            );
          })}
          {!ids.length ? <Muted>Clica nos produtos para juntar.</Muted> : null}
          {saved ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Muted>Descontos aplicados</Muted>
              <Txt style={[type(13, 500), { color: C.ok }]}>−{kz(saved)}</Txt>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 8, borderTopWidth: 1, borderTopColor: C.ink }}>
            <Txt style={type(11, 600, 0.18, true)}>Total</Txt>
            <Txt style={type(26, 300)}>{kz(total)}</Txt>
          </View>
          <ChipGroup size="sm" value={meio} onChange={setMeio} options={[['tpa', 'TPA'], ['din', 'Dinheiro'], ['exp', 'Express'], ['conta', 'Na conta']] as const} />
          <Muted size={12}>Factura por SMS · 923 481 220</Muted>
          <Button label={ids.length ? `Cobrar ${kz(total)}` : 'Junta um produto'} disabled={!ids.length} onPress={() => (sell(counter), clearCounter(), haptic('success'), toast(`Venda #${saleSeq} cobrada`))} />
        </Panel>
      </Cols>
    </DPage>
  );
}

const MOVE_TONE: Record<MoveKind, keyof typeof TONES> = { entrada: 'ok', venda: 'neutral', transf: 'warn', perda: 'bad' };

/** l4 · Finanças · vendas e stock. */
export function DVendasStock() {
  const toast = useToast();
  const [k, setK] = useState<'todos' | MoveKind>('todos');
  return (
    <DPage>
      <PageHead
        title="Vendas e stock"
        sub="Produtos de todas as filiais · Outubro 2026"
        actions={[
          { label: 'Exportar', kind: 'outline', onPress: () => toast('Exportado para Excel', 'info') },
          { label: 'Registar entrada', onPress: () => toast('Entrada: escolhe o fornecedor e a factura', 'info') },
        ]}
      />
      <KpiRow
        hero={{ label: 'Receita de produtos', value: 612400, format: (v) => kz(v), sub: '1 284 vendas' }}
        tiles={[
          { v: '373 560 Kz', l: 'Custo das mercadorias', sub: 'Preço médio de compra' },
          { v: '238 840 Kz', l: 'Margem bruta', sub: '39%' },
          { v: '18 600 Kz', l: 'Perdas', sub: 'Validade e quebras', c: C.bad },
        ]}
      />
      <Cols>
        <Panel title="Movimentos de stock" right={<ChipGroup size="sm" value={k} onChange={setK} options={[['todos', 'Todos'], ['entrada', 'Entradas'], ['venda', 'Vendas'], ['transf', 'Transferências'], ['perda', 'Perdas']] as const} />}>
          <Table
            cols={[{ l: 'Data', w: 64 }, { l: 'Movimento', flex: 1.6 }, { l: 'Produto', flex: 1.4 }, { l: 'Filial', flex: 1.2 }, { l: 'Qtd', align: 'right', w: 50 }, { l: 'Valor', align: 'right' }]}
            rows={MOVES.filter((m) => k === 'todos' || m.k === k)}
            render={(m) => [m.d, <View key="m" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{T(MOVE_TONE[m.k], m.k === 'transf' ? 'Transf.' : m.k)}<Txt numberOfLines={1} style={[type(13, 400), { flexShrink: 1 }]}>{m.m}</Txt></View>, m.p, m.f, m.q, kz(m.v)]}
          />
        </Panel>
        <View style={{ gap: 20 }}>
          <Panel title="Margem por categoria" i={1}>
            {MARGIN_BY_CAT.map(([c, v]) => (
              <View key={c} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt style={type(13, 400)}>{c}</Txt>
                  <Strong>{v}%</Strong>
                </View>
                <Progress value={v / 100} color={v < 35 ? C.accent : C.ink} height={4} />
              </View>
            ))}
          </Panel>
          <Panel title="Custo das promoções em produtos" i={2}>
            <Muted>Leva 2 águas: 15 500 Kz · Whey veteranos: 21 000 Kz</Muted>
          </Panel>
        </View>
      </Cols>
    </DPage>
  );
}

/** l5 · PT · recomendar produtos e promoções. */
export function DRecomendar() {
  const toast = useToast();
  const { sentRecs, sendRec } = useLoja();
  const [c, setC] = useState(0);
  const [picked, setPicked] = useState<Record<string, boolean>>({ massa: true });
  const [note, setNote] = useState('Toma depois do treino, 2 vezes por dia.');
  const cl = REC_CLIENTS[c]!;
  const sent = sentRecs.includes(cl.n);
  return (
    <DPage>
      <PageHead title="Recomendar" sub="Produtos e promoções para os teus clientes" />
      <KpiRow
        tiles={[
          { v: String(18 + sentRecs.length), l: 'Recomendações · Out', sub: '11 compradas' },
          { v: '16 450 Kz', l: 'Comissão em produtos', sub: '5% sobre o valor' },
          { v: '3', l: 'Promoções activas', sub: 'Podes partilhar com clientes' },
        ]}
      />
      <Cols flex={[1, 1]}>
        <Panel title="Enviar recomendação">
          <Muted>Cliente</Muted>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {REC_CLIENTS.map((r, i) => (
              <Chip key={r.n} label={r.n} size="sm" on={c === i} onPress={() => setC(i)} />
            ))}
          </View>
          <Muted size={12}>{cl.s}</Muted>
          <Muted>Produtos</Muted>
          {['massa', 'creatina', 'barra', 'iso'].map(product).map((p) => {
            const out = !p.stock.talatona;
            return <Checkbox key={p.id} on={!!picked[p.id]} onChange={(v) => !out && setPicked((x) => ({ ...x, [p.id]: v }))} label={p.n} sub={out ? 'Esgotado · chega a 2 Nov' : kz(priceOf(p))} style={{ opacity: out ? 0.5 : 1 }} />;
          })}
          <Muted>Nota para o cliente</Muted>
          <TextArea value={note} onChangeText={setNote} />
          <Button label={sent ? 'Enviado ✓' : 'Enviar na app'} disabled={sent || !Object.values(picked).some(Boolean)} onPress={() => (sendRec(cl.n), haptic('success'), toast(`Enviado a ${cl.n}`))} />
        </Panel>
        <Panel title="As tuas recomendações" i={1}>
          <Table
            cols={[{ l: 'Cliente', flex: 1.4 }, { l: 'Produto', flex: 1.4 }, { l: 'Estado' }]}
            rows={[...sentRecs.map((n) => [REC_CLIENTS.find((r) => r.n === n)!.i, n, 'Enviada agora', false] as const), ...MY_RECS]}
            render={([i, n, p, ok]) => [
              <View key="c" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar initials={i} size={30} />
                <Strong>{n}</Strong>
              </View>,
              p,
              ok ? T('ok', 'Comprou') : T('warn', p === 'Enviada agora' ? 'Enviada' : 'Por comprar'),
            ]}
          />
        </Panel>
      </Cols>
    </DPage>
  );
}
