import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { ProductPicture } from '../ProductPicture';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { BY_CAT, DELIVERY, MY_PROMOS, PAID_CHALLENGE, PRODUCTS, PROMO_ST, PROMO_TYPES, PURCHASES, Product, REC_CLIENTS, RESTOCK, SALES_BY_FIL, SALES_HOURS, SALES_TODAY, TODAY_PLAN, TOP_SOLD, priceOf, product } from '../../data/loja';
import { haptic } from '../../lib/haptics';
import { kn, kz } from '../../lib/format';
import { cartTotals, lineFull, lineTotal, useLoja } from '../../store/loja';
import { C, GUTTER, type } from '../../theme/tokens';
import { M, Avatar, Badge, Bars, Button, Checkbox, Chip, Field, Note, Press, Progress, Reveal, Row, Segmented, Stepper, TextArea, Txt, useToast } from '../../ui';
import { Footer, Section, StackScreen, TabScreen } from '../Layout';

const stockLine = (p: Product, n: number) => (n > 0 ? `${n} na Talatona` : 'Esgotado na Talatona');

/** Mantém as etiquetas fora da imagem, mesmo nos cartões estreitos. */
function Thumb({ p, detail = false }: { p: Product; detail?: boolean }) {
  return (
    <View style={{ ...(Platform.OS === 'web' ? { height: detail ? 150 : 92 } : { gap: 4 }), backgroundColor: p.kind === 'treino' ? C.sand : C.canvas, padding: 10, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
        <Txt style={[type(8, 600, 0.2, true), { color: C.muted }]}>{p.kind === 'treino' ? 'Treino' : 'Consumo'}</Txt>
        {p.rec ? <Badge label="Indicado" tone="accent" style={{ paddingVertical: 2, paddingHorizontal: 5 }} /> : p.promo && p.id !== 'agua' ? <Badge label="−10%" tone="ink" style={{ paddingVertical: 2, paddingHorizontal: 5 }} /> : null}
      </View>
      <ProductPicture id={p.id} size={detail ? 208 : 112} />
      <Txt style={Platform.OS === 'web' ? type(20, 300) : type(12, 500)}>{p.tag}</Txt>
    </View>
  );
}

/** Cabeçalho com o atalho do carrinho e o número de artigos. */
function CartButton() {
  const router = useRouter();
  const n = cartTotals(useLoja((s) => s.cart)).n;
  return (
    <Press feedback="select" onPress={() => router.push('/carrinho')} accessibilityLabel={`Carrinho com ${n} artigos`} style={{ height: 26, paddingHorizontal: 8, backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Txt style={[type(9, 600, 0.2, true), { color: C.paper }]}>Carrinho</Txt>
      {n ? (
        <Animated.View key={n} entering={M.pop()} style={{ minWidth: 16, height: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={type(10, 600)}>{n}</Txt>
        </Animated.View>
      ) : null}
    </Press>
  );
}

/** m9 / ml1 / ml10 · Loja do membro: produtos e histórico de compras. */
export function Loja() {
  const router = useRouter();
  const toast = useToast();
  const { cart, addCart, stock } = useLoja();
  const [tab, setTab] = useState<'prod' | 'hist'>('prod');
  const [kind, setKind] = useState<'tudo' | 'treino' | 'consumo'>('tudo');
  const list = PRODUCTS.filter((p) => kind === 'tudo' || p.kind === kind).sort((a, b) => Number(!!b.rec) - Number(!!a.rec));
  return (
    <TabScreen role="membro" eyebrow="MWANGOLÉ FIT · Talatona" title="Loja" topRight={<CartButton />}>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 14 }}>
        <Segmented value={tab} onChange={setTab} options={[{ v: 'prod', l: 'Produtos' }, { v: 'hist', l: 'Histórico' }]} />
      </View>
      {tab === 'prod' ? (
        <>
          <Reveal>
            <Press feedback="select" scaleTo={0.99} onPress={() => router.push('/promocoes')} style={{ marginHorizontal: GUTTER, marginTop: 14, backgroundColor: C.ink, padding: 14, gap: 4 }}>
              <Txt style={[type(9, 600, 0.22, true), { color: C.accent }]}>Só para ti · 14 meses</Txt>
              <Txt style={[type(15, 500), { color: C.paper }]}>−10% em whey e ganho de massa</Txt>
              <Txt style={[type(12, 400), { color: C.sand }]}>Até 30 Nov · aplicado automaticamente</Txt>
            </Press>
          </Reveal>
          <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: GUTTER, paddingTop: 14 }}>
            {(
              [
                ['tudo', 'Tudo'],
                ['treino', 'Para treinar'],
                ['consumo', 'Para consumir'],
              ] as const
            ).map(([v, l]) => (
              <Chip key={v} label={l} size="sm" on={kind === v} onPress={() => setKind(v)} />
            ))}
          </View>
          {kind !== 'consumo' ? (
            <Reveal i={1}>
              <View style={{ marginHorizontal: GUTTER, marginTop: 14, padding: 14, backgroundColor: C.sand, gap: 4 }}>
                <Txt v="label">Indicado para o treino de hoje</Txt>
                <Txt v="small" c={C.grey}>
                  {TODAY_PLAN.plan} no plano do {TODAY_PLAN.pt}: cinto de levantamento e uma isotónica para depois.
                </Txt>
              </View>
            </Reveal>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: GUTTER - 5, paddingTop: 14 }}>
            {list.map((p, i) => {
              const n = stock[p.id]!.talatona;
              const inCart = cart[p.id] ?? 0;
              return (
                <Reveal key={p.id} i={i} style={{ width: '50%', padding: 5 }}>
                  <Press feedback="select" scaleTo={0.98} onPress={() => router.push({ pathname: '/produto', params: { id: p.id } } as any)} accessibilityLabel={`${p.n}, ${kz(priceOf(p))}`} style={{ borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' }}>
                    <Thumb p={p} />
                    <View style={{ padding: 10, gap: 3 }}>
                      <Txt v="small" numberOfLines={1} style={type(13, 500)}>
                        {p.n}
                      </Txt>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                        <Txt style={type(14, 400)}>{kz(priceOf(p))}</Txt>
                        {p.promo && p.id !== 'agua' ? <Txt style={[type(11, 400), { color: C.faint, textDecorationLine: 'line-through' }]}>{kn(p.p)}</Txt> : null}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <Txt v="tiny" c={n ? C.muted : C.bad} numberOfLines={1} style={{ flex: 1 }}>
                          {p.id === 'agua' ? p.promo!.l : stockLine(p, n)}
                        </Txt>
                        <Press
                          feedback={n ? 'success' : 'error'}
                          disabled={!n}
                          onPress={() => (addCart(p.id), toast(`${p.short} no carrinho`))}
                          accessibilityLabel={`Juntar ${p.n} ao carrinho`}
                          hitSlop={6}
                          style={{ minWidth: 26, height: 26, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: inCart ? C.ink : 'transparent', borderWidth: 1, borderColor: n ? C.ink : C.line }}
                        >
                          <Txt style={[type(12, 600), { color: inCart ? C.paper : n ? C.ink : C.faint }]}>{inCart || '+'}</Txt>
                        </Press>
                      </View>
                    </View>
                  </Press>
                </Reveal>
              );
            })}
          </View>
        </>
      ) : (
        <Historico />
      )}
    </TabScreen>
  );
}

function Historico() {
  const toast = useToast();
  const addCart = useLoja((s) => s.addCart);
  return (
    <>
      <View style={{ flexDirection: 'row', backgroundColor: C.sand, marginTop: 14 }}>
        {[
          ['12 500 Kz', 'Gasto em Outubro'],
          ['7', 'Compras · 1 com desconto'],
        ].map(([v, l], i) => (
          <View key={l} style={{ flex: 1, padding: 16, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.paper }}>
            <Txt style={type(22, 300)}>{v}</Txt>
            <Txt v="label" c={C.muted}>
              {l}
            </Txt>
          </View>
        ))}
      </View>
      <Section first>
        {PURCHASES.map((o, i) => (
          <Reveal key={o.h} i={i}>
            <View style={{ borderWidth: 1, borderColor: C.line, padding: 14, gap: 8, marginBottom: 10, backgroundColor: '#fff' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Txt v="label" c={C.muted}>
                  {o.h}
                </Txt>
                <Txt v="tiny" c={C.muted}>
                  {o.m}
                  {o.disc ? ` · ${o.disc}` : ''}
                </Txt>
              </View>
              {o.l.map(([n, v]) => (
                <View key={n} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Txt v="small">{n}</Txt>
                  <Txt v="small">{kz(v)}</Txt>
                </View>
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line }}>
                <Button label="Ver factura" kind="ghost" size="xs" onPress={() => toast('Factura enviada por SMS', 'info')} />
                <Button label="Comprar de novo" kind="outline" size="xs" onPress={() => (addCart(i === 1 ? 'whey' : i === 2 ? 'iso' : 'barra'), toast('Juntámos ao carrinho'))} />
                <Txt v="bodyStrong" style={{ flex: 1, textAlign: 'right' }}>
                  {kz(o.t)}
                </Txt>
              </View>
            </View>
          </Reveal>
        ))}
      </Section>
    </>
  );
}

/** m10 · Produto. */
export function Produto() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const p = product(id && PRODUCTS.some((x) => x.id === id) ? id : 'cinto');
  const router = useRouter();
  const toast = useToast();
  const { addCart, stock } = useLoja();
  const [opt, setOpt] = useState(p.opts ? Math.min(1, p.opts.length - 1) : 0);
  const st = stock[p.id]!;
  return (
    <StackScreen
      back="Loja"
      eyebrow={p.kind === 'treino' ? 'Para treinar' : 'Para consumir'}
      title={p.n}
      size={26}
      footer={<Footer label={`Adicionar · ${kz(priceOf(p))}`} disabled={!st.talatona} onPress={() => (addCart(p.id), haptic('success'), toast(`${p.short} no carrinho`), router.back())} />}
    >
      <Thumb p={p} detail />
      <Section first>
        {p.rec ? (
          <Txt style={[type(9, 600, 0.22, true), { color: C.accentDeep }]}>
            Recomendado por {TODAY_PLAN.pt} · PT
          </Txt>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingTop: 6 }}>
          <Txt style={type(30, 300)}>{kz(priceOf(p))}</Txt>
          {p.promo && p.id !== 'agua' ? <Txt style={[type(14, 400), { color: C.faint, textDecorationLine: 'line-through' }]}>{kz(p.p)}</Txt> : null}
        </View>
        <Txt v="small" c={C.grey} style={{ paddingTop: 8, lineHeight: 19 }}>
          {p.d ?? (p.promo ? p.promo.l : `${p.tag} · disponível nas três filiais.`)}
        </Txt>
      </Section>
      {p.opts ? (
        <Section title="Opção">
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {p.opts.map((o, i) => (
              <Chip key={o} label={o} size="sm" on={opt === i} onPress={() => setOpt(i)} style={{ flex: 1 }} />
            ))}
          </View>
        </Section>
      ) : null}
      {p.rec ? (
        <Section title="Indicado para">
          {TODAY_PLAN.for.map(([n, d], i) => (
            <Row key={n} first={i === 0}>
              <Txt v="body" style={{ flex: 1 }}>
                {n}
              </Txt>
              <Txt v="small" c={C.muted}>
                {d}
              </Txt>
            </Row>
          ))}
        </Section>
      ) : null}
      <Section title="Onde há">
        {(
          [
            ['Talatona', st.talatona],
            ['Kilamba', st.kilamba],
            ['Maianga', st.maianga],
          ] as const
        ).map(([f, n], i) => (
          <Row key={f} first={i === 0}>
            <Txt v="body" style={{ flex: 1 }}>
              {f}
            </Txt>
            <Txt v="small" c={n ? C.ink : C.bad}>
              {n ? (i === 0 ? `${n} · levanta hoje` : String(n)) : 'Esgotado'}
            </Txt>
          </Row>
        ))}
      </Section>
    </StackScreen>
  );
}

/** m11 / ml2 · Carrinho e encomenda. */
export function Carrinho() {
  const router = useRouter();
  const toast = useToast();
  const { cart, addCart, placeOrder } = useLoja();
  const { ids, total, saved } = cartTotals(cart);
  const [pay, setPay] = useState<'express' | 'levantar'>('express');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const go = () => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      const id = placeOrder(pay === 'express');
      haptic('success');
      setDone(id);
    }, pay === 'express' ? 900 : 300);
  };
  if (done)
    return (
      <StackScreen back="Loja" eyebrow={`Encomenda ${done}`} title="Pronta em 10 min" footer={<Footer label="Voltar à loja" onPress={() => router.back()} />}>
        <Section first>
          <Note tone="ok" text={pay === 'express' ? 'Pagamento confirmado no Multicaixa Express. Levanta na recepção da Talatona.' : 'Encomenda reservada. Pagas na recepção ao levantar.'} />
          <Txt v="small" c={C.muted} style={{ paddingTop: 12 }}>
            Guardamos até 3 dias. Recebes uma SMS quando estiver pronta.
          </Txt>
        </Section>
      </StackScreen>
    );
  return (
    <StackScreen back="Loja" title="Carrinho" footer={<Footer label={ids.length ? `Pagar ${kz(total)}` : 'Carrinho vazio'} disabled={!ids.length} loading={busy} onPress={go} />}>
      <Section first>
        {ids.length ? (
          ids.map((id, i) => {
            const p = product(id);
            const q = cart[id]!;
            const disc = lineFull(id, q) - lineTotal(id, q);
            return (
              <Animated.View key={id} layout={M.layout()} exiting={M.fadeOut()}>
                <Row first={i === 0} style={{ alignItems: 'flex-start' }}>
                  <ProductPicture id={p.id} size={48} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="bodyStrong">{p.n}</Txt>
                    {disc ? (
                      <Txt v="small" c={C.ok}>
                        {p.promo?.l ?? 'Promoção'} · −{kn(disc)} Kz
                      </Txt>
                    ) : null}
                    <View style={{ paddingTop: 6 }}>
                      <Stepper value={q} min={0} max={9} onChange={(v) => addCart(id, v - q)} width={110} />
                    </View>
                  </View>
                  <Txt v="bodyStrong">{kz(lineTotal(id, q))}</Txt>
                </Row>
              </Animated.View>
            );
          })
        ) : (
          <Note text="Ainda não juntaste nada. Os produtos indicados pelo teu PT aparecem primeiro na loja." />
        )}
      </Section>
      <Section title="Levantar">
        <View style={{ padding: 14, backgroundColor: C.sand, gap: 2 }}>
          <Txt v="bodyStrong">Na recepção da Talatona</Txt>
          <Txt v="small" c={C.muted}>
            Pronto em 10 minutos · guardamos até 3 dias
          </Txt>
        </View>
      </Section>
      <Section title="Pagar com">
        {(
          [
            ['express', 'Multicaixa Express', 'Confirma no telemóvel'],
            ['levantar', 'Pagar ao levantar', 'TPA ou dinheiro na recepção'],
          ] as const
        ).map(([v, l, d]) => (
          <Press key={v} feedback="select" scaleTo={0.99} onPress={() => setPay(v)} accessibilityRole="radio" accessibilityState={{ selected: pay === v }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 8, borderWidth: pay === v ? 2 : 1, borderColor: pay === v ? C.ink : C.line }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>{pay === v ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink }} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Txt v="bodyStrong">{l}</Txt>
              <Txt v="small" c={C.muted}>
                {d}
              </Txt>
            </View>
          </Press>
        ))}
        {saved ? (
          <Txt v="small" c={C.ok} style={{ paddingTop: 4 }}>
            Poupaste {kz(saved)}
          </Txt>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 }}>
          <Txt v="label">Total</Txt>
          <Txt style={type(20, 400)}>{kz(total)}</Txt>
        </View>
        <Button label="Continuar a comprar" kind="ghost" size="sm" style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={() => (toast('O carrinho fica guardado', 'info'), router.back())} />
      </Section>
    </StackScreen>
  );
}

/** ml3 · Promoções para o membro. */
export function Promocoes() {
  const router = useRouter();
  return (
    <StackScreen back="Conta" eyebrow="Conta · 3 para ti" title="Promoções">
      <Section first>
        {MY_PROMOS.map((p, i) => (
          <Reveal key={p.id} i={i}>
            <View style={{ borderWidth: 1, borderColor: i === 0 ? C.ink : C.line, backgroundColor: i === 0 ? '#fff' : 'transparent', padding: 16, gap: 8, marginBottom: 10 }}>
              <Txt v="label" c={i === 0 ? C.accentDeep : C.muted}>
                {p.k}
              </Txt>
              <Txt style={type(16, 500)}>{p.t}</Txt>
              <Txt v="small" c={C.grey}>
                {p.d}
              </Txt>
              <Button label={p.a} size="sm" kind={i === 0 ? 'solid' : 'outline'} style={{ alignSelf: 'flex-start', marginTop: 4 }} onPress={() => router.push(p.to as any)} />
            </View>
          </Reveal>
        ))}
      </Section>
    </StackScreen>
  );
}

/** ml11 · Desafio pago com prémios. */
export function DesafioPago() {
  const toast = useToast();
  const { paidChallenge, joinPaid } = useLoja();
  const c = PAID_CHALLENGE;
  const taken = c.taken + (paidChallenge ? 1 : 0);
  return (
    <StackScreen
      back="Actividades"
      eyebrow="Pago"
      title={c.t}
      footer={
        <Footer
          label={paidChallenge ? 'Inscrito ✓' : `Inscrever · ${kz(c.fee)}`}
          disabled={paidChallenge}
          onPress={() => (joinPaid(), haptic('success'), toast('Inscrição paga. Boa sorte no desafio!'))}
        >
          <Txt v="tiny" c={C.muted} align="center">
            Paga na app ou na recepção · reembolso até {c.closes}
          </Txt>
        </Footer>
      }
    >
      <Section first>
        <Txt v="small" c={C.grey} style={{ lineHeight: 19 }}>
          {c.d}
        </Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 14, paddingBottom: 6 }}>
          <Txt v="bodyStrong">
            {taken} de {c.cap} vagas
          </Txt>
          <Txt v="small" c={C.muted}>
            Fecha a {c.closes}
          </Txt>
        </View>
        <Progress value={taken / c.cap} color={C.accent} height={4} />
      </Section>
      <Section title="Prémios">
        {c.prizes.map(([pos, t, d], i) => (
          <Reveal key={pos} i={i}>
            <Row first={i === 0}>
              <View style={{ width: 52, paddingVertical: 8, alignItems: 'center', backgroundColor: i === 0 ? C.accent : C.sand }}>
                <Txt style={type(12, 600, 0.06)}>{pos}</Txt>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{t}</Txt>
                <Txt v="small" c={C.muted}>
                  {d}
                </Txt>
              </View>
            </Row>
          </Reveal>
        ))}
      </Section>
      <Section title="Como se ganha">
        <Txt v="small" c={C.grey} style={{ lineHeight: 19 }}>
          {c.how}
        </Txt>
      </Section>
    </StackScreen>
  );
}

