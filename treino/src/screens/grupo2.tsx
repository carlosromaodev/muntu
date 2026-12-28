import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Bar, Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up } from '../ui';
import { ActionTiles, Check, Choice, InkHero, kz, Person, Progress, shareText, StepsBar, Summary } from '../kit';
import { methodLabel, PayFlow, PayMethods, useQuote, type PayMethod } from '../pay';
import { useHere } from './tabs';
import { api } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { downloadFile } from '../lib/files';
import { dayMonth, first, hhmm, initials } from '../lib/fmt';

/* ═════════════ Grupo de corrida: página, dinheiro, membros, funções, módulos e regulamento ═════════════ */

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const dm = (s?: string | null) => (s ? `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1]}` : '—');
const SPORT: Record<string, string> = { corrida: 'Corrida', trail: 'Trail' };
const runningGroup = (mode: unknown) => mode === 'corrida' || mode === 'trail';

function GroupUnavailable() {
  return (
    <Screen back eyebrow="Comunidade" title="Grupo indisponível">
      <Empty title="Não encontrámos este grupo de corrida" action={<Mini label="Explorar grupos" href="/grupos-explorar" />} />
    </Screen>
  );
}

function Faces({ list, n }: { list: { nome: string; cor?: string }[]; n?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {list.slice(0, 5).map((m, i) => (
        <View key={i} style={{ width: 26, height: 26, borderRadius: 13, marginLeft: i ? -7 : 0, backgroundColor: m.cor ?? C.dk3, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[T.tab, { color: C.paper, fontSize: 8 }]}>{initials(m.nome)}</Text>
        </View>
      ))}
      {n ? <Text style={[T.small, { color: C.dkMuted, marginLeft: 8 }]}>{`${n} membros`}</Text> : null}
    </View>
  );
}

/* ═════════════ GR1 · Grupo (membro) ═════════════ */
export function GrupoMembro({ id }: { id: string }) {
  const q = useApi<any>(`/grupos/${id}/pagina`);
  const g = q.data;
  if (!g) return <Screen back eyebrow="Grupo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (!runningGroup(g.modalidade)) return <GroupUnavailable />;
  const perms: string[] = g.eu?.permissoes ?? [];
  const quota = g.quota;
  return (
    <Screen flush>
      <InkHero back eyebrow={`${SPORT[g.modalidade]}${g.cidade ? ` · ${g.cidade}` : ''} · desde ${g.desde}`} title={g.nome}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Faces list={g.rostos} />
          <Text style={[T.small, { color: C.dkMuted }]}>{`${g.membros} membros · ${g.online} activos hoje`}</Text>
        </View>
        {perms.includes('gerir') ? <Mini label="Módulos" href={`/grupo-modulos?id=${id}`} /> : null}
      </InkHero>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <ActionTiles
          items={[
            { icon: 'message', t: 'Chat', href: `/grupo-chat?id=${id}`, badge: g.chatPorLer ? String(g.chatPorLer) : undefined },
            { icon: 'warn', t: 'Alerta', href: `/grupo-alerta?id=${id}`, tone: 'red' },
            { icon: 'wallet', t: 'Caixa', href: `/grupo-caixa?id=${id}`, tone: 'orange' },
            { icon: 'community', t: 'Membros', href: `/grupo-membros?id=${id}`, badge: g.pedidosPendentes ? String(g.pedidosPendentes) : undefined },
          ]}
        />
        {quota ? (
          <Card href={`/grupo-quota?id=${id}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab>Quota mensal</Lab>
              <Txt style={T.value}>{kz(quota.valorKz)}</Txt>
            </View>
            <P>{quota.isento ? `Isento · ${quota.isento}` : quota.emDia ? `A tua está paga até ${dm(quota.pagaAte)}` : 'A tua quota está em atraso'}</P>
            <Mini label={quota.emDia ? 'Adiantar' : 'Pagar'} filled={!quota.emDia} href={`/grupo-quota?id=${id}`} />
          </Card>
        ) : null}
        {g.horarios.length ? (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab>Horários</Lab>
              <Mini label="Calendário ›" href="/calendario" />
            </View>
            {g.horarios.map((h: any, i: number) => (
              <Row key={i} first={i === 0} left={<View style={{ width: 44 }}><Lab>{h.dia}</Lab><Txt style={T.bodyStrong}>{h.hora}</Txt></View>} title={h.local} sub={h.treino} right={i === 0 ? <St t="Próximo" tone="o" /> : undefined} href={`/corrida-grupo?criar=1&grupo=${id}`} />
            ))}
          </>
        ) : null}
        {g.gruposRitmo.length ? (
          <>
            <Lab>Grupos de ritmo</Lab>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {g.gruposRitmo.map((p: any) => (
                <View key={p.nome} style={{ flex: 1, backgroundColor: g.eu?.grupoRitmo === p.nome ? C.ink : C.sand, padding: 10 }}>
                  <Txt style={[T.bodyStrong, { color: g.eu?.grupoRitmo === p.nome ? C.accent : C.ink }]}>{p.nome}</Txt>
                  <Text style={[T.small, { color: g.eu?.grupoRitmo === p.nome ? C.paper : C.muted }]}>{`${p.de}–${p.ate}`}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
        {g.regulamento ? (
          <Row title="Regulamento" sub={`${g.regulamento.regras} regras${g.regulamento.actualizado ? ` · actualizado a ${dayMonth(g.regulamento.actualizado)}` : ''}`} href={`/grupo-regulamento?id=${id}`} left={<Icon name="book" />} right={g.regulamento.mudou.length ? <St t="Novo" tone="o" /> : undefined} />
        ) : null}
        <Row title="Marcar corrida" sub="Convida o grupo a correr" href={`/corrida-grupo?criar=1&grupo=${id}`} left={<Icon name="run" />} />
        <Row title="Grupo vs Grupo" sub="Desafiar outro grupo" href="/gvg" left={<Icon name="flag" />} />
        {perms.includes('moderar') ? <Row title="Denúncias" sub="Mensagens e membros denunciados" href={`/grupo-denuncias?id=${id}`} left={<Icon name="shield" />} /> : null}
        <Row title="Convidar" sub="Link e QR do grupo" href={`/grupo-convidar?id=${id}`} left={<Icon name="link" />} />
      </View>
    </Screen>
  );
}

/* ═════════════ FU4 · Pedido de entrada (convidado) ═════════════ */
export function PedidoEntrada({ id }: { id: string }) {
  const q = useApi<any>(`/grupos/${id}/pagina`);
  const [aceito, setAceito] = useState(false);
  const [emNome, setEmNome] = useState('');
  const [emTel, setEmTel] = useState('');
  const [done, setDone] = useState<any>(null);
  const ask = useAction(async () => setDone(await api(`/grupos/${id}/pedir`, { method: 'POST', body: { aceitaRegulamento: aceito, emergencia: emNome && emTel ? { nome: emNome, telefone: emTel } : undefined } })));
  const g = q.data;
  if (!g) return <Screen back eyebrow="Grupo" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (!runningGroup(g.modalidade)) return <GroupUnavailable />;
  if (g.eu?.estado === 'activo') return <GrupoMembro id={id} />;
  const pending = g.eu?.estado === 'pendente' || done?.estado === 'pendente';
  return (
    <Screen flush footer={done?.estado === 'activo' ? <Btn label="Abrir o grupo" onPress={() => q.reload()} /> : pending ? <Btn2 label="Voltar" onPress={() => router.back()} /> : <Two><Btn2 label="Agora não" onPress={() => (router.canGoBack() ? router.back() : router.replace('/comunidade'))} /><Btn label={ask.busy ? 'A enviar…' : g.entrada === 'aprovacao' ? 'Pedir entrada' : 'Entrar'} disabled={ask.busy || g.entrada === 'convite' || (!!g.regulamento?.regras && !aceito)} onPress={ask.run} /></Two>}>
      <InkHero back eyebrow={`Grupo de ${SPORT[g.modalidade]?.toLowerCase()}${g.cidade ? ` · ${g.cidade}` : ''}`} title={g.nome}>
        <Faces list={g.rostos} n={g.membros} />
      </InkHero>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        {g.descricao ? <Card><Lab>{g.convidadoPor ? `${first(g.convidadoPor)} convidou-te` : 'Sobre o grupo'}</Lab><P>{`“${g.descricao}”`}</P></Card> : null}
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {[
            [String(g.treinosSemana), 'Corridas/sem.'],
            [g.gruposRitmo.length ? `${g.gruposRitmo[0].de}–${g.gruposRitmo[g.gruposRitmo.length - 1].ate}` : 'Todos', 'Ritmos /km'],
            [g.quota ? kz(g.quota.valorKz) : 'Grátis', 'Quota/mês'],
          ].map(([n, l]) => (
            <View key={l} style={{ flex: 1, backgroundColor: C.sand, padding: 10 }}>
              <Txt style={T.bodyStrong}>{n}</Txt>
              <Lab>{l}</Lab>
            </View>
          ))}
        </View>
        {g.horarios.map((h: any, i: number) => (
          <Row key={i} first={i === 0} left={<View style={{ width: 44 }}><Lab>{h.dia}</Lab><Txt style={T.bodyStrong}>{h.hora}</Txt></View>} title={h.local} sub={h.treino} />
        ))}
        {g.entrada === 'aprovacao' ? <P>Um admin aprova, normalmente no mesmo dia.</P> : null}
        {g.quota?.semanasGratis ? <P>{`${g.quota.semanasGratis} semanas grátis. Depois ${kz(g.quota.valorKz)} por mês.`}</P> : null}
        {g.regulamento?.regras ? (
          <Row title="Aceito o regulamento" sub={`${g.regulamento.regras} regras`} href={`/grupo-regulamento?id=${id}`} right={<Check on={aceito} onPress={() => setAceito(!aceito)} />} />
        ) : null}
        {g.termo ? (
          <>
            <Lab>Contacto de emergência</Lab>
            <Two>
              <Input label="Nome" value={emNome} onChangeText={setEmNome} />
              <Input label="Telemóvel" value={emTel} onChangeText={setEmTel} keyboardType="phone-pad" />
            </Two>
          </>
        ) : null}
        {pending ? <Note tone="a">O teu pedido está à espera de aprovação.</Note> : g.entrada === 'convite' ? <Note tone="a">Este grupo é só por convite.</Note> : null}
        {ask.error ? <Note tone="r">{ask.error}</Note> : null}
      </View>
    </Screen>
  );
}

/* ═════════════ GR5 · Cobranças e caixa ═════════════ */
export function CaixaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/caixa`);
  const c = q.data;
  if (!c) return <Screen back eyebrow="Caixa" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={`Caixa · ${c.grupo}`} title={kz(c.saldo)} footer={c.podeCobrar ? <Btn label="Nova cobrança" href={`/grupo-cobrar?id=${id}`} /> : <Btn label="A minha quota" href={`/grupo-quota?id=${id}`} />}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[
          [`+${kz(c.entrouMes).replace(' Kz', '')}`, 'Entrou este mês'],
          [`−${kz(c.saiuMes).replace(' Kz', '')}`, 'Saiu este mês'],
          [kz(c.porReceber).replace(' Kz', ''), 'Por receber'],
        ].map(([n, l]) => (
          <View key={l} style={{ flex: 1, backgroundColor: C.sand, padding: 10 }}>
            <Txt style={T.bodyStrong}>{n}</Txt>
            <Lab>{l}</Lab>
          </View>
        ))}
      </View>
      <Lab>{`Cobranças abertas · ${c.cobrancas.length}`}</Lab>
      {c.cobrancas.map((x: any, i: number) => (
        <Card key={x.id} href={x.tipo === 'quota' ? `/grupo-cobranca?id=${x.id}` : `/grupo-cobranca?id=${x.id}`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{{ quota: 'Quota mensal', inscricao: 'Inscrição', compra: 'Compra', meta: 'Meta' }[x.tipo as string]}</Lab>
            <Text style={T.small}>{x.pessoas}</Text>
          </View>
          <Txt style={T.bodyStrong}>{`${x.titulo}${x.valorKz && x.tipo !== 'meta' ? ` · ${kz(x.valorKz)}` : ''}`}</Txt>
          <Progress left={`${kz(x.pago)} de ${kz(x.alvo)}`} right={x.extra ?? x.sub} pct={(x.pago / Math.max(1, x.alvo)) * 100} />
        </Card>
      ))}
      {!c.cobrancas.length ? <P>Sem cobranças abertas.</P> : null}
      {c.atraso.n ? <Row title={`${c.atraso.n} quotas em atraso`} sub={kz(c.atraso.valorKz)} href={`/grupo-membros?id=${id}&filtro=atraso`} right={c.podeCobrar ? <Mini label="Cobrar" filled href={`/grupo-membros?id=${id}&filtro=atraso`} /> : undefined} /> : null}
      <Btn2 label="Extracto" onPress={() => downloadFile(`/grupos/${id}/caixa/extracto.csv`, 'caixa-grupo.csv').catch(() => {})} />
    </Screen>
  );
}

/* ═════════════ GR4 · Cobrar: inscrição · GR4Q quota · GR4C compra · GR4M meta ═════════════ */
export function CobrarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tipo, setTipo] = useState(1);
  const people = useApi<any>(`/grupos/${id}/pessoas`);
  const n = people.data?.contagem.todos ?? 0;
  const [f, setF] = useState<any>({ valorKz: 5000, dia: 5, multaKz: 500, multaDia: 10, suspender: true, isCap: true, isEst: false, isLes: true, gratis: 2, prova: '', provaValor: 8000, prazo: 10, so: 0, aceitar: ['carteira', 'express', 'referencia'], inscrever: true, lembretes: true, artigo: '', fornecedor: '', preco: 6500, fecha: 14, tamanhos: ['S', 'M', 'L', 'XL'], minimo: 30, objectivo: '', metaKz: 250000, ate: 60, contrib: 0, sugerida: 2000, nomes: true, comprov: true, seFalhar: 0 });
  const set = (p: any) => setF({ ...f, ...p });
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
  const send = useAction(async () => {
    const t = ['quota', 'inscricao', 'compra', 'meta'][tipo];
    const body =
      t === 'quota'
        ? { tipo: t, valorKz: f.valorKz, dia: f.dia, multaKz: f.multaKz, multaDia: f.multaDia, suspenderDias: f.suspender ? 30 : 0, isencoes: { capitaes: f.isCap, estudantes: f.isEst, lesionados: f.isLes }, semanasGratis: f.gratis }
        : t === 'inscricao'
          ? { tipo: t, prova: f.prova || 'Prova', valorKz: f.provaValor, prazo: inDays(f.prazo), para: 'todos', aceitar: f.aceitar, inscreverAoPagar: f.inscrever, lembretes: f.lembretes }
          : t === 'compra'
            ? { tipo: t, artigo: f.artigo || 'Camisola do grupo', fornecedor: f.fornecedor, precoKz: f.preco, fecha: inDays(f.fecha), tamanhos: f.tamanhos, minimo: f.minimo, entrega: 'Treino de sábado' }
            : { tipo: t, objectivo: f.objectivo || 'Meta do grupo', metaKz: f.metaKz, ate: inDays(f.ate), contribuicao: ['livre', 'fixa', 'sugerida'][f.contrib], sugeridaKz: f.sugerida, mostrarNomes: f.nomes, comprovativo: f.comprov, seFalhar: f.seFalhar ? 'caixa' : 'devolver' };
    const r = await api<any>(`/grupos/${id}/cobrancas`, { method: 'POST', body });
    router.replace(t === 'quota' ? `/grupo-caixa?id=${id}` : `/grupo-cobranca?id=${r.id}`);
  });
  const total = n * f.provaValor;
  const label = ['Activar quota mensal', `Enviar a ${n} membros`, 'Abrir encomenda', 'Lançar meta'][tipo]!;
  const methods: [string, string][] = [['express', 'Express'], ['referencia', 'Referência'], ['transferencia', 'Transferência'], ['numerario', 'Numerário']];
  return (
    <Screen back eyebrow="Nova cobrança" title="Cobrar" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : label} onPress={send.run} /></View>}>
      <Seg options={['Quota', 'Inscrição', 'Compra', 'Meta']} value={tipo} onChange={setTipo} />
      {tipo === 0 ? (
        <>
          <P>Recorrente. Cobra no mesmo dia todos os meses, com recibo automático.</P>
          <Input label="Valor (Kz)" value={String(f.valorKz)} onChangeText={(t) => set({ valorKz: Number(t.replace(/\D/g, '')) || 0 })} keyboardType="number-pad" />
          <Summary rows={[['Cobrar ao dia', `${f.dia} de cada mês`], ['Adiantar meses', 'Até 12 · 3 ou mais com desconto']]} />
          <Toggle title="Multa por atraso" sub={`${kz(f.multaKz)} depois do dia ${f.multaDia}`} value={f.multaKz > 0} onChange={(v) => set({ multaKz: v ? 500 : 0 })} />
          <Toggle title="Suspender após 30 dias" sub="Sai dos treinos até regularizar" value={f.suspender} onChange={(v) => set({ suspender: v })} />
          <Lab>Isenções</Lab>
          <Toggle title="Capitães" value={f.isCap} onChange={(v) => set({ isCap: v })} />
          <Toggle title="Estudantes −50%" value={f.isEst} onChange={(v) => set({ isEst: v })} />
          <Toggle title="Lesionados" value={f.isLes} onChange={(v) => set({ isLes: v })} />
          <Summary rows={[['Semanas grátis a quem entra', String(f.gratis)], ['Previsão', `${kz(n * f.valorKz)} por mês`]]} />
        </>
      ) : null}
      {tipo === 1 ? (
        <>
          <P>Valor único para uma prova. Paga quem vai.</P>
          <Input label="Prova" value={f.prova} onChangeText={(t) => set({ prova: t })} placeholder="Meia Maratona de Luanda" />
          <Input label="Valor por pessoa (Kz)" value={String(f.provaValor)} onChangeText={(t) => set({ provaValor: Number(t.replace(/\D/g, '')) || 0 })} keyboardType="number-pad" />
          <Lab>Prazo</Lab>
          <Seg options={['7 dias', '10 dias', '14 dias']} value={[7, 10, 14].indexOf(f.prazo)} onChange={(i) => set({ prazo: [7, 10, 14][i] })} />
          <Lab>Aceitar</Lab>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {methods.map(([k, t]) => (
              <Mini key={k} label={t} filled={f.aceitar.includes(k)} onPress={() => set({ aceitar: f.aceitar.includes(k) ? f.aceitar.filter((x: string) => x !== k) : [...f.aceitar, k] })} />
            ))}
          </View>
          <Toggle title="Inscrever ao pagar" sub="O MUNTU RUN envia nome, BI e tamanho à organização" value={f.inscrever} onChange={(v) => set({ inscrever: v })} />
          <Toggle title="Lembretes por SMS" sub="2 dias antes e no dia do prazo" value={f.lembretes} onChange={(v) => set({ lembretes: v })} />
          <Summary rows={[[`${n} × ${kz(f.provaValor)}`, kz(total)], ['Taxa 1,5%', `${kz(Math.round(total * 0.015))}, paga pelo grupo`]]} />
        </>
      ) : null}
      {tipo === 2 ? (
        <>
          <P>Encomenda colectiva. Cada um escolhe e paga a sua parte.</P>
          <Input label="Artigo" value={f.artigo} onChangeText={(t) => set({ artigo: t })} placeholder="Camisola oficial 2026" />
          <Input label="Fornecedor" value={f.fornecedor} onChangeText={(t) => set({ fornecedor: t })} placeholder="Kanzala Sport" />
          <Input label="Preço (Kz)" value={String(f.preco)} onChangeText={(t) => set({ preco: Number(t.replace(/\D/g, '')) || 0 })} keyboardType="number-pad" />
          <Lab>Tamanhos</Lab>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {['S', 'M', 'L', 'XL', 'XXL'].map((s) => (
              <Mini key={s} label={s} filled={f.tamanhos.includes(s)} onPress={() => set({ tamanhos: f.tamanhos.includes(s) ? f.tamanhos.filter((x: string) => x !== s) : [...f.tamanhos, s] })} />
            ))}
          </View>
          <Input label="Mínimo de peças" value={String(f.minimo)} onChangeText={(t) => set({ minimo: Number(t.replace(/\D/g, '')) || 1 })} keyboardType="number-pad" />
          <Summary rows={[['Se não chegar', 'Devolvemos a todos'], ['Pagar ao fornecedor', 'Na entrega · o dinheiro fica cativo até confirmares'], ['Entrega', 'Treino de sábado']]} />
        </>
      ) : null}
      {tipo === 3 ? (
        <>
          <P>Juntar dinheiro para algo do grupo. A meta e o progresso ficam visíveis.</P>
          <Input label="Objectivo" value={f.objectivo} onChangeText={(t) => set({ objectivo: t })} placeholder="Tenda e mesa de abastecimento" />
          <Input label="Meta (Kz)" value={String(f.metaKz)} onChangeText={(t) => set({ metaKz: Number(t.replace(/\D/g, '')) || 0 })} keyboardType="number-pad" />
          <Lab>Contribuição</Lab>
          <Seg options={['Livre', 'Fixa', `Sugerida ${kz(f.sugerida).replace(' Kz', '')}`]} value={f.contrib} onChange={(i) => set({ contrib: i })} />
          <Toggle title="Mostrar quem contribuiu" sub="Nome e valor na página da meta" value={f.nomes} onChange={(v) => set({ nomes: v })} />
          <Toggle title="Comprovativo obrigatório" sub="A factura da compra fica na caixa" value={f.comprov} onChange={(v) => set({ comprov: v })} />
          <Lab>Se a meta falhar</Lab>
          <Seg options={['Devolver a todos', 'Fica na caixa']} value={f.seFalhar} onChange={(i) => set({ seFalhar: i })} />
        </>
      ) : null}
    </Screen>
  );
}

