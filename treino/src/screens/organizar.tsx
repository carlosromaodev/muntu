import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { OrgPanel, validClock } from './organizer-ui';
import { GameCreationMap, GameRouteEditor } from './game-creation-map';
import { type Rota } from '../desenhar';
import { useHere } from './tabs';
import { usePlano } from '../sugestoes';
import { toLL } from '../lib/geo';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { Icon } from '../brand';
import { Bar, Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { ActionTiles, Bubble, Choice, RoomMapHead, VoiceCard, Composer, kz, Person, Summary } from '../kit';
import { PayFlow, useLeft } from '../pay';
import { api } from '../lib/api';
import { downloadFile } from '../lib/files';
import { useAction, useApi } from '../lib/query';
import { patchRoom, sendMessage, useMessages, useRoom, type RoomMember } from '../lib/rooms';
import { dayMonth, dur, first, hhmm, km, pace, weekday } from '../lib/fmt';
import { LUANDA } from '../lib/geo';

/* ═════════════ Organizar: lista, resumo, inscritos, dinheiro, partida, ao vivo, contestações e resultados ═════════════ */

const when = (s?: string | null) => (s ? `${weekday(s).slice(0, 3)} ${dayMonth(s)} · ${hhmm(s)}` : 'Sem data');
const GAME_LABEL: Record<string, string> = { corrida: 'Despique', percurso: 'Despique', sombra: 'Sombra', foge: 'Foge!', revezamento: 'Revezamento', 'despique-vivo': 'Revezamento', gvg: 'Grupo vs Grupo', 'corrida-grupo': 'Em grupo', evento: 'Evento' };
const TABS = ['Resumo', 'Inscritos', 'Dinheiro', 'Ao vivo'];
const TAB_ROUTE = ['/organizar/painel', '/organizar/inscritos', '/organizar/dinheiro', '/organizar/ao-vivo'];

function OrgTabs({ at, id }: { at: number; id: string }) {
  return <Seg options={TABS} value={at} onChange={(i) => i !== at && router.replace(`${TAB_ROUTE[i]}?id=${id}`)} />;
}
const openMonitor = (r: { id: string; tipo: string }) => (r.tipo === 'gvg' ? `/gvg/monitor?id=${r.id}` : r.tipo === 'despique-vivo' ? `/despique-vivo/estados?id=${r.id}` : `/organizar/painel?id=${r.id}`);

/* ═════════════ OR0 · A organizar ═════════════ */
export function OrganizarScreen() {
  const q = useApi<any>('/organizar');
  const [tab, setTab] = useState(0);
  const sections = [q.data?.activos, q.data?.rascunhos, q.data?.terminados].map((items) =>
    (items ?? []).filter((r: any) => Object.prototype.hasOwnProperty.call(TAG, r.tipo)),
  );
  const list = sections[tab] ?? [];
  return (
    <Screen back eyebrow="Competir" title="A organizar" footer={<Btn label="Criar desafio" href="/desafio" />}>
      <Seg options={[`Activos ${q.data ? sections[0].length : ''}`, `Rascunhos ${q.data ? sections[1].length : ''}`, 'Terminados']} value={tab} onChange={setTab} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {list.map((r: any, i: number) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          {/* Etiqueta do jogo na cor dele, estado à direita, nome e a linha de quando/quantos. */}
          <OrgPanel label={GAME_LABEL[r.jogo] ?? GAME_LABEL[r.tipo] ?? 'Desafio'} title={r.titulo} icon="flag" onPress={() => router.push(openMonitor(r) as never)}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ backgroundColor: (TAG[r.jogo] ?? TAG[r.tipo] ?? TAG.corrida!)[0], paddingHorizontal: 7, paddingVertical: 3 }}>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.26, textTransform: 'uppercase', color: (TAG[r.jogo] ?? TAG[r.tipo] ?? TAG.corrida!)[1] }}>{GAME_LABEL[r.jogo] ?? GAME_LABEL[r.tipo] ?? 'Desafio'}</Text>
              </View>
              {r.estado === 'a_decorrer' ? <St t="Ao vivo" tone="r" /> : r.pedidos ? <St t={`${r.pedidos} pedidos`} tone="a" /> : r.porPagar ? <St t={`${r.porPagar} por pagar`} tone="a" /> : r.ocorrencias ? <St t={`${r.ocorrencias} ocorrências`} tone="a" /> : null}
            </View>

            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>{`${when(r.comeca)} · ${r.inscritos}${r.vagas ? ` de ${r.vagas}` : ''} inscritos${r.porPagar ? ` · ${r.porPagar} por pagar` : ''}`}</Text>
          </OrgPanel>
        </Up>
      ))}
      {q.data && !list.length ? <Empty title={tab === 1 ? 'Sem rascunhos' : tab === 2 ? 'Ainda nada terminou' : 'Não organizas nenhum desafio'} sub="Os desafios que crias aparecem aqui, com inscritos, dinheiro e ao vivo." /> : null}
      {!q.data && !q.error ? <Loading /> : null}
      <P>O painel de quatro separadores (resumo, inscritos, dinheiro e ao vivo) é igual em todos os modos. Revezamento e Grupo vs Grupo abrem o monitor ao vivo próprio.</P>
    </Screen>
  );
}