/** ml4 · Recepção · venda no balcão. */
export function VendaBalcao() {
  const toast = useToast();
  const { counter, addCounter, clearCounter, sell, saleSeq, stock } = useLoja();
  const { ids, total, saved } = cartTotals(counter);
  const [meio, setMeio] = useState<'tpa' | 'din' | 'exp'>('tpa');
  const [member, setMember] = useState(true);
  const [q, setQ] = useState('');
  const quick = ['agua', 'iso', 'barra', 'whey', 'toalha', 'luvas'].map(product).filter((p) => !q || p.n.toLowerCase().includes(q.toLowerCase()));
  const charge = () => {
    sell(counter);
    clearCounter();
    haptic('success');
    toast(`Venda #${saleSeq} cobrada · ${kz(total)}`);
  };
  return (
    <TabScreen role="rececao" eyebrow="Recepção · Talatona" title="Venda" footer={<Footer label={ids.length ? `Cobrar ${kz(total)}` : 'Junta um produto'} disabled={!ids.length} onPress={charge} />}>
      <Section first>
        <Field placeholder="Procurar ou ler código de barras" value={q} onChangeText={setQ} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 12 }}>
          {quick.map((p) => {
            const n = stock[p.id]!.talatona;
            return (
              <Press key={p.id} feedback={n ? 'select' : 'error'} disabled={!n} onPress={() => addCounter(p.id)} style={({ hovered }) => ({ width: '31.8%', padding: 10, gap: 2, backgroundColor: counter[p.id] ? C.sand : hovered ? C.canvas : '#fff', borderWidth: 1, borderColor: counter[p.id] ? C.ink : C.line, opacity: n ? 1 : 0.5 })}>
                <ProductPicture id={p.id} size={62} />
                <Txt v="small" numberOfLines={1} style={type(12, 500)}>
                  {p.short}
                </Txt>
                <Txt v="tiny" c={C.muted}>
                  {kz(p.p)}
                </Txt>
              </Press>
            );
          })}
        </View>
      </Section>
      <Section title="Talão" right={ids.length ? <Button label="Limpar" kind="ghost" size="xs" onPress={clearCounter} /> : undefined}>
        {ids.map((id, i) => {
          const p = product(id);
          const n = counter[id]!;
          const disc = lineFull(id, n) - lineTotal(id, n);
          return (
            <Animated.View key={id} layout={M.layout()} entering={M.enter()} exiting={M.fadeOut()}>
              <Row first={i === 0}>
                <Txt style={[type(13, 600), { width: 28 }]}>{n}×</Txt>
                <View style={{ flex: 1 }}>
                  <Txt v="bodyStrong">{p.n}</Txt>
                  <Txt v="tiny" c={disc ? C.ok : C.muted}>
                    {disc ? `${p.promo?.l ?? 'Promoção'} · −${kn(disc)}` : `${stock[id]!.talatona} em stock`}
                  </Txt>
                </View>
                <Stepper value={n} min={0} max={stock[id]!.talatona} onChange={(v) => addCounter(id, v - n)} width={96} />
                <Txt v="small" style={{ width: 70, textAlign: 'right' }}>
                  {kz(lineTotal(id, n))}
                </Txt>
              </Row>
            </Animated.View>
          );
        })}
        {!ids.length ? <Txt v="small" c={C.muted}>Toca nos produtos para juntar.</Txt> : null}
        {saved ? (
          <Txt v="small" c={C.ok} style={{ paddingTop: 6 }}>
            Descontos aplicados · −{kz(saved)}
          </Txt>
        ) : null}
      </Section>
      <Section>
        <Press feedback="select" onPress={() => setMember((m) => !m)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
          <Txt v="body" style={{ flex: 1 }}>
            Associar a membro
          </Txt>
          <Txt v="body" c={member ? C.ink : C.muted}>
            {member ? 'Kátia Muondo ›' : 'Balcão ›'}
          </Txt>
        </Press>
        <View style={{ flexDirection: 'row', gap: 6, paddingTop: 12 }}>
          {(
            [
              ['tpa', 'TPA'],
              ['din', 'Dinheiro'],
              ['exp', 'Express'],
            ] as const
          ).map(([v, l]) => (
            <Chip key={v} label={l} on={meio === v} onPress={() => setMeio(v)} style={{ flex: 1 }} />
          ))}
        </View>
      </Section>
    </TabScreen>
  );
}