/* ═════════════ GR5D inscrição · GR5Q quota · GR5M meta · GR5C compra ═════════════ */
export function CobrancaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/cobrancas/${id}`);
  const [tab, setTab] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction(async (path: string, body?: unknown) => {
    const r = await api<any>(`/cobrancas/${id}/${path}`, { method: 'POST', body });
    if (r?.lembrados !== undefined) setMsg(`Lembrete enviado a ${r.lembrados}.`);
    else q.setData(r);
  });
  const c = q.data;
  if (!c) return <Screen back eyebrow="Cobrança" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const d = c.dados;
  const pct = (c.recebido / Math.max(1, c.alvo ?? c.recebido)) * 100;
  if (c.tipo === 'meta')
    return (
      <Screen back eyebrow={`Meta do grupo · até ${dm(d.ate)}`} title={c.titulo} footer={<Two><Btn2 label="Partilhar" onPress={() => shareText(`${c.grupo}: ${c.titulo} · ${kz(c.recebido)} de ${kz(c.alvo)}`)} /><Btn label="Contribuir" disabled={c.estado !== 'aberta'} href={`/grupo-contribuir?id=${id}`} /></Two>}>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 36 }}>{kz(c.recebido)}</Txt>
        <P>{`de ${kz(c.alvo)} · ${c.contribuiram} contribuíram · faltam ${kz(c.falta)}`}</P>
        <Bar pct={pct} />
        {d.descricao ? <P>{d.descricao}</P> : null}
        {d.orcamento?.length ? (
          <>
            <Lab>Orçamento</Lab>
            <Summary rows={d.orcamento.map((o: any) => [`${o.t}${o.s ? ` · ${o.s}` : ''}`, kz(o.kz)] as [string, string])} />
          </>
        ) : null}
        <Lab>Últimas contribuições</Lab>
        {c.ultimas.map((u: any, i: number) => (
          <Person key={i} first={i === 0} name={u.nome} color={u.cor} sub={u.em ? dayMonth(u.em) : ''} right={<Txt style={T.bodyStrong}>{kz(u.valor)}</Txt>} />
        ))}
        {c.estado !== 'aberta' ? <Note tone="g">{d.atingida ? 'Meta atingida. O dinheiro entrou na caixa.' : 'Meta fechada.'}</Note> : null}
        {c.podeGerir && c.estado === 'aberta' ? <Btn2 label="Fechar meta" onPress={() => act.run('fechar')} /> : null}
      </Screen>
    );
  if (c.tipo === 'compra') {
    const steps = ['aberta', 'fechada', 'producao', 'entrega', 'entregue'];
    return (
      <Screen back eyebrow={`Compra em grupo · ${kz(d.precoKz)}`} title={c.titulo} footer={c.podeGerir && c.estado === 'aberta' ? <Two><Btn2 label="Fechar já" onPress={() => act.run('fechar')} /><Btn label="Confirmar entrega" onPress={() => act.run('estado', { estado: 'entregue' })} /></Two> : <Btn label="Encomendar" disabled={c.estado !== 'aberta'} href={`/grupo-contribuir?id=${id}`} />}>
        <P>{`${c.pecas} peças · ${kz(c.recebido)} · ${d.fornecedor || 'fornecedor'} · fecha a ${dm(d.fecha)}`}</P>
        <Progress left={`Mínimo ${d.minimo}`} right={`${c.pecas} de ${d.minimo}`} pct={(c.pecas / Math.max(1, d.minimo)) * 100} />
        <Lab>Por tamanho</Lab>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {(d.tamanhos ?? []).map((s: string) => (
            <View key={s} style={{ flex: 1, backgroundColor: C.sand, padding: 8, alignItems: 'center' }}>
              <Txt style={T.bodyStrong}>{String(c.porTamanho[s] ?? 0)}</Txt>
              <Lab>{s}</Lab>
            </View>
          ))}
        </View>
        <StepsBar steps={['Aberta', 'Fechada', 'Produção', 'Entrega', 'Entregue']} at={Math.max(0, steps.indexOf(d.estadoCompra ?? 'aberta'))} />
        <Summary rows={[['Cativo até à entrega', kz(c.cativo)], ['Fornecedor recebe', 'Ao confirmares a entrega']]} />
        {c.lista.map((x: any, i: number) => (
          <Person key={`${x.atletaId}${i}`} first={i === 0} name={x.nome} color={x.cor} sub={x.tamanho ? `${x.tamanho} · pago ${x.em ? dayMonth(x.em) : ''}` : 'por pagar'} status={x.estado === 'pago' ? 'Pago' : undefined} tone="g" right={x.estado !== 'pago' && c.podeGerir ? <Mini label="Lembrar" onPress={() => act.run('lembrar')} /> : undefined} />
        ))}
        {msg ? <Note tone="g">{msg}</Note> : null}
      </Screen>
    );
  }
  if (c.tipo === 'quota') {
    const lists = [c.emAtraso, c.pagaram, c.adiantados, c.isentos];
    return (
      <Screen back eyebrow={`Quota mensal · ${kz(d.valorKz)}`} title={c.mes} footer={c.podeGerir ? <Two><Btn2 label="Exportar" onPress={() => downloadFile(`/grupos/${c.grupoId}/caixa/extracto.csv`, 'quotas.csv').catch(() => {})} /><Btn label={`Cobrar ${c.emAtraso.length} em atraso`} onPress={() => act.run('lembrar')} /></Two> : undefined}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {[[c.pagaram.length, 'Pagaram'], [c.adiantados.length, 'Adiantaram'], [c.emAtraso.length, 'Em atraso'], [c.isentos.length, 'Isentos']].map(([n, l]) => (
            <View key={String(l)} style={{ flex: 1, backgroundColor: C.sand, padding: 8 }}>
              <Txt style={T.bodyStrong}>{String(n)}</Txt>
              <Lab>{String(l)}</Lab>
            </View>
          ))}
        </View>
        <Seg options={[`Em atraso ${c.emAtraso.length}`, 'Pagaram', 'Adiantados', 'Isentos']} value={tab} onChange={setTab} />
        {lists[tab].map((m: any, i: number) => (
          <Person key={m.atletaId} first={i === 0} name={m.nome} color={m.cor} sub={tab === 0 ? `${m.meses} ${m.meses === 1 ? 'mês' : 'meses'} · ${kz(m.devidoKz)}${m.multaKz ? ` com multa ${kz(m.multaKz)}` : ''}` : tab === 3 ? m.isento : `Paga até ${dm(m.pagaAte)}`} onPress={c.podeGerir ? () => router.push(`/grupo-pessoa?id=${c.grupoId}&atleta=${m.atletaId}`) : undefined} />
        ))}
        <Summary rows={[['Lembrete automático', 'Dias 8 e 15, por SMS'], ['Multa por atraso', d.multaKz ? `${kz(d.multaKz)} depois do dia ${d.multaDia}` : 'Sem multa']]} />
        {msg ? <Note tone="g">{msg}</Note> : null}
      </Screen>
    );
  }
  const tabs = [c.lista, c.lista.filter((x: any) => ['falta', 'parcial'].includes(x.estado)), c.lista.filter((x: any) => ['pago', 'inscrito'].includes(x.estado))];
  return (
    <Screen back eyebrow={`Cobrança · inscrição · ${kz(d.valorKz)}`} title={c.titulo} footer={c.podeGerir && c.estado === 'aberta' ? <Two><Btn2 label={`Lembrar ${c.falta}`} onPress={() => act.run('lembrar')} /><Btn label="Fechar e inscrever" onPress={() => act.run('fechar')} /></Two> : c.lista.find((x: any) => x.atletaId && x.estado === 'falta') ? <Btn label="Pagar a minha" href={`/grupo-contribuir?id=${id}`} /> : undefined}>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34 }}>{kz(c.recebido)}</Txt>
      <P>{`de ${kz(c.alvo)} · ${c.pagaram} de ${c.lista.length} pagaram · fecha ${dm(d.prazo)} às ${d.prazo ? hhmm(d.prazo) : ''}`}</P>
      <Bar pct={pct} />
      <Seg options={[`Todos ${c.lista.length}`, `Falta ${c.falta}`, `Pagaram ${c.pagaram}`]} value={tab} onChange={setTab} />
      {tabs[tab].map((x: any, i: number) => (
        <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} sub={x.estado === 'parcial' ? `Pagou ${kz(x.pago)} de ${kz(d.valorKz)}` : x.metodo ? `${x.metodo} · ${x.em ? dayMonth(x.em) : ''}${x.estado === 'inscrito' ? ' · enviada à prova' : ''}` : x.estado === 'devolvido' ? 'Desistiu · devolvido' : 'Por pagar'} status={{ pago: 'Pago', inscrito: 'Inscrita', parcial: 'Parcial', devolvido: 'Devolvido' }[x.estado as string]} tone={x.estado === 'parcial' ? 'a' : 'g'} right={c.podeGerir && ['pago', 'inscrito'].includes(x.estado) && c.estado === 'aberta' ? <Mini label="Devolver" onPress={() => act.run(`devolver/${x.atletaId}`)} /> : undefined} />
      ))}
      <Summary rows={[['Taxa 1,5%', kz(c.taxaKz)], ['Enviadas à organização', String(c.enviadas)]]} />
      {msg ? <Note tone="g">{msg}</Note> : null}
      {act.error ? <Note tone="r">{act.error}</Note> : null}
    </Screen>
  );
}

/* ═════════════ GR5N · Contribuir (meta), encomendar (compra) e pagar inscrição ═════════════ */
export function ContribuirScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useApi<any>(`/cobrancas/${id}`).data;
  const [v, setV] = useState(5000);
  const [size, setSize] = useState<string | null>(null);
  const [name, setName] = useState(true);
  const [m, setM] = useState<PayMethod>('carteira');
  const [open, setOpen] = useState(false);
  const extra = c?.tipo === 'meta' ? { valor: v, mostrarNome: name } : c?.tipo === 'compra' ? { tamanho: size, quantidade: 1 } : {};
  const { q } = useQuote(c && (c.tipo !== 'compra' || size) ? { para: 'cobranca', alvo: id, extra } : null);
  if (!c) return <Screen back eyebrow="Contribuir" title="…"><Loading /></Screen>;
  const amount = q?.montante ?? (c.tipo === 'meta' ? v : c.dados.precoKz ?? c.dados.valorKz);
  return (
    <Screen back eyebrow={`${c.grupo} · ${c.titulo}`} title={c.tipo === 'meta' ? 'Contribuir' : c.tipo === 'compra' ? 'Encomendar' : 'Pagar'} footer={<Btn label={`${c.tipo === 'meta' ? 'Contribuir' : 'Pagar'} ${kz(amount)} · ${methodLabel(m, q)}`} disabled={c.tipo === 'compra' && !size} onPress={() => setOpen(true)} />}>
      {c.tipo === 'meta' ? (
        <>
          <Lab>A tua parte</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 36 }}>{kz(v)}</Txt>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[2500, 5000, 10000].map((x) => (
              <Choice key={x} t={kz(x).replace(' Kz', '')} on={v === x} onPress={() => setV(x)} />
            ))}
          </View>
          <Toggle title="Mostrar o meu nome" sub="Na lista de quem contribuiu" value={name} onChange={setName} />
        </>
      ) : null}
      {c.tipo === 'compra' ? (
        <>
          <Lab>Tamanho</Lab>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(c.dados.tamanhos ?? []).map((s: string) => (
              <Choice key={s} t={s} on={size === s} onPress={() => setSize(s)} />
            ))}
          </View>
        </>
      ) : null}
      <Lab>Como pagar</Lab>
      <PayMethods q={q} value={m} onChange={setM} />
      <P>{c.tipo === 'meta' ? 'Se a meta não for atingida, o admin devolve ou propõe outro destino.' : c.tipo === 'compra' ? 'Fica cativo até à entrega. Se o mínimo não chegar, devolvemos.' : 'Paga até ao prazo da cobrança.'}</P>
      <PayFlow open={open} target={{ para: 'cobranca', alvo: id, extra }} titulo={c.titulo} method={m} onClose={() => setOpen(false)} onPaid={() => router.back()} />
    </Screen>
  );
}

/* ═════════════ GR5B · A minha quota (GR5B·X/R/C/OK) ═════════════ */
export function QuotaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q0 = useApi<any>(`/grupos/${id}/quota`);
  const g = useApi<any>(`/grupos/${id}/pagina`, { refocus: false });
  const [k, setK] = useState(6);
  const [m, setM] = useState<PayMethod>('express');
  const [open, setOpen] = useState(false);
  const d = q0.data;
  const { q } = useQuote(d?.cobrancaId ? { para: 'cobranca', alvo: d.cobrancaId, extra: { meses: k } } : null);
  if (!d) return <Screen back eyebrow="A minha quota" title="…">{q0.error ? <Problem error={q0.error} onRetry={q0.reload} /> : <Loading />}</Screen>;
  if (!d.cobrancaId) return <Screen back eyebrow={g.data?.nome ?? ''} title="A minha quota"><Empty title="Este grupo não cobra quota" sub="Quando um admin activar a quota mensal, pagas aqui." /></Screen>;
  const o = d.opcoes.find((x: any) => x.meses === k);
  return (
    <Screen back eyebrow={g.data?.nome ?? ''} title="A minha quota" footer={<Btn label={`Pagar ${kz(o.total)} · ${methodLabel(m, q)}`} onPress={() => setOpen(true)} />}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[
          [d.pagaAte ? dm(d.pagaAte) : '—', 'Paga até'],
          [dm(d.proxima), 'Próxima'],
        ].map(([n, l]) => (
          <View key={l} style={{ flex: 1, backgroundColor: C.sand, padding: 10 }}>
            <Txt style={T.bodyStrong}>{n}</Txt>
            <Lab>{l}</Lab>
          </View>
        ))}
        <View style={{ flex: 1, padding: 10, justifyContent: 'center' }}>
          <St t={d.isento ? 'Isento' : d.emDia ? 'Em dia' : 'Em atraso'} tone={d.emDia || d.isento ? 'g' : 'r'} />
        </View>
      </View>
      <Lab>Adiantar meses</Lab>
      {d.opcoes.map((x: any) => (
        <Choice key={x.meses} t={`${x.meses} ${x.meses === 1 ? 'mês' : 'meses'} · ${kz(x.total)}`} s={x.descontoPct ? `−${x.descontoPct}%` : undefined} on={k === x.meses} onPress={() => setK(x.meses)} />
      ))}
      <Summary rows={[[`${k} × ${kz(d.valorKz)}`, kz(o.bruto)], ...(o.desconto ? [[`Desconto ${o.descontoPct}%`, `−${kz(o.desconto)}`] as [string, string]] : []), ['Total', kz(o.total)], ['Fica paga até', dm(o.ficaPagaAte)]]} />
      <Lab>Como pagar</Lab>
      <PayMethods q={q} value={m} onChange={setM} />
      {d.historico.length ? (
        <>
          <Lab>Histórico</Lab>
          {d.historico.map((h: any, i: number) => (
            <Row key={i} first={i === 0} title={h.em ? MONTHS[Number(h.em.slice(5, 7)) - 1]! : ''} sub={`${h.em ? dayMonth(h.em) : ''} · ${h.meses} ${h.meses === 1 ? 'mês' : 'meses'} · ${h.metodo}`} right={<Txt style={T.bodyStrong}>{kz(h.valor)}</Txt>} />
          ))}
        </>
      ) : null}
      <PayFlow open={open} target={{ para: 'cobranca', alvo: d.cobrancaId, extra: { meses: k } }} titulo={`Quota · ${k} ${k === 1 ? 'mês' : 'meses'}`} method={m} onClose={() => setOpen(false)} onPaid={() => (q0.reload(), router.replace(`/grupo?id=${id}`))} note="Entra na caixa do grupo, com recibo." />
    </Screen>
  );
}

/* ═════════════ GR6 · Gestão de membros (e pedidos, FU5) ═════════════ */
export function MembrosScreen() {
  const p = useLocalSearchParams<{ id: string; filtro?: string }>();
  const id = p.id;
  const filters = ['todos', 'atraso', 'capitaes', 'novos', 'inactivos'];
  const [f, setF] = useState(Math.max(0, filters.indexOf(p.filtro ?? 'todos')));
  const [tab, setTab] = useState(0);
  const [qq, setQq] = useState('');
  const q = useApi<any>(`/grupos/${id}/pessoas?filtro=${filters[f]}&q=${encodeURIComponent(qq)}`);
  const pend = useApi<any[]>(tab === 1 ? `/grupos/${id}/pedidos` : null);
  const decide = useAction(async (atleta: string, aprovar: boolean) => {
    await api(`/grupos/${id}/pedidos/${atleta}/decisao`, { method: 'POST', body: { aprovar } });
    pend.reload();
    q.reload();
  });
  const d = q.data;
  return (
    <Screen back eyebrow="Membros" title="Membros" footer={d?.podeCobrar && f === 1 ? <Btn label={`Cobrar atrasados · ${d.contagem.atraso}`} href={`/grupo-caixa?id=${id}`} /> : <Btn2 label="Convidar" href={`/grupo-convidar?id=${id}`} />}>
      <Seg options={[`Membros ${d?.contagem.todos ?? ''}`, `Pedidos ${d?.contagem.pedidos ?? ''}`, 'Funções']} value={tab} onChange={(i) => (i === 2 ? router.push(`/grupo-funcoes?id=${id}`) : setTab(i))} />
      {tab === 0 ? (
        <>
          <TextInput value={qq} onChangeText={setQq} placeholder="Procurar por nome ou @" placeholderTextColor={C.faint} style={{ height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }} />
          <Chips options={['Todos', `Em atraso ${d?.contagem.atraso ?? ''}`, `Capitães ${d?.contagem.capitaes ?? ''}`, `Novos ${d?.contagem.novos ?? ''}`, `Inactivos ${d?.contagem.inactivos ?? ''}`]} value={[f]} onChange={(v) => setF(v[0] ?? 0)} />
          {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
          {(d?.lista ?? []).map((m: any, i: number) => (
            <Person key={m.atletaId} first={i === 0} name={`${m.nome}${m.eu ? ' · tu' : ''}`} color={m.cor} photo={m.foto} sub={m.sub} status={m.etiqueta ?? undefined} tone={m.etiqueta === 'Atraso' ? 'r' : m.etiqueta === 'Inactivo' ? 'm' : m.etiqueta === 'Em dia' ? 'g' : 'o'} onPress={d.podeGerir || d.podeCobrar ? () => router.push(`/grupo-pessoa?id=${id}&atleta=${m.atletaId}`) : () => router.push(`/atleta?id=${m.atletaId}`)} />
          ))}
          {!d && !q.error ? <Loading /> : null}
        </>
      ) : (
        <>
          {(pend.data ?? []).map((x, i) => (
            <Person key={x.atletaId} first={i === 0} name={x.nome} sub={`Pediu ${x.pedidoEm ? dayMonth(x.pedidoEm) : ''}`} right={<View style={{ flexDirection: 'row', gap: 4 }}><Mini label="Não" onPress={() => decide.run(x.atletaId, false)} /><Mini label="Aceitar" filled onPress={() => decide.run(x.atletaId, true)} /></View>} />
          ))}
          {pend.data && !pend.data.length ? <P>Sem pedidos de entrada.</P> : null}
          {decide.error ? <Note tone="r">{decide.error}</Note> : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ GR6B · Acções do membro ═════════════ */
export function PessoaScreen() {
  const { id, atleta } = useLocalSearchParams<{ id: string; atleta: string }>();
  const q = useApi<any>(`/grupos/${id}/pessoas/${atleta}`);
  const ch = useAction(async (body: any) => {
    const r = await api<any>(`/grupos/${id}/pessoas/${atleta}`, { method: 'PATCH', body });
    if (r.removido) router.back();
    else q.setData(r);
  });
  const m = q.data;
  if (!m) return <Screen back eyebrow="Membro" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow="Membros" title={m.nome}>
      <P>{`Desde ${m.desde ? `${MONTHS[Number(m.desde.slice(5, 7)) - 1]} ${m.desde.slice(0, 4)}` : '—'} · ${m.treinos} treinos${m.grupoRitmo ? ` · grupo ${m.grupoRitmo}` : ''}`}</P>
      <Row first title="Perfil" href={`/atleta?id=${atleta}`} left={<Icon name="profile" />} />
      {m.quotas ? <Row title={`Quotas de ${m.quotas.meses.join(' e ')}`} sub={kz(m.quotas.valorKz)} right={m.podeCobrar ? <Mini label="Cobrar" filled href={`/grupo-caixa?id=${id}`} /> : undefined} left={<Icon name="wallet" />} /> : null}
      {m.podeGerir ? (
        <>
          <Lab>Função</Lab>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {m.funcoes.map((f: any) => (
              <Mini key={f.papel} label={f.nome} filled={m.papel === f.papel} onPress={() => ch.run({ papel: f.papel })} />
            ))}
          </View>
        </>
      ) : null}
      <Row title="Mensagem privada" href={`/mensagens?com=${atleta}`} left={<Icon name="message" />} />
      {m.podeIsentar ? (
        <>
          <Row title="Isentar ou perdoar quota" sub={m.isento ? `Isento · ${m.isento}` : 'Fica registado na caixa'} left={<Icon name="gift" />} right={<Mini label={m.isento ? 'Retirar' : 'Isentar'} onPress={() => ch.run({ isentar: m.isento ? null : 'decisao do admin' })} />} />
          {m.quotas ? <Mini label="Perdoar 1 mês" onPress={() => ch.run({ perdoarMeses: 1 })} /> : null}
        </>
      ) : null}
      {m.gruposRitmo.length ? (
        <>
          <Lab>{`Grupo de ritmo · agora ${m.grupoRitmo ?? '—'}`}</Lab>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {m.gruposRitmo.map((g: any) => (
              <Mini key={g.nome} label={`${g.nome} · ${g.de}–${g.ate}`} filled={m.grupoRitmo === g.nome} onPress={() => ch.run({ grupoRitmo: g.nome })} />
            ))}
          </View>
        </>
      ) : null}
      {m.podeGerir ? (
        <>
          <Row title="Suspender 30 dias" sub={m.suspensoAte ? `Suspenso até ${dayMonth(m.suspensoAte)}` : 'Sai dos treinos e do chat'} onPress={() => ch.run({ suspenderDias: 30 })} left={<Icon name="lock" />} />
          <Row title="Denunciar" sub="Vai para os admins e para o MUNTU RUN" href={`/denunciar?id=${atleta}`} left={<Icon name="shield" />} />
          <Row title="Remover do grupo" onPress={() => ch.run({ remover: true })} left={<Icon name="close" color={C.bad} />} />
        </>
      ) : null}
      {ch.error ? <Note tone="r">{ch.error}</Note> : null}
    </Screen>
  );
}

/* ═════════════ GR6C · Funções e permissões ═════════════ */
const PERM_LABEL: Record<string, [string, string]> = {
  aprovar: ['Aprovar entradas', 'Aceitar quem pede para entrar'],
  cobrar: ['Criar cobranças', 'Quotas, inscrições, compras e metas'],
  caixa: ['Ver e exportar a caixa', 'Pagar com a caixa'],
  pagarFornecedores: ['Pagar fornecedores', 'Até 100 000 Kz sem aprovação'],
  isentar: ['Isentar quotas', 'Fica registado na caixa'],
  treinos: ['Marcar corridas', 'Horários e grupos de ritmo'],
  planos: ['Planos', 'Planos de corrida do grupo'],
  moderar: ['Moderar', 'Denúncias do chat'],
  gerir: ['Gerir o grupo', 'Funções, módulos e regulamento'],
};
export function FuncoesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/funcoes`);
  const [open, setOpen] = useState<string | null>('tesoureiro');
  const save = useAction(async (papel: string, permissoes: string[]) => q.setData(await api(`/grupos/${id}/funcoes/${papel}`, { method: 'PUT', body: { permissoes } })));
  const d = q.data;
  if (!d) return <Screen back eyebrow="Funções" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow="Funções" title="Funções" footer={<Btn2 label="Delegar temporariamente" href={`/grupo-membros?id=${id}`} />}>
      {d.funcoes.map((f: any) => (
        <Card key={f.papel} tone={open === f.papel ? 'sand' : undefined} onPress={() => setOpen(open === f.papel ? null : f.papel)}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt style={T.bodyStrong}>{f.nome}</Txt>
            <St t={String(f.pessoas)} />
          </View>
          <Text style={[T.small, { color: C.muted }]}>{f.papel === 'admin' ? 'Tudo, incluindo apagar o grupo' : f.nomes.join(', ') || (f.papel === 'membro' ? 'Chat, treinos, pagar e votar' : 'Ninguém ainda')}</Text>
          {open === f.papel && f.papel !== 'admin' && f.papel !== 'membro'
            ? d.permissoes.map((p: string) => (
                <Toggle key={p} title={PERM_LABEL[p]?.[0] ?? p} sub={PERM_LABEL[p]?.[1]} value={f.permissoes.includes(p)} disabled={!d.podeEditar} onChange={(v) => save.run(f.papel, v ? [...f.permissoes, p] : f.permissoes.filter((x: string) => x !== p))} />
              ))
            : null}
        </Card>
      ))}
      {save.error ? <Note tone="r">{save.error}</Note> : null}
    </Screen>
  );
}