/** Cor da etiqueta de cada jogo (fundo, letra), como no desenho. */
const TAG: Record<string, [string, string]> = { corrida: [C.accent, C.ink], percurso: [C.accent, C.ink], desafio: [C.accent, C.ink], sombra: [C.ink, C.paper], foge: [C.ink, C.paper], revezamento: ['#2f6f8f', C.paper], 'despique-vivo': ['#2f6f8f', C.paper], gvg: ['#4d8a5a', C.paper], 'corrida-grupo': [C.sand, C.ink], evento: [C.ink, C.paper] };

/* ═════════════ OR1 · Painel do organizador ═════════════ */
export function PainelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/painel`);
  const [msg, setMsg] = useState<string | null>(null);
  const p = q.data;
  if (!p) return <Screen back eyebrow="Painel" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const remind = async () => {
    const x = await api<any>(`/salas/${id}/lembrar`, { method: 'POST' }).catch(() => null);
    setMsg(x ? `Lembrete enviado a ${x.lembrados}.` : 'Não foi possível.');
  };
  return (
    <Screen back eyebrow={`${GAME_LABEL[p.jogo] ?? 'Desafio'} · ${when(p.comeca)}`} title={p.titulo} footer={<Btn label="Abrir sala de espera" href={`/organizar/partida?id=${id}`} />}>
      <OrgTabs at={0} id={id} />
      <Stats items={[[`${p.inscritos}${p.vagas ? `/${p.vagas}` : ''}`, 'Inscritos'], [String(p.pagaram), 'Pagaram'], [String(p.pedidos), 'Pedidos'], [kz(p.bolsa).replace(' Kz', ''), 'Bolsa Kz']]} />
      <OrgPanel label="PAINEL DA CORRIDA" title="Antes da partida" detail="Acompanha as confirmações e os requisitos antes de iniciar." icon="flag" />
      {p.percurso ? <Row first title="Percurso publicado" sub={`${p.percurso.distanciaM ? `${km(p.percurso.distanciaM, 1)} km · ` : ''}${p.percurso.pontos} pontos obrigatórios`} right={<St t="OK" tone="g" />} /> : null}
      <Row first={!p.percurso} title="Inscrições" sub={p.respostasAte ? `Fecham ${when(p.respostasAte)}` : 'Abertas'} right={<St t={p.estado === 'aberta' ? 'Abertas' : p.estado} tone="g" />} />
      {p.porPagar.length ? <Row title={`${p.porPagar.length} por pagar`} sub={`${p.porPagar.map((x: any) => first(x.nome)).join(' e ')} · vagas reservadas`} right={<Mini label="Lembrar" onPress={remind} />} /> : null}
      <Row title="Regulamento aceite" sub={`${p.regulamento.aceites} de ${p.regulamento.total} atletas`} right={p.regulamento.aceites < p.regulamento.total ? <St t={`Falta ${p.regulamento.total - p.regulamento.aceites}`} tone="a" /> : <St t="OK" tone="g" />} />
      {msg ? <Note tone={msg.includes("Não foi")?"r":"g"}>{msg}</Note> : null}
      <Summary rows={[['Taxa MUNTU RUN · 10%', `−${kz(p.taxa)}`], ['Cativo agora', kz(p.cativo)], ['Prémios', p.premios.join(' / ')]]} />
      {p.aviso ? <Note tone="a">{`Aviso fixado: ${p.aviso.texto}`}</Note> : null}
      {/* Atalhos (.acts): aprovar (com quantos pedidos), mensagem, adiar e cancelar a vermelho. */}
      <ActionTiles
        items={[
          { icon: 'community', t: 'Aprovar', href: `/organizar/inscritos?id=${id}`, badge: p.pedidos ? String(p.pedidos) : undefined },
          { icon: 'message', t: 'Mensagem', href: `/organizar/avisar?id=${id}` },
          ...(!p.adiada ? [{ icon: 'calendar' as const, t: 'Adiar', href: `/organizar/adiar?id=${id}` }] : []),
          { icon: 'close', t: 'Cancelar', href: `/organizar/cancelar?id=${id}`, tone: 'red' as const },
        ]}
      />
    </Screen>
  );
}

/* ═════════════ OR2 · Inscritos ═════════════ */
export function InscritosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/inscritos`);
  const room = useRoom(id);
  const [tab, setTab] = useState(0);
  const [acceptAll,setAcceptAll]=useState(false);
  const update=useAction(async(dados:Record<string,unknown>)=>{await patchRoom(id,{dados});room.reload();});
  const remind=useAction(async(atleta:string)=>{await api(`/salas/${id}/lembrar`,{method:"POST",body:{atletas:[atleta]}});});
  const bulk=useAction(async(ids:string[])=>{try{for(const atleta of ids)await api(`/salas/${id}/pedidos/${atleta}`,{method:"POST",body:{aceitar:true}});}finally{q.reload();setAcceptAll(false);}});
  const decide = useAction(async (atleta: string, aceitar: boolean) => {
    await api(`/salas/${id}/pedidos/${atleta}`, { method: 'POST', body: { aceitar } });
    q.reload();
  });
  const d = q.data;
  if (!d) return <Screen back eyebrow="Inscrições" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const list = [d.aEspera, d.aceites, d.recusados][tab] as any[];
  const auto = room.data?.dados.aceitarAuto;
  return (
    <Screen back eyebrow={`${room.data?.titulo ?? ''}${room.data?.dados.distanciaM ? ` · ${km(room.data.dados.distanciaM, 0)} km` : ''}`} title="Inscrições" footer={d.aEspera.length ? <Btn label={`Aceitar todos · ${d.aEspera.length}`} disabled={bulk.busy||decide.busy} onPress={()=>setAcceptAll(true)} /> : <Btn2 label="Dinheiro" href={`/organizar/dinheiro?id=${id}`} />}>
      <OrgTabs at={1} id={id} />
      {acceptAll?<OrgPanel tone="warn" title="Confirmar inscrições" detail={`Aceitar os ${d.aEspera.length} pedidos pendentes?`} icon="community"><Two><Btn2 label="Voltar" onPress={()=>setAcceptAll(false)}/><Btn label="Aceitar todos" disabled={bulk.busy} onPress={()=>bulk.run(d.aEspera.map((x:any)=>x.atletaId))}/></Two></OrgPanel>:null}
      {bulk.error||update.error||remind.error?<Note tone="r">{bulk.error||update.error||remind.error}</Note>:null}
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Lab>{`${d.aceites.length}${d.vagas ? ` de ${d.vagas}` : ''} vagas`}</Lab>
          <Lab>{`${d.aEspera.length} à espera`}</Lab>
        </View>
        <Bar pct={d.vagas ? (d.aceites.length / d.vagas) * 100 : 0} />
      </View>
      <Seg options={[`À espera ${d.aEspera.length}`, `Aceites ${d.aceites.length}`, `Recusados ${d.recusados.length}`]} value={tab} onChange={setTab} />
      {decide.error ? <Note tone="r">{decide.error}</Note> : null}
      {list.map((x, i) => (
        <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} photo={x.foto} sub={x.melhor10k ? `10 km em ${dur(x.melhor10k)}` : 'Sem marca de 10 km'} right={tab === 0 ? <View style={{ flexDirection: 'row', gap: 4 }}><Mini label="Não" onPress={() => decide.run(x.atletaId, false)} /><Mini label="Aceitar" filled onPress={() => decide.run(x.atletaId, true)} /></View> : undefined} />
      ))}
      {!list.length ? <P>Ninguém aqui.</P> : null}
      <View>
      <Toggle
        title="Aceitar automaticamente"
        sub="Quem já correu 10 km em menos de 65 min"
        value={!!auto}
        onChange={async (v) => {
          await update.run({aceitarAuto:v?{metrica:'10k',maxS:65*60}:null});
        }}
      />
      <Toggle
        title="Pedir bolsa ao aceitar"
        sub="A inscrição só fica feita com o pagamento"
        value={room.data?.dados.pagarAoAceitar !== false}
        onChange={async (v) => {
          await update.run({pagarAoAceitar:v});
        }}
      />
      </View>
      {d.porPagar.length ? (
        <>
          <Lab>Por pagar · sem pagamento até ao prazo, a vaga passa à lista de espera</Lab>
          {d.porPagar.map((x: any, i: number) => (
            <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} sub={`${x.pagarAte ? `Paga até ${hhmm(x.pagarAte)}` : 'Aceite'} · ${kz(d.entradaKz)}`} right={<Mini label="Lembrar" onPress={()=>!remind.busy&&remind.run(x.atletaId)} />} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

/* ═════════════ OR3 · Dinheiro ═════════════ */
export function DinheiroScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/dinheiro`);
  const room = useRoom(id);
  const ex=useAction(async()=>{await downloadFile(`/salas/${id}/dinheiro.csv`,"extracto-desafio.csv");});
  const d = q.data;
  if (!d) return <Screen back eyebrow="Dinheiro" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={room.data?.titulo ?? 'Dinheiro'} title="Dinheiro" footer={<Btn2 label="Exportar extracto" onPress={()=>!ex.busy&&ex.run()} />}>
      <OrgTabs at={2} id={id} />
      {ex.error?<Note tone="r">{ex.error}</Note>:null}
      <OrgPanel tone="ink" label="BOLSA PREVISTA" title={kz(d.bolsaPrevista)} icon="wallet" detail={`${d.inscritos} inscritos × ${kz(d.entradaKz)}`} />
      <Summary
        rows={[
          [`Pagas · ${d.pagas.n}`, `${kz(d.pagas.total)} · cativo`],
          [`Por pagar · ${d.porPagar.n}`, kz(d.porPagar.total)],
          ['Taxa MUNTU RUN · 10%', `−${kz(d.taxa)}`],
          ['Saem 24 h após publicar', `Se cancelar: ${String(d.seCancelar).replace(/ devolvido$/, ' devolvido')}`],
          ['A distribuir', kz(d.aDistribuir)],
        ]}
      />
      <Lab>Prémios</Lab>
      <View>
        {d.premios.map((x: any, i: number) => (
          <Row key={x.lugar} first={i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><Icon name="trophy" size={18} /></View>} title={`${x.lugar}.º lugar · ${x.pct}%`} sub={kz(x.valor)} />
        ))}
      </View>
      {d.movimentos.length ? (
        <>
          <Lab>Pagamentos</Lab>
          {d.movimentos.map((m: any, i: number) => (
            <Row key={i} first={i === 0} title={m.nome ?? '—'} sub={`${m.metodo ?? 'carteira'} · ${m.em ? `${dayMonth(m.em)} ${hhmm(m.em)}` : ''}`} right={<Txt style={T.bodyStrong}>{kz(m.montante)}</Txt>} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}

/* ═════════════ OR4 · Sala de espera e partida (OR4·P/X/R/C) ═════════════ */
export function PartidaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 4000);
  const msgs = useMessages(`sala:${id}`, 5000);
  const [payFor, setPayFor] = useState<RoomMember | null>(null);
  const [all, setAll] = useState(false);
  const r = q.data;
  const left = useLeft(r?.comeca);
  const [confirmStart,setConfirmStart]=useState(false);
  const start=useAction(async()=>{await patchRoom(id,{estado:"a_decorrer",dados:{partidaEm:new Date().toISOString()}});router.replace(`/organizar/ao-vivo?id=${id}`);});
  const postpone=useAction(async()=>{if(!r?.comeca)return;await patchRoom(id,{comeca:new Date(new Date(r.comeca).getTime()+600000).toISOString()});q.reload();await sendMessage(`sala:${id}`,{tipo:"sistema",texto:"A partida passa 10 min para mais tarde."});});
  const remind=useAction(async(atleta:string)=>{await api(`/salas/${id}/lembrar`,{method:"POST",body:{atletas:[atleta]}});});
  if (!r) return <Screen back eyebrow="Partida" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const fee = r.dados.entradaKz ?? 0;
  const list = r.membros.filter((m) => !['recusado', 'saiu', 'pedido'].includes(m.estado));
  const paid = list.filter((m) => ['pago', 'pronto'].includes(m.estado));
  const shown = all ? list : list.slice(0, 3);
  const lastMsg = [...(msgs.data ?? [])].reverse().find((x: any) => x.tipo !== 'sistema') as any;
  const route = ((r.dados.percurso ?? []) as [number, number][]).map(([latitude, longitude]) => ({ latitude, longitude }));
  return (
    <GameCreationMap back title="Sala de partida" eyebrow={`${r.titulo} · ${left ?? 'Sem data'}`} map={{center:r.dados.local?{latitude:r.dados.local.lat,longitude:r.dados.local.lng}:route[0]??LUANDA,route:route.length?route:undefined,start:route[0],fit:route.length?route:undefined}} footer={<Two ratio={[1,1.3]}><Btn2 label={postpone.busy?'A adiar…':'Adiar 10 min'} onPress={()=>!postpone.busy&&r.gerir&&r.comeca&&postpone.run()}/><Btn label={start.busy?'A iniciar…':confirmStart?'Confirmar partida':'Dar partida'} disabled={start.busy||!r.gerir||['a_decorrer','terminada','cancelada'].includes(r.estado)} onPress={()=>confirmStart?start.run():setConfirmStart(true)}/></Two>}>
      {start.error||postpone.error||remind.error?<Note tone="r">{start.error||postpone.error||remind.error}</Note>:null}
      {confirmStart?<Note tone="a">Confirma quando a prova estiver pronta para começar.</Note>:null}
      <View style={{ paddingVertical: 8, gap: 14 }}>
      <Lab>{`${r.titulo} · ${list.length} inscritos · ${r.dados.onde === 'distancia' ? 'à distância' : 'presencial'}`}</Lab>
      <VoiceCard msg={lastMsg} connected={list.filter((m) => m.dados.voz).length} href={`/sala-chat?id=${id}`} />
      {fee ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{`Pagamentos · ${paid.length} de ${list.length}`}</Lab>
            <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13 }}>{`${kz(paid.length * fee).replace(' Kz', '')} / ${kz(list.length * fee)}`}</Txt>
          </View>
          <Bar pct={(paid.length / Math.max(1, list.length)) * 100} />
        </View>
      ) : null}
      <View>
      {shown.map((m, i) => {
        const ok = ['pago', 'pronto'].includes(m.estado);
        return (
          <Person
            key={m.atletaId}
            first={i === 0}
            name={m.nome}
            color={m.cor}
            photo={m.foto}
            me={m.eu}
            sub={`${m.dados.checkin ? 'Check-in' : m.dados.aM ? `A ${m.dados.aM >= 1000 ? `${km(m.dados.aM, 1)} km` : `${m.dados.aM} m`}` : 'Por chegar'}${fee ? (ok ? ` · pagou${m.dados.pagoEm ? ` ${hhmm(m.dados.pagoEm)}` : ''}` : ' · por pagar') : ''}`}
            status={fee && ok ? 'Pago' : undefined}
            tone="g"
            right={fee && !ok ? <View style={{ flexDirection: 'row', gap: 4 }}><Mini label="Lembrar" onPress={()=>!remind.busy&&remind.run(m.atletaId)} /><Mini label="Pagar por" filled onPress={() => setPayFor(m)} /></View> : undefined}
          />
        );
      })}
      </View>
      {list.length > 3 && !all ? <View style={{ alignSelf: 'flex-start' }}><Mini label={`Ver os ${list.length} inscritos ›`} onPress={() => setAll(true)} /></View> : null}
      {(msgs.data ?? []).slice(-1).map((m: any) => (
        <Bubble key={m.id} m={m} />
      ))}
      <Composer onSend={async (t) => (await sendMessage(`sala:${id}`, { texto: t }), msgs.reload())} placeholder="Escrever na sala" />
      </View>
      <PayFlow open={!!payFor} target={payFor ? { para: 'sala', alvo: id, extra: { por: [payFor.atletaId] } } : null} titulo={payFor ? `Pagar por ${first(payFor.nome)}` : ''} onClose={() => setPayFor(null)} onPaid={() => q.reload()} note={payFor ? `Pagas a entrada de ${first(payFor.nome)}. Fica registado no histórico de pagamentos.` : undefined} />
    </GameCreationMap>
  );
}

/* ═════════════ OR5 · Ao vivo e ocorrências ═════════════ */
export function OrgAoVivoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/ocorrencias`);
  const room = useRoom(id, 6000);
  const decide = useAction(async (oid: string, decisao: 'mantida' | 'reposta' | 'retirada') => {
    await api(`/salas/${id}/ocorrencias/${oid}`, { method: 'POST', body: { decisao } });
    q.reload();
  });
  const d = q.data;
  const open = (d?.ocorrencias ?? []).filter((x: any) => x.estado === 'aberta');
  return (
    <Screen back eyebrow={`${room.data?.titulo ?? ''} · ${room.data?.estado === 'a_decorrer' ? 'a decorrer' : room.data?.estado ?? ''}`} title="Ao vivo" footer={<Two><Btn2 label="Avisar todos" href={`/organizar/avisar?id=${id}`} /><Btn label="Ver resultados" href={`/organizar/resultados?id=${id}`} /></Two>}>
      <OrgTabs at={3} id={id} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {d ? (
        <Stats items={[[String(d.aCorrer), 'A correr'], [String(d.terminaram), d.terminaram === 1 ? 'Terminou' : 'Terminaram'], [String(open.length + d.contestacoes.length), 'Ocorrências']]} />
      ) : (
        <Loading />
      )}
      {decide.error?<Note tone="r">{decide.error}</Note>:null}
      <OrgPanel label="REVISÃO DA PROVA" title="Ocorrências" detail="Verifica os registos antes de validar o resultado final." icon="shield" />
      {(d?.ocorrencias ?? []).map((x: any, i: number) => (
        <Card key={x.id} tone={x.estado === 'aberta' ? 'sand' : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt style={T.bodyStrong}>{`${first(x.nome)} · ${x.tipo === 'ritmo' ? 'troço rápido' : x.tipo === 'sem_gps' ? 'sem GPS' : x.tipo === 'desvio' ? 'desvio' : 'ponto falhado'}`}</Txt>
            <St t={x.estado === 'aberta' ? 'Rever' : x.estado} tone={x.estado === 'aberta' ? 'a' : 'm'} />
          </View>
          <P>{`${x.km != null ? `Km ${String(x.km).replace('.', ',')} · ` : ''}${x.detalhe}${x.penalizacaoS ? ` · +${x.penalizacaoS} s` : ''}`}</P>
          {x.estado === 'aberta' ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Mini label="Manter" filled onPress={() => decide.run(x.id, 'mantida')} />
              <Mini label={x.penalizacaoS ? 'Retirar' : 'Repor'} onPress={() => decide.run(x.id, x.penalizacaoS ? 'retirada' : 'reposta')} />
            </View>
          ) : null}
        </Card>
      ))}
      {(d?.contestacoes ?? []).map((c: any) => (
        <Row key={c.id} title={`${first(c.de.nome)} · contestação`} sub={`${c.texto || c.motivo}${c.km ? ` · km ${c.km}` : ''}`} right={<St t={c.estado === 'fiscal' ? 'Fiscal' : 'Aberta'} tone="r" />} href={`/organizar/contestacao?id=${c.id}`} />
      ))}
      {d && !d.ocorrencias.length && !d.contestacoes.length ? <P>Sem ocorrências. Os troços rápidos e os pontos falhados aparecem aqui quando cada atleta termina.</P> : null}
      <Note>Os resultados ficam provisórios até resolveres as ocorrências. O prémio sai 24 h depois.</Note>
    </Screen>
  );
}

/* ═════════════ OR6 · Decidir contestação ═════════════ */
export function ContestacaoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/contestacoes/${id}`);
  const [dec, setDec] = useState<'rejeitar' | 'penalizar' | 'desclassificar' | 'fiscal' | null>(null);
  const [why,setWhy]=useState('');
  const [confirm,setConfirm]=useState(false);
  const send = useAction(async () => {
    await api(`/contestacoes/${id}/decisao`, { method: 'POST', body: { decisao: dec ?? q.data?.sugestao, motivo: why.trim() || 'Decidido pelo organizador.' } });
    router.back();
  });
  const d = q.data;
  if (!d) return <Screen back eyebrow="Contestação" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const pick = dec ?? d.sugestao;
  return (
    <Screen back eyebrow={`${first(d.de.nome)} contesta${d.km ? ` · km ${d.km}` : ''}`} title="Contestação" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy?'A decidir…':confirm?'Confirmar decisão':'Rever decisão'} disabled={send.busy || d.estado !== 'aberta'||!pick||why.trim().length<3} onPress={()=>confirm?send.run():setConfirm(true)} /></View>}>
      <P>{d.texto || `${first(d.de.nome)} contesta o resultado${d.contra ? ` de ${first(d.contra.nome)}` : ''}.`}</P>
      <Lab>O que o GPS mostra</Lab>
      {d.provas.length ? <Summary rows={d.provas.map((p: any) => [p.titulo, `${p.valor}${p.ok ? ' · OK' : ''}`] as [string, string])} /> : <P>Sem traçado GPS para comparar.</P>}
      <Row title="Fiscal MUNTU RUN sugere" sub={d.sugestao === 'rejeitar' ? 'Rejeitar' : 'Penalizar'} left={<Icon name="shield" />} />
      <Lab>Decisão</Lab>
      {[
        ['rejeitar', 'Rejeitar', 'Resultado mantém-se'],
        ['penalizar', 'Penalizar', `+30 s${d.contra ? ` a ${first(d.contra.nome)}` : ''}`],
        ['desclassificar', 'Desclassificar', `${d.contra ? first(d.contra.nome) : 'O atleta'} sai da classificação`],
        ['fiscal', 'Pedir fiscal', 'Decide o MUNTU RUN em 48 h'],
      ].map(([k, t, s]) => (
        <Choice key={k} t={t!} s={s} on={pick === k} onPress={()=>{setDec(k as never);setConfirm(false);}} />
      ))}
      <Input label="Motivo para os dois" value={why} onChangeText={t=>{setWhy(t);setConfirm(false);}} placeholder="Passou no ponto dentro do limite." multiline />
      <Note>Os prémios ficam cativos até decidires. Os dois recebem a decisão e o motivo.</Note>
    </Screen>
  );
}

/* ═════════════ OR7 · Resultados provisórios ═════════════ */
export function OrgResultadosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/salas/${id}/resultados`);
  const [confirm,setConfirm]=useState(false);
  const pub = useAction(async () => {
    await api(`/salas/${id}/resultados/publicar`, { method: 'POST' });
    q.reload();
  });
  const d = q.data;
  if (!d) return <Screen back eyebrow="Resultados" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={`${d.titulo}${d.publicado ? ` · publicado ${hhmm(d.publicado)}` : ''}`} title="Resultados" footer={d.provisorio ? <Two><Btn2 label="Rever ocorrências" href={`/organizar/ao-vivo?id=${id}`} /><Btn label={pub.busy?'A publicar…':confirm?'Confirmar':'Rever publicação'} disabled={!d.podePublicar || pub.busy} onPress={()=>confirm?pub.run():setConfirm(true)} /></Two> : <Btn label="Partilhar" href={`/desafio/partilhar?id=${id}`} />}>
      <Note tone={d.podePublicar || !d.provisorio ? 'g' : 'a'}>{!d.provisorio ? 'Publicado. Os prémios estão cativos 24 h para contestações.' : d.podePublicar ? 'Ocorrências resolvidas. Pode ser publicado.' : `Resolve ${d.ocorrenciasAbertas} ocorrência${d.ocorrenciasAbertas === 1 ? '' : 's'} antes de publicar.`}</Note>
      {pub.error ? <Note tone="r">{pub.error}</Note> : null}
      {d.classificacao.map((x: any, i: number) => (
        <Person key={x.atletaId} first={i === 0} name={`${x.lugar ?? '—'} · ${x.nome}`} color={x.cor} photo={x.foto} sub={`${x.totalS != null ? dur(x.totalS) : `${km(x.distanciaM, 1)} km`}${x.ritmoSKm ? ` · ${pace(x.ritmoSKm)} /km` : ''}${x.penalizacaoS ? ` · +${x.penalizacaoS} s penalização` : ''}${x.estado !== 'valido' ? ` · ${x.estado}` : ''}`} right={<Txt style={T.bodyStrong}>{x.premio ? kz(x.premio) : '—'}</Txt>} />
      ))}
      <Summary rows={[['Terminaram', `${d.terminaram} de ${d.inscritos}`], ['Contestações', d.contestarAte ? `Até ${when(d.contestarAte)}` : 'Até 24 h depois de publicar'], ['Prémios saem', d.premiosSaem ? when(d.premiosSaem) : '24 h depois de publicar']]} />
    </Screen>
  );
}