/** ml5 · Recepção · receber encomenda do fornecedor. */
export function ReceberEncomenda() {
  const router = useRouter();
  const toast = useToast();
  const receive = useLoja((s) => s.receive);
  const [lines, setLines] = useState(DELIVERY.lines.map((l) => ({ ...l, ok: l.got === l.ordered })));
  const [photo, setPhoto] = useState(false);
  const total = lines.reduce((a, l) => a + l.got, 0);
  const short = lines.filter((l) => l.got < l.ordered);
  return (
    <StackScreen
      back="Venda"
      eyebrow={`Encomenda · ${DELIVERY.ref}`}
      title="Receber"
      footer={<Footer label={`Confirmar entrada · ${total} unidades`} onPress={() => (receive(lines.map((l) => ({ id: l.id, q: l.got }))), haptic('success'), toast('Stock actualizado na Talatona'), router.back())} />}
    >
      <Section first>
        <Txt v="small" c={C.grey}>
          Confere cada produto antes de assinar. O stock só entra depois de confirmares.
        </Txt>
      </Section>
      <Section>
        {lines.map((l, i) => (
          <Row key={l.id} first={i === 0}>
            <Checkbox on={l.ok} onChange={(v) => setLines((x) => x.map((y) => (y.id === l.id ? { ...y, ok: v } : y)))} />
            <View style={{ flex: 1, gap: 2 }}>
              <ProductPicture id={l.id} size={40} />
              <Txt v="bodyStrong">{l.n}</Txt>
              <Txt v="small" c={l.got < l.ordered ? C.bad : C.muted}>
                Pedido {l.ordered} · {l.got < l.ordered ? `chegaram ${l.got}` : `validade ${l.val}`}
              </Txt>
            </View>
            <Stepper value={l.got} min={0} max={l.ordered} onChange={(v) => setLines((x) => x.map((y) => (y.id === l.id ? { ...y, got: v } : y)))} width={100} />
          </Row>
        ))}
        {short.length ? <Note tone="warn" style={{ marginTop: 12 }} text={`Faltam ${short.map((l) => `${l.ordered - l.got} ${l.n.split(' ')[0]!.toLowerCase()}`).join(', ')}. Fica registado e o fornecedor é avisado.`} /> : null}
      </Section>
      <Section>
        <Press feedback="select" onPress={() => setPhoto(true)} style={({ hovered }) => ({ height: 72, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: photo ? C.ok : hovered ? C.ink : C.faint, backgroundColor: photo ? C.okBg : '#fff' })}>
          <Txt style={type(13, 500)} c={photo ? C.ok : C.ink}>
            {photo ? 'Guia de remessa anexada ✓' : 'Foto da guia de remessa'}
          </Txt>
        </Press>
      </Section>
    </StackScreen>
  );
}