/* ═════════════ GR7 · Módulos do grupo ═════════════ */
export function ModulosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/modulos`);
  const [m, setM] = useState<Record<string, boolean> | null>(null);
  const save = useAction(async () => {
    await api(`/grupos/${id}/modulos`, { method: 'PUT', body: m ?? {} });
    router.back();
  });
  const d = q.data;
  const v = m ?? d?.modulos ?? {};
  const items: [string, string, string][] = [
    ['quotas', 'Quotas mensais', d?.quotaKz ? `${kz(d.quotaKz)} · cobrança mensal` : 'Cobrança mensal com recibo'],
    ['horarios', 'Horários e calendário', `${d?.horarios ?? 0} treinos fixos por semana`],
    ['ritmos', 'Grupos de ritmo', d?.ritmos?.length ? `${d.ritmos.join(', ')}, cada um com capitão` : 'A, B e C'],
    ['regulamento', 'Regulamento', 'Aceite ao entrar no grupo'],
    ['caixaAberta', 'Caixa aberta', 'Membros vêem entradas e saídas'],
    ['sos', 'Alerta SOS', 'Localização para o grupo e contactos'],
    ['desafios', 'Desafios entre membros', '1×1 e despiques internos'],
    ['ranking', 'Ranking interno', 'Semanal, só entre membros'],
    ['loja', 'Loja do grupo', 'Camisolas e equipamento'],
    ['patrocinios', 'Patrocínios', 'Marcas que apoiam o grupo'],
    ['seguro', 'Seguro de prova', 'Parceiro · por inscrição'],
  ];
  return (
    <Screen back eyebrow="Módulos" title="Módulos" footer={d?.podeEditar ? <Btn label="Guardar" onPress={save.run} /> : undefined}>
      <P>Liga só o que o grupo usa. O que desligas sai do perfil e do menu dos membros.</P>
      {items.map(([k, t, s]) => (
        <Toggle key={k} title={t} sub={s} value={!!v[k]} disabled={!d?.podeEditar} onChange={(x) => setM({ ...v, [k]: x })} />
      ))}
    </Screen>
  );
}

/* ═════════════ GR8 · Regulamento ═════════════ */
export function RegulamentoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/regulamento`);
  const [edit, setEdit] = useState<{ t: string; s: string }[] | null>(null);
  const accept = useAction(async () => q.setData(await api(`/grupos/${id}/regulamento/aceitar`, { method: 'POST' })));
  const save = useAction(async () => {
    q.setData(await api(`/grupos/${id}/regulamento`, { method: 'PUT', body: { regras: edit } }));
    setEdit(null);
  });
  const d = q.data;
  if (!d) return <Screen back eyebrow="Regulamento" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const behind = d.aceite < d.versao;
  if (edit)
    return (
      <Screen back eyebrow={`Versão ${d.versao + 1}`} title="Editar" footer={<Two><Btn2 label="+ Regra" onPress={() => setEdit([...edit, { t: '', s: '' }])} /><Btn label="Publicar" onPress={save.run} /></Two>}>
        {edit.map((r, i) => (
          <Card key={i}>
            <Input label={`${i + 1} · título`} value={r.t} onChangeText={(t) => setEdit(edit.map((x, j) => (j === i ? { ...x, t } : x)))} />
            <Input label="Regra" value={r.s} onChangeText={(s) => setEdit(edit.map((x, j) => (j === i ? { ...x, s } : x)))} multiline />
          </Card>
        ))}
        {save.error ? <Note tone="r">{save.error}</Note> : null}
      </Screen>
    );
  return (
    <Screen back eyebrow={`versão ${d.versao}${d.actualizado ? ` · ${dayMonth(d.actualizado)}` : ''}`} title="Regulamento" footer={behind ? <Btn label={`Aceitar versão ${d.versao}`} onPress={accept.run} /> : d.podeEditar ? <Btn2 label="Editar" onPress={() => setEdit(d.regras.length ? d.regras : [{ t: 'Pontualidade', s: '' }])} /> : undefined}>
      {d.regras.map((r: any, i: number) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
          <Txt style={[T.bodyStrong, { color: d.mudaram.includes(i + 1) && behind ? C.accent : C.ink, width: 18 }]}>{String(i + 1)}</Txt>
          <View style={{ flex: 1 }}>
            <Txt style={T.bodyStrong}>{r.t}</Txt>
            <P>{r.s}</P>
          </View>
        </View>
      ))}
      {!d.regras.length ? <P>Este grupo ainda não tem regulamento.</P> : null}
      {behind && d.aceite ? <Note tone="a">{`Aceitaste a versão ${d.aceite}. A versão ${d.versao} muda ${d.mudaram.length === 1 ? 'a regra' : 'as regras'} ${d.mudaram.join(' e ')}.`}</Note> : null}
    </Screen>
  );
}