/* ═════════════ OR8 · Avisar todos ═════════════ */
export function AvisarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useRoom(id);
  const [tipo, setTipo] = useState(0);
  const [texto, setTexto] = useState('');
  const [para, setPara] = useState(0);
  const [sms, setSms] = useState(false);
  const [fixar, setFixar] = useState(true);
  const r = room.data;
  const list = (r?.membros ?? []).filter((m) => !m.eu && !['recusado', 'saiu', 'pedido'].includes(m.estado));
  const counts = [list.length, list.filter((m) => ['aceite', 'inscrito', 'convidado'].includes(m.estado)).length, list.filter((m) => m.dados.checkin).length];
  const send = useAction(async () => {
    await api(`/salas/${id}/avisar`, { method: 'POST', body: { tipo: (['aviso', 'local', 'pausa', 'adiamento'] as const)[tipo], texto, para: (['todos', 'por_pagar', 'presentes'] as const)[para], sms, fixar } });
    router.back();
  });
  return (
    <Screen back eyebrow={r?.titulo ?? ''} title="Avisar todos" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : `Enviar a ${counts[para]}`} disabled={!r?.gerir||!counts[para]||texto.trim().length<3||send.busy} onPress={send.run} /></View>}>
      <OrgPanel label="MENSAGEM DE PROVA" title="Avisar participantes" detail="Escolhe os destinatários e canais de envio." icon="message" />
      {room.error?<Problem error={room.error} onRetry={room.reload}/>:null}
      <Lab>Tipo</Lab>
      <Chips options={['Aviso', 'Mudança de local', 'Pausa técnica', 'Adiamento']} value={[tipo]} onChange={(v) => setTipo(v[0] ?? 0)} />
      <Input label="Mensagem" value={texto} onChangeText={setTexto} placeholder="A partida passa para o parque de estacionamento do Miramar." multiline />
      <Lab>Para quem</Lab>
      <Seg options={[`Todos ${counts[0]}`, `Por pagar ${counts[1]}`, `Presentes ${counts[2]}`]} value={para} onChange={setPara} />
      <Toggle title="Notificação na app" value onChange={() => {}} disabled />
      <Toggle title="SMS" sub="Para quem não abre a app" value={sms} onChange={setSms} />
      <Toggle title="Fixar na página da corrida" sub="Até à partida" value={fixar} onChange={setFixar} />
      {tipo === 2 ? <Note>A pausa técnica pára o relógio de todos durante a prova.</Note> : null}
    </Screen>
  );
}