/** ml6 · PT · recomendar produtos a um cliente. */
export function Recomendar() {
  const toast = useToast();
  const { sentRecs, sendRec } = useLoja();
  const [client, setClient] = useState(0);
  const [picked, setPicked] = useState<Record<string, boolean>>({ massa: true, barra: true });
  const [note, setNote] = useState('Toma depois do treino, 2 vezes por dia.');
  const c = REC_CLIENTS[client]!;
  const items = ['massa', 'barra', 'creatina', 'iso'].map(product);
  const n = Object.values(picked).filter(Boolean).length;
  return (
    <TabScreen
      role="pt"
      eyebrow="Comissão · 16 450 Kz em Out"
      title="Recomendar"
      footer={<Footer label={sentRecs.includes(c.n) ? 'Enviado ✓' : `Enviar na app${n ? ` · ${n}` : ''}`} disabled={!n || sentRecs.includes(c.n)} onPress={() => (sendRec(c.n), haptic('success'), toast(`Recomendação enviada a ${c.n.split(' ')[0]}`))} />}
    >
      <Section first title="Para">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, borderColor: C.ink }}>
          <Avatar initials={c.i} />
          <View style={{ flex: 1 }}>
            <Txt v="bodyStrong">{c.n}</Txt>
            <Txt v="small" c={C.muted}>
              {c.s}
            </Txt>
          </View>
          <Button label="Trocar" kind="ghost" size="xs" onPress={() => setClient((x) => (x + 1) % REC_CLIENTS.length)} />
        </View>
      </Section>
      <Section title="Produtos">
        {items.map((p, i) => {
          const out = !p.stock.talatona;
          return (
            <Row key={p.id} first={i === 0} style={{ opacity: out ? 0.55 : 1 }}>
              <ProductPicture id={p.id} size={44} />
              <Checkbox on={!!picked[p.id]} onChange={(v) => !out && setPicked((x) => ({ ...x, [p.id]: v }))} />
              <View style={{ flex: 1 }}>
                <Txt v="bodyStrong">{p.n}</Txt>
                <Txt v="small" c={out ? C.bad : C.muted}>
                  {out ? 'Esgotado · chega a 2 Nov' : p.promo ? `${kz(priceOf(p))} com promoção` : kz(p.p)}
                </Txt>
              </View>
            </Row>
          );
        })}
      </Section>
      <Section title="Nota">
        <TextArea value={note} onChangeText={setNote} />
      </Section>
    </TabScreen>
  );
}