/* ═════════════ RP3 · Denúncias do grupo ═════════════ */
export function DenunciasScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/denuncias`);
  const [tab, setTab] = useState(0);
  const [pick, setPick] = useState<Record<string, string>>({});
  const decide = useAction(async (rid: string, accao: string) => q.setData(await api(`/denuncias/${rid}/decisao`, { method: 'POST', body: { accao } })));
  const d = q.data;
  const list = d ? (tab ? d.resolvidas : d.abertas) : [];
  const acts: [string, string, string][] = [
    ['apagar', 'Apagar e avisar', 'Fica registado no histórico'],
    ['suspender', 'Suspender 7 dias', 'Sai do chat e dos treinos'],
    ['remover', 'Remover do grupo', 'Pode pedir de novo em 30 dias'],
    ['arquivar', 'Arquivar', 'Não há violação'],
  ];
  return (
    <Screen back eyebrow="Denúncias" title="Denúncias">
      <Seg options={[`Abertas ${d?.abertas.length ?? ''}`, `Resolvidas ${d?.resolvidas.length ?? ''}`]} value={tab} onChange={setTab} />
      {q.error ? <Problem error={q.error} /> : null}
      {list.map((r: any) => (
        <Card key={r.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{`${r.tipo === 'mensagem' ? 'Mensagem no chat' : r.tipo} · ${r.em ? dayMonth(r.em) : ''}`}</Lab>
            <St t={r.motivo} tone="r" />
          </View>
          {r.atleta ? <Person first name={r.atleta.nome} color={r.atleta.cor} sub={`“${r.texto}”`} /> : null}
          <P>{`Denunciada por ${r.denuncias} · ${r.ocorrencia}.ª ocorrência${r.accao ? ` · ${r.accao}` : ''}`}</P>
          {!tab ? (
            <>
              {acts.map(([k, t, s]) => (
                <Choice key={k} t={t} s={s} on={(pick[r.id] ?? 'apagar') === k} onPress={() => setPick({ ...pick, [r.id]: k })} />
              ))}
              <Btn label="Aplicar" onPress={() => decide.run(r.id, pick[r.id] ?? 'apagar')} />
            </>
          ) : null}
        </Card>
      ))}
      {d && !list.length ? <P>Nada aqui.</P> : null}
      <Note>Batota e fraude vão também para a equipa MUNTU RUN, que pode suspender a conta.</Note>
    </Screen>
  );
}

/* ═════════════ FU3 · Criar grupo (Identidade) · FU3B Treinos e entrada · FU3C Convites ═════════════ */
export function CriarGrupoScreen() {
  const { conta } = useLocalSearchParams<{ conta?: string }>();
  const here = useHere();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<any>({ nome: '', modalidade: 'corrida', cidade: 'Luanda', base: '', niveis: ['iniciante', 'intermedio', 'avancado'], descricao: '', horarios: [{ dia: 'Ter', hora: '06:00', local: '', treino: 'Rodagem Z2' }], ritmos: [{ nome: 'A', de: '4:45', ate: '5:15' }, { nome: 'B', de: '5:15', ate: '6:00' }, { nome: 'C', de: '6:00', ate: '7:00' }], entrada: 'aprovacao', limite: '150', idade: 16, quota: '0', gratis: 2, termo: true });
  const [g, setG] = useState<any>(null);
  const [inv, setInv] = useState<string[]>([]);
  const set = (p: any) => setF({ ...f, ...p });
  const create = useAction(async () => {
    const r = await api<any>('/grupos', { method: 'POST', body: { nome: f.nome.trim(), tipos: [f.modalidade], entrada: f.entrada } });
    const slug = f.nome.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
    const body: any = { modalidade: f.modalidade, cidade: f.cidade, base: f.base, niveis: f.niveis, descricao: f.descricao, horarios: f.horarios.filter((h: any) => h.local), gruposRitmo: f.ritmos, limite: Number(f.limite) || null, idadeMinima: f.idade, quotaKz: Number(f.quota) || 0, semanasGratis: f.gratis, termo: f.termo, link: slug.length >= 3 ? slug : undefined };
    if (here) Object.assign(body, { lat: here.latitude, lng: here.longitude });
    const page = await api<any>(`/grupos/${r.id}`, { method: 'PATCH', body }).catch(() => api<any>(`/grupos/${r.id}`, { method: 'PATCH', body: { ...body, link: undefined } }));
    if (Number(f.quota) > 0) await api(`/grupos/${r.id}/cobrancas`, { method: 'POST', body: { tipo: 'quota', valorKz: Number(f.quota), semanasGratis: f.gratis } }).catch(() => {});
    setG(page);
    setStep(2);
  });
  const finish = useAction(async () => {
    if (!g) return;
    if (inv.length) await api(`/grupos/${g.id}/convidar`, { method: 'POST', body: { atletas: inv } });
    if (conta === '1') {
      if (router.canGoBack()) router.back();
      else router.replace('/conta/jogos');
    } else router.replace(`/grupo?id=${g.id}`);
  });
  const toggle = (arr: string[], k: string) => (arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k]);
  return (
    <Screen
      back={step === 1 ? () => setStep(0) : true}
      eyebrow={`Novo grupo · ${step + 1} de 3`}
      title={['Identidade', 'Corridas', 'Convites'][step]}
      footer={step === 0 ? (
        <Btn label="Continuar · Corridas" disabled={f.nome.trim().length < 3} onPress={() => setStep(1)} />
      ) : step === 1 ? (
        <View style={{ gap: 6 }}>
          {create.error ? <Note tone="r">{create.error}</Note> : null}
          <Btn label={create.busy ? 'A criar…' : 'Continuar · Convites'} disabled={create.busy} onPress={create.run} />
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          {finish.error ? <Note tone="r">{finish.error}</Note> : null}
          <Btn label={finish.busy ? 'A enviar…' : conta === '1' ? 'Continuar' : 'Abrir o grupo'} disabled={finish.busy} onPress={finish.run} />
        </View>
      )}
    >
      <StepsBar steps={['Identidade', 'Corridas', 'Convites']} at={step} />
      {step === 0 ? (
        <>
          <Input label="Nome" value={f.nome} onChangeText={(t) => set({ nome: t })} placeholder="Corredores de Talatona" />
          <Lab>Tipo de corrida</Lab>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(SPORT).map(([k, t]) => (
              <Mini key={k} label={t} filled={f.modalidade === k} onPress={() => set({ modalidade: k })} />
            ))}
          </View>
          <Two>
            <Input label="Cidade" value={f.cidade} onChangeText={(t) => set({ cidade: t })} />
            <Input label="Ponto base" value={f.base} onChangeText={(t) => set({ base: t })} placeholder="Belas Shopping" />
          </Two>
          <Lab>Níveis aceites</Lab>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[['iniciante', 'Iniciante'], ['intermedio', 'Intermédio'], ['avancado', 'Avançado']].map(([k, t]) => (
              <Mini key={k} label={t!} filled={f.niveis.includes(k)} onPress={() => set({ niveis: toggle(f.niveis, k!) })} />
            ))}
          </View>
          <Input label="Descrição" value={f.descricao} onChangeText={(t) => set({ descricao: t })} placeholder="Corridas de madrugada para todos os ritmos." multiline />
        </>
      ) : null}
      {step === 1 ? (
        <>
          <Lab>Horários fixos</Lab>
          {f.horarios.map((h: any, i: number) => (
            <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
              {(['dia', 'hora', 'local', 'treino'] as const).map((k) => (
                <TextInput key={k} value={h[k]} placeholder={{ dia: 'Ter', hora: '06:00', local: 'Local', treino: 'Treino' }[k]} placeholderTextColor={C.faint} onChangeText={(t) => set({ horarios: f.horarios.map((x: any, j: number) => (j === i ? { ...x, [k]: t } : x)) })} style={{ flex: k === 'local' || k === 'treino' ? 2 : 1, height: 40, backgroundColor: C.sand, paddingHorizontal: 8, fontFamily: 'Outfit_400Regular', fontSize: 13, color: C.ink }} />
              ))}
            </View>
          ))}
          <Mini label="+ Adicionar" onPress={() => set({ horarios: [...f.horarios, { dia: 'Qui', hora: '06:00', local: '', treino: '' }] })} />
          <Lab>Grupos de ritmo</Lab>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {f.ritmos.map((r: any) => (
              <View key={r.nome} style={{ flex: 1, backgroundColor: C.sand, padding: 8 }}>
                <Txt style={T.bodyStrong}>{r.nome}</Txt>
                <Text style={T.small}>{`${r.de}–${r.ate}`}</Text>
              </View>
            ))}
          </View>
          <Lab>Entrada</Lab>
          <Seg options={['Pública', 'Com aprovação', 'Só convite']} value={['publica', 'aprovacao', 'convite'].indexOf(f.entrada)} onChange={(i) => set({ entrada: ['publica', 'aprovacao', 'convite'][i] })} />
          <Two>
            <Input label="Limite de membros" value={f.limite} onChangeText={(t) => set({ limite: t.replace(/\D/g, '') })} keyboardType="number-pad" />
            <Input label="Quota mensal (Kz)" value={f.quota} onChangeText={(t) => set({ quota: t.replace(/\D/g, '') })} keyboardType="number-pad" />
          </Two>
          <Summary rows={[['Idade mínima', `${f.idade} anos`], ['Semanas grátis', String(f.gratis)]]} />
          <Toggle title="Termo de responsabilidade" sub="Com contacto de emergência" value={f.termo} onChange={(v) => set({ termo: v })} />
        </>
      ) : null}
      {step === 2 && g ? (
        <>
          <Card>
            <Lab>Link do grupo</Lab>
            <Txt style={T.bodyStrong}>{g.link.replace(/^https?:\/\//, '')}</Txt>
            <Two>
              <Btn2 label="Copiar link" onPress={() => Clipboard.setStringAsync(g.link)} />
              <Btn2 label="Partilhar" onPress={() => shareText(`Entra no ${g.nome} no MUNTU RUN: ${g.link} · código ${g.codigoConvite}`)} />
            </Two>
          </Card>
          <Lab>Dos teus amigos</Lab>
          <InviteFollowers value={inv} onChange={setInv} />
        </>
      ) : null}
    </Screen>
  );
}
function InviteFollowers({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const list = useApi<any[]>('/atletas?q=');
  const items = (list.data ?? []).filter((a) => a.segues || a.segueTe).slice(0, 20);
  return (
    <View>
      {items.map((a, i) => (
        <Person key={a.id} first={i === 0} name={a.nome} color={a.cor} photo={a.foto} onPress={() => onChange(value.includes(a.id) ? value.filter((x) => x !== a.id) : [...value, a.id])} right={<Check on={value.includes(a.id)} onPress={() => onChange(value.includes(a.id) ? value.filter((x) => x !== a.id) : [...value, a.id])} />} />
      ))}
      {list.data && !items.length ? <P>Segue amigos para os convidar daqui. O link funciona para todos.</P> : null}
    </View>
  );
}

/* ═════════════ EX1 · Explorar grupos (EV6 · sem resultados) ═════════════ */
export function ExplorarScreen() {
  const here = useHere();
  const [qq, setQq] = useState('');
  const [mode, setMode] = useState(0);
  const [f, setF] = useState<number[]>([]);
  const [kmR, setKmR] = useState(10);
  const flags = { modalidade: [undefined, 'corrida', 'trail'][mode], madrugada: f.includes(0), gratis: f.includes(1) };
  const path = `/grupos/explorar?km=${kmR}${qq ? `&q=${encodeURIComponent(qq)}` : ''}${here ? `&lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : ''}${flags.modalidade ? `&modalidade=${flags.modalidade}` : ''}${flags.madrugada ? '&madrugada=1' : ''}${flags.gratis ? '&gratis=1' : ''}`;
  const q = useApi<any>(path);
  const list = (q.data?.lista ?? []).filter((g: any) => runningGroup(g.modalidade) && (!flags.modalidade || flags.modalidade === g.modalidade));
  return (
    <Screen back eyebrow="Comunidade" title="Grupos" footer={<Btn2 label="Criar grupo" href="/grupo-novo" />}>
      <TextInput value={qq} onChangeText={setQq} placeholder="Grupo ou cidade" placeholderTextColor={C.faint} style={{ height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }} />
      <Seg options={['Todos', SPORT.corrida!, SPORT.trail!]} value={mode} onChange={setMode} />
      <Chips multi options={['Madrugada', 'Grátis']} value={f} onChange={setF} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {list.map((g: any, i: number) => (
        <Up key={g.id} delay={Math.min(i * 40, 200)}>
          <Card href={`/grupo?id=${g.id}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt style={T.bodyStrong}>{g.nome}</Txt>
              <St t={g.eu === 'activo' ? 'Membro' : g.eu === 'pendente' ? 'Pedido' : g.entrada === 'publica' ? 'Aberto' : 'Aprovação'} tone={g.eu ? 'g' : 'm'} />
            </View>
            <P>{`${SPORT[g.modalidade]} · ${g.membros} membros${g.aKm != null ? ` · ${String(g.aKm).replace('.', ',')} km` : ''}${g.horarios ? ` · ${g.horarios}` : ''}`}</P>
            <Text style={[T.small, { color: C.muted }]}>{`${g.quotaKz ? `${kz(g.quotaKz)}/mês` : 'Grátis'} · ${g.ritmos}`}</Text>
          </Card>
        </Up>
      ))}
      {q.data && !list.length ? (
        <>
          <Empty title={`Nenhum grupo${flags.modalidade ? ` de ${flags.modalidade}` : ''} a menos de ${kmR} km`} sub="Ajusta os filtros ou cria um grupo na tua zona." />
          <Seg options={['10 km', '25 km', '50 km']} value={[10, 25, 50].indexOf(kmR)} onChange={(i) => setKmR([10, 25, 50][i]!)} />
          {q.data.maisLonge ? <Note>{`A ${q.data.maisLonge.km} km há 1 grupo: ${q.data.maisLonge.grupo}, ${q.data.maisLonge.membros} membros.`}</Note> : null}
        </>
      ) : null}
      {!q.data && !q.error ? <Loading /> : null}
    </Screen>
  );
}