/* ═════════════ OR9 · Adiar ═════════════ */
export function AdiarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useRoom(id);
  const r = room.data;
  const [dia, setDia] = useState(1);
  const [confirm,setConfirm]=useState(false);
  const [hora, setHora] = useState(r?.comeca ? hhmm(r.comeca) : '07:00');
  useEffect(()=>{if(r?.comeca)setHora(hhmm(r.comeca));},[r?.comeca]);
  const [motivo, setMotivo] = useState(0);
  const reasons = ['Chuva', 'Segurança', 'Poucos inscritos', 'Outro'];
  const base = r?.comeca ? new Date(r.comeca) : new Date();
  const to = new Date(base.getTime() + dia * 86_400_000);
  const [h, m] = hora.split(':').map((x) => Number(x) || 0);
  to.setHours(h ?? 7, m ?? 0, 0, 0);
  const n = (r?.membros ?? []).filter((x) => !x.eu && !['recusado', 'saiu', 'pedido'].includes(x.estado)).length;
  const go = useAction(async () => {
    await api(`/salas/${id}/adiar`, { method: 'POST', body: { comeca: to.toISOString(), motivo: reasons[motivo] } });
    router.back();
  });
  return (
    <Screen back eyebrow={r?.titulo ?? ''} title="Adiar" footer={<View style={{ gap: 6 }}>{go.error ? <Note tone="r">{go.error}</Note> : null}<Btn label={go.busy?'A adiar…':confirm?'Confirmar adiamento':`Adiar para ${weekday(to).slice(0,3).toLowerCase()} ${hhmm(to)}`} disabled={!r?.gerir||!validClock(hora)||to.getTime()<=Date.now()||go.busy} onPress={()=>confirm?go.run():setConfirm(true)} /></View>}>
      {/* Nova data (toca para +1, +2 ou +7 dias) e hora lado a lado, como campos. */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Press onPress={() => {setDia(dia===1?2:dia===2?7:1);setConfirm(false);}} style={{ flex: 1, gap: 6 }}>
          <Lab>Nova data</Lab>
          <View style={{ minHeight: 36, justifyContent: 'center', borderBottomWidth: 1, borderColor: C.ink }}>
            <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 16 }}>{`${weekday(to).slice(0, 3)} ${dayMonth(to)}`}</Txt>
          </View>
        </Press>
        <View style={{ flex: 1 }}>
          <Input label="Hora" value={hora} onChangeText={t=>{setHora(t.replace(/[^\d:]/g,'').slice(0,5));setConfirm(false);}} />
        </View>
      </View>
      <Lab>Motivo</Lab>
      <Chips options={reasons} value={[motivo]} onChange={(v)=>{setMotivo(v[0]??0);setConfirm(false);}} />
      <OrgPanel label="ALTERAR CALENDÁRIO" title="O que acontece" detail="Os participantes recebem aviso com a nova data e condições." icon="calendar" />
      {!validClock(hora)?<Note tone="r">Usa uma hora válida (ex.: 07:30).</Note>:null}
      <Summary rows={[['Inscrições', `Mantêm-se · ${n}`], ['Quem não puder', 'Sai com devolução total'], ['Prazo para sair', `Até ${dayMonth(new Date(to.getTime() - 13 * 3600_000))} ${hhmm(new Date(to.getTime() - 13 * 3600_000))}`], ['Aviso', `Notificação e SMS aos ${n}`]]} />
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }}>Só podes adiar uma vez. Depois disso, só cancelar.</Text>
    </Screen>
  );
}