/** ml7 · Dono · stock da rede. */
export function Stock() {
  const router = useRouter();
  const toast = useToast();
  const { stock, transfer, promos, decidePromo } = useLoja();
  const pending = promos.find((p) => p.st === 'aprovar');
  const whey = stock.whey!;
  const issues = [
    { id: 'creatina', t: 'Creatina 300 g', s: stock.creatina!.talatona ? `${stock.creatina!.talatona} na Talatona` : 'Esgotado na Talatona', tag: stock.creatina!.talatona ? '' : 'Esgotado', tone: 'bad' as const, a: null },
    { id: 'whey', t: 'Whey protein 2 kg', s: `${whey.talatona} de 5 · Kilamba tem ${whey.kilamba}`, tag: whey.talatona >= 5 ? '' : 'Transferir', tone: 'warn' as const, a: whey.talatona < 5 ? () => (transfer('whey', 'kilamba', 'talatona', 4), haptic('success'), toast('4 transferidos do Kilamba para a Talatona')) : null },
    { id: 'barra', t: 'Barra proteica', s: '14 perdidas por validade · Maianga', tag: 'Perda', tone: 'neutral' as const, a: null },
  ];
  return (
    <TabScreen role="dono" eyebrow="Rede · 3 filiais" title="Stock" right={<Button label="Vendas ao vivo →" kind="ghost" size="xs" style={{ alignSelf: 'flex-start', marginLeft: -10 }} onPress={() => router.push('/vendas-ao-vivo')} />}>
      <View style={{ flexDirection: 'row', backgroundColor: C.sand }}>
        {[
          ['612 400', 'Kz vendidos · Out'],
          ['39%', 'Margem bruta'],
        ].map(([v, l], i) => (
          <View key={l} style={{ flex: 1, padding: 16, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.paper }}>
            <Txt style={type(28, 300)}>{v}</Txt>
            <Txt v="label" c={C.muted}>
              {l}
            </Txt>
          </View>
        ))}
      </View>
      <Section title="Precisam de ti">
        {issues.map((x, i) => (
          <Reveal key={x.id} i={i}>
            <Row first={i === 0}>
              <ProductPicture id={x.id} size={42} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{x.t}</Txt>
                <Txt v="small" c={C.muted}>
                  {x.s}
                </Txt>
              </View>
              {x.a ? <Button label={x.tag} size="xs" kind="outline" onPress={x.a} /> : x.tag ? <Badge label={x.tag} tone={x.tone} /> : <Badge label="OK" tone="ok" />}
            </Row>
          </Reveal>
        ))}
      </Section>
      {pending ? (
        <Section>
          <Animated.View exiting={M.fadeOut()} style={{ backgroundColor: C.accent, padding: 14, gap: 10 }}>
            <Txt v="label">{pending.n} · por aprovar</Txt>
            <Txt v="small">{pending.who}</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Recusar" kind="outline" size="sm" style={{ flex: 1 }} onPress={() => (decidePromo(pending.id, false), toast('Promoção recusada', 'info'))} />
              <Button label="Aprovar" size="sm" style={{ flex: 1 }} feedback="success" onPress={() => (decidePromo(pending.id, true), toast('Promoção aprovada. Começa a 27 Nov.'))} />
            </View>
          </Animated.View>
        </Section>
      ) : null}
      <Section title="Todos os produtos · Talatona">
        {PRODUCTS.map((p, i) => {
          const n = stock[p.id]!.talatona;
          return (
            <Row key={p.id} first={i === 0} pad={10}>
              <ProductPicture id={p.id} size={48} />
              <Txt v="small" style={{ flex: 1 }}>
                {p.n}
              </Txt>
              <Txt v="small" c={n === 0 ? C.bad : n < p.min ? C.warn : C.muted}>
                {n} / mín. {p.min}
              </Txt>
            </Row>
          );
        })}
      </Section>
    </TabScreen>
  );
}

/** Dono · promoções (lista, aprovar e criar). */
export function PromocoesDono() {
  const router = useRouter();
  const promos = useLoja((s) => s.promos);
  const [f, setF] = useState<'todas' | 'activa' | 'agendada' | 'terminada'>('todas');
  const list = promos.filter((p) => f === 'todas' || p.st === f || (f === 'agendada' && p.st === 'aprovar'));
  return (
    <TabScreen
      role="dono"
      eyebrow="Planos, serviços e produtos"
      title="Promoções"
      footer={
        <Footer label="Nova promoção" onPress={() => router.push('/nova-promocao')}>
          <Button label="Actividade paga com prémios" kind="outline" size="md" full onPress={() => router.push('/actividade-paga')} />
        </Footer>
      }
    >
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: GUTTER, paddingTop: 14 }}>
        {(
          [
            ['todas', 'Todas'],
            ['activa', 'Activas'],
            ['agendada', 'Agendadas'],
            ['terminada', 'Terminadas'],
          ] as const
        ).map(([v, l]) => (
          <Chip key={v} label={l} size="sm" on={f === v} onPress={() => setF(v)} />
        ))}
      </View>
      <Section first>
        {list.map((p, i) => (
          <Reveal key={p.id} i={i}>
            <Row first={i === 0} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Txt v="bodyStrong">{p.n}</Txt>
                <Txt v="small" c={C.muted}>
                  {p.d} · {p.pub}
                </Txt>
                <Txt v="tiny" c={C.muted}>
                  {p.uses}
                  {p.rev !== '—' ? ` · ${p.rev}` : ''}
                </Txt>
              </View>
              <Badge label={PROMO_ST[p.st].l} tone={PROMO_ST[p.st].tone} />
            </Row>
          </Reveal>
        ))}
      </Section>
    </TabScreen>
  );
}