/* ═════════════ OR10 · Cancelar desafio ═════════════ */
export function CancelarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const room = useRoom(id);
  const money = useApi<any>(`/salas/${id}/dinheiro`);
  const [motivo, setMotivo] = useState(0);
  const [prio, setPrio] = useState(true);
  const [confirm,setConfirm]=useState(false);
  const reasons = ['Segurança', 'Poucos inscritos', 'Imprevisto', 'Outro'];
  const r = room.data;
  const n = (r?.membros ?? []).filter((x) => !x.eu && !['recusado', 'saiu'].includes(x.estado)).length;
  const late = r?.comeca ? new Date(r.comeca).getTime() - Date.now() < 2 * 3600_000 : false;
  const go = useAction(async () => {
    await api(`/salas/${id}/cancelar`, { method: 'POST', body: { motivo: reasons[motivo], prioridade: prio } });
    router.replace('/organizar');
  });
  const paid = money.data?.pagas ?? { n: 0, total: 0 };
  return (
    <Screen back eyebrow={r?.titulo ?? ''} title="Cancelar" footer={<View style={{ gap: 6 }}>{go.error ? <Note tone="r">{go.error}</Note> : null}<Btn danger label={go.busy?'A cancelar…':confirm?'Confirmar cancelamento':`Cancelar e devolver ${kz(paid.total)}`} disabled={!r?.gerir||!money.data||go.busy||['cancelada','terminada'].includes(r.estado)} onPress={()=>confirm?go.run():setConfirm(true)} /></View>}>
      <OrgPanel tone="warn" label="ACÇÃO IRREVERSÍVEL" title="Cancelar corrida" detail={`Isto não se desfaz. Os ${n} inscritos são avisados.`} icon="close" />
      {room.error||money.error?<Problem error={room.error||money.error}/>:null}
      {confirm?<Note tone="r">Confirma apenas se queres cancelar definitivamente e solicitar as devoluções.</Note>:null}
      <Lab>Motivo</Lab>
      <Chips options={reasons} value={[motivo]} onChange={(v)=>{setMotivo(v[0]??0);setConfirm(false);}} />
      <Lab>O dinheiro</Lab>
      <Summary rows={[[`Devolver a ${paid.n} atletas`, kz(paid.total)], ['Taxa MUNTU RUN', '0 Kz · não é cobrada'], [`Por pagar · ${money.data?.porPagar.n ?? 0}`, 'Inscrição anulada'], ['Chega à carteira', 'Até 48 h']]} />
      <Toggle title="Convidar para o próximo despique" sub="Ficam com prioridade na inscrição" value={prio} onChange={setPrio} />
      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: late ? C.warn : C.grey }}>Cancelar menos de 2 h antes da partida fica no teu histórico de organizador.</Text>
    </Screen>
  );
}

/** CR1 · Desenhar com lápis (o ecrã vive em src/desenhar.tsx). */
export function DesenharCorridaScreen(){
 const here=useHere(),[r,setR]=useState<Rota|null>(null), setPlano=usePlano(p=>p.setPlano);
 const save=useAction(async()=>{if(!r||r.pontos.length<2)return;await api('/percursos/guardados',{method:'POST',body:{nome:r.nome,distanciaM:Math.round(r.distanciaM),pontos:r.pontos}});setPlano({pontos:r.pontos.map(toLL),distanciaM:r.distanciaM,titulo:r.nome});router.push(`/percurso?sug=1&alvo=${Math.max(1,Math.round(r.distanciaM/1000))}`);});
 return <GameRouteEditor title="Desenhar percurso" eyebrow="NOVA CORRIDA" value={r} onChange={setR} center={here} footer={<Btn label={save.busy?'A guardar…':'Guardar percurso'} disabled={save.busy||!r||r.pontos.length<2} onPress={save.run}/>}>{save.error?<Note tone="r">{save.error}</Note>:null}<P>Marca a partida, os pontos obrigatórios e a chegada. Podes desfazer a última marca antes de guardar.</P></GameRouteEditor>;
}