/** ml8 · Dono · nova promoção. */
export function NovaPromocao() {
  const router = useRouter();
  const toast = useToast();
  const addPromo = useLoja((s) => s.addPromo);
  const [kind, setKind] = useState<(typeof PROMO_TYPES)[number]['v']>('pct');
  const [nome, setNome] = useState('Natal em forma');
  const [aplica, setAplica] = useState('Whey e ganho de massa');
  const [pct, setPct] = useState(12);
  const [pub, setPub] = useState<'todos' | 'veteranos' | 'risco'>('todos');
  const margin = Math.round(34 - pct);
  const low = margin < 15;
  const publish = () => {
    if (nome.trim().length < 3) return toast('Dá um nome à promoção.', 'bad');
    addPromo({ id: `p${Date.now()}`, n: nome.trim(), d: kind === 'pct' ? `−${pct}% · ${aplica}` : aplica, to: 'Produtos', pub: pub === 'todos' ? 'Todos' : pub === 'veteranos' ? 'Membros com 6+ meses' : 'Membros em risco', st: 'agendada', uses: 'Começa 1 Dez', rev: '—' });
    haptic('success');
    toast('Promoção publicada. Os membros recebem aviso a 1 Dez.');
    router.back();
  };
  return (
    <StackScreen back="Promoções" title="Nova promoção" footer={<Footer label="Publicar e avisar membros" disabled={low} onPress={publish} />}>
      <Section first>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PROMO_TYPES.map((t) => (
            <Chip key={t.v} label={t.l} size="sm" on={kind === t.v} onPress={() => setKind(t.v)} />
          ))}
        </View>
      </Section>
      <Section>
        <View style={{ gap: 18 }}>
          <Field label="Nome" value={nome} onChangeText={setNome} />
          <Field label="Aplica a" value={aplica} onChangeText={setAplica} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt v="eyebrow" c={C.muted}>
              {kind === 'pct' ? 'Desconto' : 'Valor'}
            </Txt>
            <Stepper value={pct} min={1} max={50} onChange={setPct} format={(v) => (kind === 'pct' ? `${v}%` : `${kn(v * 100)} Kz`)} />
          </View>
          <View style={{ gap: 8 }}>
            <Txt v="eyebrow" c={C.muted}>
              Público
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(
                [
                  ['todos', 'Todos'],
                  ['veteranos', '6+ meses'],
                  ['risco', 'Em risco'],
                ] as const
              ).map(([v, l]) => (
                <Chip key={v} label={l} size="sm" on={pub === v} onPress={() => setPub(v)} />
              ))}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Field style={{ flex: 1 }} label="Início" value="1 Dez" editable={false} />
            <Field style={{ flex: 1 }} label="Fim" value="31 Dez" editable={false} />
          </View>
          <Note tone={low ? 'bad' : 'ok'} text={`Margem com desconto: ${margin}%. ${low ? 'Abaixo' : 'Acima'} do mínimo de 15%.`} />
        </View>
      </Section>
    </StackScreen>
  );
}

/** ml9 · Finanças · vendas de hoje. */
export function Vendas() {
  const max = Math.max(...SALES_BY_FIL.map(([, v]) => v));
  const total = SALES_BY_FIL.reduce((a, [, v]) => a + v, 0);
  return (
    <TabScreen role="financas" eyebrow="Rede · hoje" title="Vendas">
      <Section first>
        <Txt style={type(34, 300)}>{kz(total)}</Txt>
        <Txt v="small" c={C.muted}>
          62 vendas · margem 41%
        </Txt>
        <Bars data={SALES_HOURS} height={90} colors={(i) => (i === 2 ? C.accent : C.ink)} labels={['07', '', '09', '', '11', '', '13', '', '15', '', '17', '', '19', '', '21', '', '23']} style={{ marginTop: 16 }} />
      </Section>
      <Section title="Por filial">
        {SALES_BY_FIL.map(([f, v], i) => (
          <View key={f} style={{ paddingVertical: 10, gap: 6, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt v="body">{f}</Txt>
              <Txt v="bodyStrong">{kz(v)}</Txt>
            </View>
            <Progress value={v / max} color={i === 0 ? C.accent : C.ink} height={4} />
          </View>
        ))}
        <Note tone="warn" style={{ marginTop: 12 }} text="Kilamba: contagem de bebidas com diferença de 3 unidades. Por justificar." />
      </Section>
    </TabScreen>
  );
}

/** ml12 · Dono · vendas ao vivo. */
export function VendasAoVivo() {
  const [per, setPer] = useState<'hoje' | 'semana' | 'mes'>('hoje');
  const mult = per === 'hoje' ? 1 : per === 'semana' ? 6.4 : 27.1;
  return (
    <StackScreen back="Stock" eyebrow="Hoje · todas as filiais" title="Vendas" right={<Badge label="Ao vivo" tone="ok" dot />}>
      <Section first>
        <Segmented
          value={per}
          onChange={setPer}
          options={[
            { v: 'hoje', l: 'Hoje' },
            { v: 'semana', l: 'Semana' },
            { v: 'mes', l: 'Mês' },
          ]}
        />
        <View style={{ flexDirection: 'row', gap: 10, paddingTop: 14 }}>
          <View style={{ flex: 1.4, backgroundColor: C.accent, padding: 14, gap: 4 }}>
            <Txt style={type(24, 300)}>{kz(Math.round(86400 * mult))}</Txt>
            <Txt v="small">{Math.round(43 * mult)} vendas · +18% vs ontem</Txt>
          </View>
          <View style={{ flex: 1, backgroundColor: C.sand, padding: 14, gap: 4 }}>
            <Txt style={type(24, 300)}>2 010</Txt>
            <Txt v="small" c={C.muted}>
              Ticket médio
            </Txt>
          </View>
        </View>
      </Section>
      <Section title="Últimas compras">
        {SALES_TODAY.slice(0, 4).map((s, i) => (
          <Reveal key={s.h} i={i}>
            <Row first={i === 0}>
              <Txt tabular style={[type(13, 400), { width: 44, color: C.muted }]}>
                {s.h}
              </Txt>
              <View style={{ flex: 1 }}>
                <Txt v="small" numberOfLines={1} style={type(13, 500)}>
                  {s.items}
                </Txt>
                <Txt v="tiny" c={C.muted}>
                  {s.who} · {s.fil}
                </Txt>
              </View>
              <Txt v="small">{kz(s.v)}</Txt>
            </Row>
          </Reveal>
        ))}
      </Section>
      <Section title="Mais vendidos">
        {TOP_SOLD.slice(0, 4).map((t, i) => (
          <Row key={t.n} first={i === 0}>
            <Txt style={[type(18, 300), { width: 22 }]}>{i + 1}</Txt>
            <View style={{ flex: 1 }}>
              <Txt v="bodyStrong">{t.n}</Txt>
              <Txt v="tiny" c={C.muted}>
                {t.s}
              </Txt>
            </View>
            {t.tag ? <Badge label={t.tag} tone={t.tag === 'Stock baixo' ? 'warn' : 'ink'} /> : null}
          </Row>
        ))}
      </Section>
      <Section title="Por categoria">
        {BY_CAT.map(([c, v]) => (
          <View key={c} style={{ paddingVertical: 6, gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt v="small">{c}</Txt>
              <Txt v="small" c={C.muted}>
                {v}%
              </Txt>
            </View>
            <Progress value={v / 100} color={C.ink} height={3} />
          </View>
        ))}
      </Section>
      <Section title="Reposição sugerida">
        {RESTOCK.map((r, i) => (
          <Row key={r.id} first={i === 0}>
            <ProductPicture id={r.id} size={44} />
            <View style={{ flex: 1 }}>
              <Txt v="bodyStrong">{r.n}</Txt>
              <Txt v="tiny" c={C.muted}>
                {r.s}
              </Txt>
            </View>
          </Row>
        ))}
      </Section>
    </StackScreen>
  );
}

/** ml13 · Dono · actividade paga com prémios. */
export function ActividadePaga() {
  const router = useRouter();
  const toast = useToast();
  const stock = useLoja((s) => s.stock);
  const [kind, setKind] = useState<'aula' | 'desafio' | 'act'>('act');
  const [nome, setNome] = useState(PAID_CHALLENGE.t);
  const [fee, setFee] = useState(5000);
  const [cap, setCap] = useState(50);
  const [prizes, setPrizes] = useState(PAID_CHALLENGE.prizes.map(([p, t], i) => ({ p, t, s: i === 0 ? `Do stock · 3 reservados` : i === 1 ? 'Desconto no plano' : 'Ao cumprir 16 treinos', r: i === 0 ? `${stock.whey!.kilamba + stock.whey!.talatona} em stock` : i === 1 ? 'Até 22 500 Kz' : 'Automático' })));
  const pub = (draft: boolean) => {
    haptic('success');
    toast(draft ? 'Rascunho guardado' : 'Publicado. Os membros já vêem na app.');
    router.back();
  };
  return (
    <StackScreen
      back="Promoções"
      eyebrow="Nova actividade"
      title="Criar"
      footer={
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: C.line }}>
          <Button label="Rascunho" kind="outline" size="lg" onPress={() => pub(true)} />
          <Button label="Publicar" size="lg" style={{ flex: 1 }} onPress={() => pub(false)} />
        </View>
      }
    >
      <Section first>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { v: 'aula', l: 'Aula' },
            { v: 'desafio', l: 'Desafio' },
            { v: 'act', l: 'Actividade' },
          ]}
        />
      </Section>
      <Section>
        <View style={{ gap: 18 }}>
          <Field label="Nome" value={nome} onChangeText={setNome} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt v="eyebrow" c={C.muted}>
              Inscrição
            </Txt>
            <Stepper value={fee} step={500} min={0} max={50000} onChange={setFee} format={(v) => `${kn(v)} Kz`} width={150} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt v="eyebrow" c={C.muted}>
              Vagas
            </Txt>
            <Stepper value={cap} step={5} min={5} max={200} onChange={setCap} />
          </View>
        </View>
      </Section>
      <Section title="Prémios" right={<Button label="+ Adicionar" kind="ghost" size="xs" onPress={() => setPrizes((p) => [...p, { p: `${p.length + 1}º`, t: 'Toalha Mwangolé', s: 'Do stock', r: `${stock.toalha!.talatona} em stock` }])} />}>
        {prizes.map((x, i) => (
          <Animated.View key={`${x.p}${i}`} entering={M.enter()} layout={M.layout()}>
            <Row first={i === 0}>
              <View style={{ width: 52, paddingVertical: 8, alignItems: 'center', backgroundColor: i === 0 ? C.accent : C.sand }}>
                <Txt style={type(12, 600)}>{x.p}</Txt>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt v="bodyStrong">{x.t}</Txt>
                <Txt v="tiny" c={C.muted}>
                  {x.s}
                </Txt>
              </View>
              <Txt v="tiny" c={C.muted}>
                {x.r}
              </Txt>
            </Row>
          </Animated.View>
        ))}
        <Note style={{ marginTop: 12 }} text="Os produtos do prémio ficam reservados e saem do stock só na entrega." />
      </Section>
    </StackScreen>
  );
}

