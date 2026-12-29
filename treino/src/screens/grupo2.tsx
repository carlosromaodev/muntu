import {integerKz,moneyError} from '../lib/ux-rules';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Bar, Btn, Btn2, Card, Chips, Empty, Face, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up } from '../ui';
import { ActionTiles, Check, Choice, InkHero, kz, Person, Progress, shareText, StepsBar, Summary } from '../kit';
import { methodLabel, PayFlow, PayMethods, useQuote, type PayMethod } from '../pay';
import { useHere } from './tabs';
import { api } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { downloadFile } from '../lib/files';
import { dayMonth, first, hhmm, initials, when } from '../lib/fmt';
import { useRooms } from '../lib/rooms';
import { GroupAction, GroupIdentity, GroupRowCard, GroupSection, Stat, GroupPanel, GroupMetric, GroupChoice, GroupToggle, GroupDetails, GROUP_ENTRY, GROUP_ROLE, groupText } from './group-design';
import { InviteEmpty, InviteRow, InviteSearch, InviteSection, InviteSelection, normalizeInviteName } from './game-invite-picker';
import { useSession } from '../lib/api';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {StatusIsland} from '../status-island';
import {usePaymentOverlay} from '../lib/payment-overlay';
import {DEMO_WORLD} from '../lib/demo-config';
import {GroupSocialHeader,GroupWall,GroupDock} from './group-community';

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
  const rooms = useRooms('corrida-grupo', id);
  const [tab,setTab]=useState(0);const ins=useSafeAreaInsets(),overlay=usePaymentOverlay(s=>s.active);
  const g = q.data;
  if (!g) return <Screen back eyebrow="Comunidade" title="Grupo">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  if (!runningGroup(g.modalidade)) return <GroupUnavailable />;
  const perms:string[] = g.eu?.permissoes ?? [], enabled = (key:string) => g.modulos?.[key] !== false;
  const quota = g.quota, schedules=Array.isArray(g.horarios)?g.horarios:[], rhythms=Array.isArray(g.gruposRitmo)?g.gruposRitmo:[];
  const upcoming=(rooms.data??[]).filter(r=>r.estado==='aberta'&&r.comeca&&Date.parse(r.comeca)>Date.now()-3600000).sort((a,b)=>Date.parse(a.comeca!)-Date.parse(b.comeca!))[0];
  // O endpoint de salas permite a qualquer membro activo organizar uma corrida do grupo.
  const canPlan=g.eu?.estado==='activo';
  return (
    <Screen bare flush scroll={false}>
      <View style={{flex:1,minHeight:0}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:12,paddingVertical:5}}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={()=>router.canGoBack()?router.back():router.replace('/comunidade?section=groups')} style={{width:42,height:42,borderRadius:22,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" size={22}/></View></Pressable>
          <View pointerEvents={overlay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={{opacity:overlay?0:1,flex:1,alignItems:'center'}}><StatusIsland label="Grupo" detail={DEMO_WORLD?'MUNTU · SIMULAÇÃO':g.privado?'COMUNIDADE PRIVADA':'MUNTU · COMUNIDADE'} icon="community" onPress={()=>router.push('/notificacoes')}/></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Sobre e gestão" onPress={()=>setTab(t=>t===0?1:0)} style={{width:42,height:42,borderRadius:22,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}}><Icon name={tab===0?'more':'list'} size={22}/></Pressable>
        </View>
        <ScrollView key={tab} keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:15,paddingTop:6,paddingBottom:12,gap:12}} style={{flex:1}} showsVerticalScrollIndicator={false}>
      <GroupSocialHeader g={g} member title description={tab===1}/>
      {tab===0?<GroupWall id={id} name={g.nome}/>:<>
      <GroupSection title="Próxima corrida" detail="A equipa em movimento">
        {upcoming?<View style={{borderRadius:21,backgroundColor:C.sand,padding:16,gap:9}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Icon name="calendar" color={C.earth} size={20}/><Text style={groupText(12,600,C.earth)}>{when(upcoming.comeca!)}</Text></View><Text style={groupText(20,500)}>{upcoming.titulo}</Text><Text style={groupText(13,400,C.muted)}>{[upcoming.dados?.distanciaM?`${(upcoming.dados.distanciaM/1000).toFixed(1)} km`:null,`${upcoming.participantes} participantes`].filter(Boolean).join(' · ')}</Text><Btn2 label="Ver corrida" href={`/corrida-grupo?id=${upcoming.id}`}/></View>:<GroupAction title={canPlan?'Marcar corrida':'Sem corrida agendada'} subtitle={canPlan?'Define data e percurso com a equipa':rooms.loading?'A sincronizar agenda…':'Consulta a agenda do grupo'} icon="run" href={canPlan?`/corrida-grupo?criar=1&grupo=${id}`:'/calendario'}/>}
        {upcoming&&canPlan?<GroupAction title="Marcar outra corrida" subtitle="Organiza uma sessão com a equipa" icon="run" href={`/corrida-grupo?criar=1&grupo=${id}`}/>:null}
        {rooms.error?<Problem error={rooms.error} onRetry={rooms.reload}/>:null}
      </GroupSection>
      <GroupSection title="A tua equipa" detail={`${g.membros??0} membros`}>
        <GroupAction title="Membros e funções" subtitle="Conhece a equipa e as funções de cada pessoa" icon="community" href={`/grupo-membros?id=${id}`} badge={g.pedidosPendentes}/>
        <GroupAction title="Convidar pessoas" subtitle="Partilha o convite, link e código do grupo" icon="link" href={`/grupo-convidar?id=${id}`}/>
        {enabled('sos')?<GroupAction title="Alerta ao grupo" subtitle="Avisa os colegas quando precisares de apoio" icon="warn" danger href={`/grupo-alerta?id=${id}`}/>:null}
      </GroupSection>
      {enabled('horarios')&&schedules.length>0?<GroupSection title="Horários fixos" action={{label:'Calendário',onPress:()=>router.push('/calendario')}}>{schedules.map((h:any,i:number)=><View key={i} style={{borderRadius:20,backgroundColor:C.paper,borderWidth:1,borderColor:C.line,padding:11,gap:12,flexDirection:'row',alignItems:'center'}}><View style={{width:67,minHeight:56,borderRadius:15,backgroundColor:C.sand,alignItems:'center',justifyContent:'center',gap:3}}><Text style={groupText(10,600,C.earth)}>{h.dia}</Text><Text style={groupText(16,500)}>{h.hora}</Text></View><View style={{flex:1,minWidth:0,gap:4}}><Text style={groupText(15,500)}>{h.local}</Text><Text style={groupText(12,400,C.muted)}>{h.treino}</Text></View></View>)}</GroupSection>:null}
      {enabled('ritmos')&&rhythms.length>0?<GroupSection title="Grupos de ritmo" detail={g.eu?.grupoRitmo?'O teu ritmo · '+g.eu.grupoRitmo:'Ajusta a corrida ao teu ritmo'}><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{rhythms.map((p:any)=><View key={p.nome} style={{flexGrow:1,flexBasis:'29%',minWidth:81,borderRadius:18,backgroundColor:g.eu?.grupoRitmo===p.nome?C.ink:C.sand,padding:12,gap:5}}><Text style={groupText(18,500,g.eu?.grupoRitmo===p.nome?C.paper:C.ink)}>{p.nome}</Text><Text style={groupText(12,400,g.eu?.grupoRitmo===p.nome?C.dkMuted:C.muted)}>{p.de}–{p.ate}/km</Text></View>)}</View></GroupSection>:null}
      {enabled('desafios')?<GroupSection title="Competir em equipa"><GroupAction title="Grupo vs Grupo" subtitle="Abre a competição de equipas" icon="flag" href="/gvg"/></GroupSection>:null}
      {(quota||enabled('caixaAberta')||perms.includes('caixa')||perms.includes('cobrar'))?<GroupSection title="Finanças do grupo">
        {quota?<GroupAction primary title={kz(quota.valorKz)+' por mês'} subtitle={quota.isento?`Isento · ${quota.isento}`:quota.emDia?`Quota paga até ${dm(quota.pagaAte)}`:'Quota em atraso'} badge={quota.emDia?'Em dia':undefined} icon="wallet" href={`/grupo-quota?id=${id}`}/>:null}
        {enabled('caixaAberta')||perms.includes('caixa')||perms.includes('cobrar')?<GroupAction title="Caixa e cobranças" subtitle="Consultar entradas, despesas e cobranças abertas" icon="bank" href={`/grupo-caixa?id=${id}`}/>:null}
      </GroupSection>:null}
      {(g.regulamento||perms.includes('gerir')||perms.includes('moderar'))?<GroupSection title="Organização">
        {g.regulamento?<GroupAction title="Regulamento" subtitle={`${g.regulamento.regras} regras${g.regulamento.actualizado?' · actualizado '+dayMonth(g.regulamento.actualizado):''}`} badge={g.regulamento.mudou?.length?'Novo':undefined} icon="book" href={`/grupo-regulamento?id=${id}`}/>:null}
        {perms.includes('gerir')?<GroupAction title="Funções e permissões" subtitle="Define o acesso de cada função" icon="shield" href={`/grupo-funcoes?id=${id}`}/>:null}
        {perms.includes('gerir')?<GroupAction title="Módulos" subtitle="Configura o que está disponível no grupo" icon="settings" href={`/grupo-modulos?id=${id}`}/>:null}
        {perms.includes('moderar')?<GroupAction title="Denúncias" subtitle="Mensagens e membros denunciados" icon="shield" href={`/grupo-denuncias?id=${id}`}/>:null}
      </GroupSection>:null}
      </>}
        </ScrollView>
        <View pointerEvents={overlay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={{opacity:overlay?0:1,paddingTop:5,paddingBottom:9}}><GroupDock id={id} unread={g.chatPorLer} tab={tab} onTab={setTab}/></View>
      </View>
    </Screen>
  );
}

/* ═════════════ FU4 · Pedido de entrada (convidado) ═════════════ */
export function PedidoEntrada({ id }: { id: string }) {
  const q=useApi<any>(`/grupos/${id}/pagina`);
  const [aceito,setAceito]=useState(false),[emNome,setEmNome]=useState(''),[emTel,setEmTel]=useState(''),[done,setDone]=useState<any>(null);
  const ask=useAction(async()=>setDone(await api(`/grupos/${id}/pedir`,{method:'POST',body:{aceitaRegulamento:aceito,emergencia:emNome.trim()&&emTel.trim()?{nome:emNome.trim(),telefone:emTel.trim()}:undefined}})));
  const g=q.data;
  if(!g)return <Screen back eyebrow="Comunidade" title="Grupo">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
  if(!runningGroup(g.modalidade))return <GroupUnavailable/>;
  if(g.eu?.estado==='activo')return <GrupoMembro id={id}/>;
  const pending=g.eu?.estado==='pendente'||done?.estado==='pendente',schedules=Array.isArray(g.horarios)?g.horarios:[],rhythms=Array.isArray(g.gruposRitmo)?g.gruposRitmo:[];
  return <Screen back eyebrow="Descobrir grupos" title={g.nome} footer={done?.estado==='activo'?<Btn label="Abrir o grupo" onPress={q.reload}/>:pending?<Btn2 label="Voltar" onPress={()=>router.canGoBack()?router.back():router.replace('/comunidade')}/>:<Two><Btn2 label="Agora não" onPress={()=>router.canGoBack()?router.back():router.replace('/comunidade')}/><Btn label={ask.busy?'A enviar…':g.entrada==='aprovacao'?'Pedir entrada':'Entrar'} disabled={ask.busy||g.entrada==='convite'||(!!g.regulamento?.regras&&!aceito)||(!!emNome.trim()!==!!emTel.trim())} onPress={ask.run}/></Two>}>
    <GroupSocialHeader g={g} member={false}/>
    <GroupSection title="Sobre a equipa"><View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><Stat label="Quota/mês" value={g.quota?kz(g.quota.valorKz):'Grátis'}/><Stat label="Ritmos /km" value={rhythms.length?`${rhythms[0].de}–${rhythms.at(-1).ate}`:'Todos'}/><Stat label="Idade mínima" value={g.idadeMinima?`${g.idadeMinima} anos`:'—'}/></View>
      {g.entrada==='aprovacao'?<Note>O pedido fica à espera de aprovação da equipa.</Note>:null}
      {g.quota?.semanasGratis?<Note>{`${g.quota.semanasGratis} semanas grátis. Depois ${kz(g.quota.valorKz)} por mês.`}</Note>:null}
    </GroupSection>
    {schedules.length>0?<GroupSection title="Horários">{schedules.map((h:any,i:number)=><View key={i} style={{borderRadius:18,padding:12,borderWidth:1,borderColor:C.line,flexDirection:'row',alignItems:'center',gap:12}}><View style={{width:65,borderRadius:14,padding:8,backgroundColor:C.sand,alignItems:'center'}}><Text style={groupText(11,600,C.earth)}>{h.dia}</Text><Text style={groupText(16,500)}>{h.hora}</Text></View><View style={{flex:1,minWidth:0,gap:4}}><Text style={groupText(15,500)}>{h.local}</Text><Text style={groupText(12,400,C.muted)}>{h.treino}</Text></View></View>)}</GroupSection>:null}
    {!pending&&done?.estado!=='activo'&&g.entrada!=='convite'?<>
      {g.regulamento?.regras?<GroupSection title="Antes de entrar"><GroupAction title="Ler regulamento" subtitle={`${g.regulamento.regras} regras`} icon="book" href={`/grupo-regulamento?id=${id}`}/><Toggle title="Aceito o regulamento" value={aceito} onChange={setAceito}/></GroupSection>:null}
      {g.termo?<GroupSection title="Contacto de emergência" detail="Utiliza o contacto já registado ou indica um novo."><Input label="Nome" value={emNome} onChangeText={setEmNome}/><Input label="Telemóvel" value={emTel} onChangeText={setEmTel} keyboardType="phone-pad"/></GroupSection>:null}
    </>:null}
    {pending?<Note tone="a">O teu pedido está à espera de aprovação.</Note>:g.entrada==='convite'?<Note tone="a">Este grupo é só por convite. Pede um código a quem o gere.</Note>:null}
    {ask.error?<Note tone="r">{ask.error}</Note>:null}
  </Screen>;
}

/* ═════════════ GR5 · Cobranças e caixa ═════════════ */
export function CaixaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/grupos/${id}/caixa`);
  const exportCsv=useAction(async()=>downloadFile(`/grupos/${id}/caixa/extracto.csv`,'caixa-grupo.csv'));
  const c = q.data;
  if (!c) return <Screen back eyebrow="Caixa" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={`Caixa · ${c.grupo}`} title="Caixa do grupo" footer={c.podeCobrar ? <Btn label="Nova cobrança" href={`/grupo-cobrar?id=${id}`} /> : <Btn label="A minha quota" href={`/grupo-quota?id=${id}`} />}>
      <GroupMetric title="Saldo da caixa" value={kz(c.saldo)} detail="Entradas, saídas e recebimentos" icon="bank"/>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap:'wrap' }}>
        {[
          [`+${kz(c.entrouMes).replace(' Kz', '')}`, 'Entrou este mês'],
          [`−${kz(c.saiuMes).replace(' Kz', '')}`, 'Saiu este mês'],
          [kz(c.porReceber).replace(' Kz', ''), 'Por receber'],
        ].map(([n, l]) => (
          <Stat key={l} label={l} value={n}/>
        ))}
      </View>
      <GroupSection title="Cobranças abertas" detail={`${c.cobrancas.length} cobrança(s)`}>
      {c.cobrancas.map((x: any, i: number) => (
        <Card key={x.id} style={{borderRadius:20,padding:15}} href={`/grupo-cobranca?id=${x.id}`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{{ quota: 'Quota mensal', inscricao: 'Inscrição', compra: 'Compra', meta: 'Meta' }[x.tipo as string]}</Lab>
            <Text style={T.small}>{x.pessoas}</Text>
          </View>
          <Txt style={T.bodyStrong}>{`${x.titulo}${x.valorKz && x.tipo !== 'meta' ? ` · ${kz(x.valorKz)}` : ''}`}</Txt>
          <Progress left={`${kz(x.pago)} de ${kz(x.alvo)}`} right={x.extra ?? x.sub} pct={(x.pago / Math.max(1, x.alvo)) * 100} />
        </Card>
      ))}
      {!c.cobrancas.length ? <Empty title="Sem cobranças abertas"/> : null}</GroupSection>
      {c.atraso.n ? <Row title={`${c.atraso.n} quotas em atraso`} sub={kz(c.atraso.valorKz)} href={`/grupo-membros?id=${id}&filtro=atraso`} right={c.podeCobrar ? <Mini label="Cobrar" filled href={`/grupo-membros?id=${id}&filtro=atraso`} /> : undefined} /> : null}
      <GroupAction title="Extrato da caixa" subtitle="Exportar movimentos em CSV" icon="download" disabled={exportCsv.busy} onPress={exportCsv.run}/>{exportCsv.error?<Problem error={exportCsv.error}/>:null}
    </Screen>
  );
}

/* ═════════════ GR4 · Cobrar: inscrição · GR4Q quota · GR4C compra · GR4M meta ═════════════ */
export function CobrarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tipo, setTipo] = useState(1);
  const people = useApi<any>(`/grupos/${id}/pessoas`);
  const n = people.data?.contagem.todos ?? 0;
  const caja = useApi<any>(`/grupos/${id}/pagina`);
  const canCharge=caja.data?.eu?.permissoes?.includes("cobrar")===true;
  const [f, setF] = useState<any>({ valorKz: 0, dia: 5, multaKz: 0, multaDia: 10, suspender: false, isCap: true, isEst: false, isLes: true, gratis: 2, prova: '', provaValor: 0, prazo: 10, so: 0, aceitar: ['carteira', 'express', 'referencia'], inscrever: false, lembretes: false, artigo: '', fornecedor: '', preco: 0, fecha: 14, tamanhos: ['S', 'M', 'L', 'XL'], minimo: 30, objectivo: '', metaKz: 0, ate: 60, contrib: 0, sugerida: 2000, nomes: true, comprov: true, seFalhar: 0 });
  const set=(p:any)=>setF((prev:any)=>({...prev,...p}));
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
  const valid=[f.valorKz>0,f.prova.trim().length>1&&f.provaValor>0&&f.aceitar.length>0,f.artigo.trim().length>1&&f.preco>0&&f.tamanhos.length>0&&f.minimo>0,f.objectivo.trim().length>1&&f.metaKz>0][tipo];
  const label = ['Activar quota mensal', `Enviar a ${n} membros`, 'Abrir encomenda', 'Lançar meta'][tipo]!;
  const methods: [string, string][] = [['express', 'Express'], ['referencia', 'Referência'], ['transferencia', 'Transferência'], ['numerario', 'Numerário']];
  return (
    <Screen back eyebrow="Nova cobrança" title="Cobrar" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : label} disabled={send.busy||!valid||!canCharge} onPress={send.run} /></View>}>
      <GroupMetric title="Organização financeira" value={['Quota','Inscrição','Compra','Meta'][tipo]!} detail={['Mensalidade recorrente','Inscrições numa prova','Encomendas coletivas','Objetivo em conjunto'][tipo]} icon="wallet"/>
      {caja.error?<Problem error={caja.error} onRetry={caja.reload}/>:null}
      {caja.data&&!canCharge?<Note tone="a">A tua função não permite criar cobranças neste grupo.</Note>:null}
      <GroupSection title="Tipo de cobrança"><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['Quota','Inscrição','Compra','Meta'].map((label,i)=><View key={label} style={{flexBasis:'47%',flexGrow:1}}><GroupChoice t={label} on={tipo===i} onPress={()=>setTipo(i)}/></View>)}</View></GroupSection>
      {tipo === 0 ? (
        <>
          <P>Recorrente. Cobra no mesmo dia todos os meses, com recibo automático.</P>
          <Input label="Valor (Kz)" validate={v=>moneyError(v,1)} value={f.valorKz?String(f.valorKz): ''} onChangeText={t=>set({valorKz:integerKz(t)??0})} keyboardType="number-pad" />
          <GroupDetails rows={[['Cobrar ao dia', `${f.dia} de cada mês`], ['Adiantar meses', 'Até 12 · 3 ou mais com desconto']]} />
          <GroupToggle title="Multa por atraso" sub={`${kz(f.multaKz)} depois do dia ${f.multaDia}`} value={f.multaKz > 0} onChange={(v) => set({ multaKz: v ? 500 : 0 })} />
          <GroupToggle title="Suspender após 30 dias" sub="Sai dos treinos até regularizar" value={f.suspender} onChange={(v) => set({ suspender: v })} />
          <Lab>Isenções</Lab>
          <GroupToggle title="Capitães" value={f.isCap} onChange={(v) => set({ isCap: v })} />
          <GroupToggle title="Estudantes −50%" value={f.isEst} onChange={(v) => set({ isEst: v })} />
          <GroupToggle title="Lesionados" value={f.isLes} onChange={(v) => set({ isLes: v })} />
          <GroupDetails rows={[['Semanas grátis a quem entra', String(f.gratis)], ['Previsão', `${kz(n * f.valorKz)} por mês`]]} />
        </>
      ) : null}
      {tipo === 1 ? (
        <>
          <P>Valor único para uma prova. Paga quem vai.</P>
          <Input label="Prova" value={f.prova} onChangeText={(t) => set({ prova: t })} placeholder="Meia Maratona de Luanda" />
          <Input label="Valor por pessoa (Kz)" validate={v=>moneyError(v,1)} value={f.provaValor?String(f.provaValor): ''} onChangeText={t=>set({provaValor:integerKz(t)??0})} keyboardType="number-pad" />
          <Lab>Prazo</Lab>
          <Seg options={['7 dias', '10 dias', '14 dias']} value={[7, 10, 14].indexOf(f.prazo)} onChange={(i) => set({ prazo: [7, 10, 14][i] })} />
          <Lab>Aceitar</Lab>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {methods.map(([k, t]) => (
              <Mini key={k} label={t} filled={f.aceitar.includes(k)} onPress={() => set({ aceitar: f.aceitar.includes(k) ? f.aceitar.filter((x: string) => x !== k) : [...f.aceitar, k] })} />
            ))}
          </View>
          <GroupToggle title="Inscrever ao pagar" sub="O MUNTU RUN envia nome, BI e tamanho à organização" value={f.inscrever} onChange={(v) => set({ inscrever: v })} />
          <GroupToggle title="Lembretes por SMS" sub="2 dias antes e no dia do prazo" value={f.lembretes} onChange={(v) => set({ lembretes: v })} />
          <GroupDetails rows={[[`${n} × ${kz(f.provaValor)}`, kz(total)], ['Taxa 1,5%', `${kz(Math.round(total * 0.015))}, paga pelo grupo`]]} />
        </>
      ) : null}
      {tipo === 2 ? (
        <>
          <P>Encomenda colectiva. Cada um escolhe e paga a sua parte.</P>
          <Input label="Artigo" value={f.artigo} onChangeText={(t) => set({ artigo: t })} placeholder="Camisola oficial 2026" />
          <Input label="Fornecedor" value={f.fornecedor} onChangeText={(t) => set({ fornecedor: t })} placeholder="Kanzala Sport" />
          <Input label="Preço (Kz)" validate={v=>moneyError(v,1)} value={f.preco?String(f.preco): ''} onChangeText={t=>set({preco:integerKz(t)??0})} keyboardType="number-pad" />
          <Lab>Tamanhos</Lab>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {['S', 'M', 'L', 'XL', 'XXL'].map((s) => (
              <Mini key={s} label={s} filled={f.tamanhos.includes(s)} onPress={() => set({ tamanhos: f.tamanhos.includes(s) ? f.tamanhos.filter((x: string) => x !== s) : [...f.tamanhos, s] })} />
            ))}
          </View>
          <Input label="Mínimo de peças" value={String(f.minimo)} onChangeText={(t) => set({ minimo: Number(t.replace(/\D/g, '')) || 1 })} keyboardType="number-pad" />
          <GroupDetails rows={[['Se não chegar', 'Devolvemos a todos'], ['Pagar ao fornecedor', 'Na entrega · o dinheiro fica cativo até confirmares'], ['Entrega', 'Treino de sábado']]} />
        </>
      ) : null}
      {tipo === 3 ? (
        <>
          <P>Juntar dinheiro para algo do grupo. A meta e o progresso ficam visíveis.</P>
          <Input label="Objectivo" value={f.objectivo} onChangeText={(t) => set({ objectivo: t })} placeholder="Tenda e mesa de abastecimento" />
          <Input label="Meta (Kz)" validate={v=>moneyError(v,1)} value={f.metaKz?String(f.metaKz): ''} onChangeText={t=>set({metaKz:integerKz(t)??0})} keyboardType="number-pad" />
          <Lab>Contribuição</Lab>
          <Seg options={['Livre', 'Fixa', `Sugerida ${kz(f.sugerida).replace(' Kz', '')}`]} value={f.contrib} onChange={(i) => set({ contrib: i })} />
          <GroupToggle title="Mostrar quem contribuiu" sub="Nome e valor na página da meta" value={f.nomes} onChange={(v) => set({ nomes: v })} />
          <GroupToggle title="Comprovativo obrigatório" sub="A factura da compra fica na caixa" value={f.comprov} onChange={(v) => set({ comprov: v })} />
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
  const me=useSession(s=>s.userId);
  const [tab, setTab] = useState(0);
  const [confirmation,setConfirmation]=useState<{label:string;path:string;body?:unknown}|null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction(async (path: string, body?: unknown) => {
    const r = await api<any>(`/cobrancas/${id}/${path}`, { method: 'POST', body });
    if (r?.lembrados !== undefined) setMsg(`Lembrete enviado a ${r.lembrados}.`);
    else q.setData(r);
  });
  const c = q.data;
  const group=useApi<any>(c?.grupoId?`/grupos/${c.grupoId}/pagina`:null);
  const ask=(label:string,path:string,body?:unknown)=>setConfirmation({label,path,body});
  const confirmUi=confirmation?<GroupPanel><Text style={groupText(17,500)}>{confirmation.label}</Text><Text style={groupText(13,400,C.muted)}>Confirma antes de executar esta ação.</Text><Two><Btn2 label="Cancelar" onPress={()=>setConfirmation(null)}/><Btn label="Confirmar" disabled={act.busy} onPress={async()=>{await act.run(confirmation.path,confirmation.body);setConfirmation(null)}}/></Two></GroupPanel>:null;
  const feedback=<>{msg?<Note tone="g">{msg}</Note>:null}{act.error?<Note tone="r">{act.error}</Note>:null}{confirmUi}</>;
  if (!c) return <Screen back eyebrow="Cobrança" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const d = c.dados;
  const pct = (c.recebido / Math.max(1, c.alvo ?? c.recebido)) * 100;
  if (c.tipo === 'meta')
    return (
      <Screen back eyebrow={`Meta do grupo · até ${dm(d.ate)}`} title={c.titulo} footer={<Two><Btn2 label="Partilhar" onPress={() => shareText(`${c.grupo}: ${c.titulo} · ${kz(c.recebido)} de ${kz(c.alvo)}`)} /><Btn label="Contribuir" disabled={c.estado !== 'aberta'} href={`/grupo-contribuir?id=${id}`} /></Two>}>
        <GroupMetric title="Contribuições recebidas" value={kz(c.recebido)} detail={`de ${kz(c.alvo)} · ${c.contribuiram} contribuíram · faltam ${kz(c.falta)}`}/>
        <Bar pct={pct} />
        {d.descricao ? <P>{d.descricao}</P> : null}
        {d.orcamento?.length ? (
          <>
            <Lab>Orçamento</Lab>
            <GroupDetails rows={d.orcamento.map((o: any) => [`${o.t}${o.s ? ` · ${o.s}` : ''}`, kz(o.kz)] as [string, string])} />
          </>
        ) : null}
        <Lab>Últimas contribuições</Lab>
        {c.ultimas.map((u: any, i: number) => (
          <Person key={i} first={i === 0} name={u.nome} color={u.cor} sub={u.em ? dayMonth(u.em) : ''} right={<Txt style={T.bodyStrong}>{kz(u.valor)}</Txt>} />
        ))}
        {c.estado !== 'aberta' ? <Note tone="g">{d.atingida ? 'Meta atingida. O dinheiro entrou na caixa.' : 'Meta fechada.'}</Note> : null}
        {c.podeGerir && c.estado === 'aberta' ? <Btn2 label="Fechar meta" onPress={() => ask('Fechar meta','fechar')} /> : null}{feedback}
      </Screen>
    );
  if (c.tipo === 'compra') {
    const steps = ['aberta', 'fechada', 'producao', 'entrega', 'entregue'];
    const current=d.estadoCompra??'aberta';
    const supplier=group.data?.eu?.permissoes?.includes('pagarFornecedores');
    const next=current==='fechada'?'producao':current==='producao'?'entrega':current==='entrega'&&supplier?'entregue':null;
    return (
      <Screen back eyebrow={`Compra em grupo · ${kz(d.precoKz)}`} title={c.titulo} footer={c.estado==='aberta'&&current==='aberta'?(c.podeGerir?<Two><Btn2 label="Fechar encomenda" onPress={()=>ask('Fechar encomenda','fechar')}/><Btn label="Encomendar" href={`/grupo-contribuir?id=${id}`}/></Two>:<Btn label="Encomendar" href={`/grupo-contribuir?id=${id}`}/>):next&&c.estado==='aberta'&&c.podeGerir?<Btn label={next==='entregue'?'Confirmar entrega':next==='producao'?'Marcar em produção':'Marcar em entrega'} onPress={()=>ask(next==='entregue'?'Confirmar entrega e pagamento ao fornecedor':'Atualizar estado da encomenda','estado',{estado:next})}/>:undefined}>
        <GroupMetric title="Encomendas" value={`${c.pecas} peças`} detail={`${kz(c.recebido)} · ${d.fornecedor || 'fornecedor'} · fecha a ${dm(d.fecha)}`} icon="gift"/>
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
        <GroupDetails rows={[['Cativo até à entrega', kz(c.cativo)], ['Fornecedor recebe', 'Ao confirmares a entrega']]} />
        {c.lista.map((x: any, i: number) => (
          <Person key={`${x.atletaId}${i}`} first={i === 0} name={x.nome} color={x.cor} sub={x.tamanho ? `${x.tamanho} · pago ${x.em ? dayMonth(x.em) : ''}` : 'por pagar'} status={x.estado === 'pago' ? 'Pago' : undefined} tone="g" right={x.estado !== 'pago' && c.podeGerir ? <Mini label="Lembrar" onPress={() => act.run('lembrar')} /> : undefined} />
        ))}
        {feedback}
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
        <GroupDetails rows={[['Lembrete automático', 'Dias 8 e 15, por SMS'], ['Multa por atraso', d.multaKz ? `${kz(d.multaKz)} depois do dia ${d.multaDia}` : 'Sem multa']]} />
        {feedback}
      </Screen>
    );
  }
  const tabs = [c.lista, c.lista.filter((x: any) => ['falta', 'parcial'].includes(x.estado)), c.lista.filter((x: any) => ['pago', 'inscrito'].includes(x.estado))];
  return (
    <Screen back eyebrow={`Cobrança · inscrição · ${kz(d.valorKz)}`} title={c.titulo} footer={c.podeGerir && c.estado === 'aberta' ? <Two><Btn2 label={`Lembrar ${c.falta}`} onPress={() => act.run('lembrar')} /><Btn label="Fechar e inscrever" onPress={() => ask('Fechar cobrança','fechar')} /></Two> : c.estado==='aberta' && c.lista.find((x: any) => x.atletaId===me && ['falta','parcial'].includes(x.estado)) ? <Btn label="Pagar a minha" href={`/grupo-contribuir?id=${id}`} /> : undefined}>
      <GroupMetric title="Recebido" value={kz(c.recebido)} detail={`de ${kz(c.alvo)} · ${c.pagaram} de ${c.lista.length} pagaram · fecha ${dm(d.prazo)}`}/>
      <Bar pct={pct} />
      <Seg options={[`Todos ${c.lista.length}`, `Falta ${c.falta}`, `Pagaram ${c.pagaram}`]} value={tab} onChange={setTab} />
      {tabs[tab].map((x: any, i: number) => (
        <Person key={x.atletaId} first={i === 0} name={x.nome} color={x.cor} sub={x.estado === 'parcial' ? `Pagou ${kz(x.pago)} de ${kz(d.valorKz)}` : x.metodo ? `${x.metodo} · ${x.em ? dayMonth(x.em) : ''}${x.estado === 'inscrito' ? ' · enviada à prova' : ''}` : x.estado === 'devolvido' ? 'Desistiu · devolvido' : 'Por pagar'} status={{ pago: 'Pago', inscrito: 'Inscrita', parcial: 'Parcial', devolvido: 'Devolvido' }[x.estado as string]} tone={x.estado === 'parcial' ? 'a' : 'g'} right={c.podeGerir && ['pago', 'inscrito'].includes(x.estado) && c.estado === 'aberta' ? <Mini label="Devolver" onPress={() => ask(`Devolver a ${x.nome}`,`devolver/${x.atletaId}`)} /> : undefined} />
      ))}
      <GroupDetails rows={[['Taxa 1,5%', kz(c.taxaKz)], ['Enviadas à organização', String(c.enviadas)]]} />
      {feedback}

    </Screen>
  );
}

/* ═════════════ GR5N · Contribuir (meta), encomendar (compra) e pagar inscrição ═════════════ */
export function ContribuirScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const charge=useApi<any>(`/cobrancas/${id}`);
  const c=charge.data;
  const [v, setV] = useState(5000);
  const [size, setSize] = useState<string | null>(null);
  const [name, setName] = useState(true);
  const [m, setM] = useState<PayMethod>('carteira');
  const [open, setOpen] = useState(false);
  const extra = c?.tipo === 'meta' ? { valor: v, mostrarNome: name } : c?.tipo === 'compra' ? { tamanho: size, quantidade: 1 } : {};
  const { q, error:quoteError } = useQuote(c && (c.tipo !== 'compra' || size) ? { para: 'cobranca', alvo: id, extra } : null);
  if (!c) return <Screen back eyebrow="Contribuir" title="…">{charge.error?<Problem error={charge.error} onRetry={charge.reload}/>:<Loading/>}</Screen>;
  const amount = q?.montante ?? (c.tipo === 'meta' ? v : c.dados.precoKz ?? c.dados.valorKz);
  return (
    <Screen back eyebrow={`${c.grupo} · ${c.titulo}`} title={c.tipo === 'meta' ? 'Contribuir' : c.tipo === 'compra' ? 'Encomendar' : 'Pagar'} footer={<Btn label={`${c.tipo === 'meta' ? 'Contribuir' : 'Pagar'} ${kz(amount)} · ${methodLabel(m, q)}`} disabled={c.estado!=='aberta'||!q||!q.metodos.includes(m)||(c.tipo==='compra'&&!size)} onPress={() => setOpen(true)} />}>
      {c.tipo === 'meta' ? (
        <>
          <Lab>A tua parte</Lab>
          <GroupMetric title="Valor da contribuição" value={kz(v)} icon="gift"/>
          <View style={{ gap: 8 }}>
            {[2500, 5000, 10000].map((x) => (
              <GroupChoice key={x} t={kz(x).replace(' Kz', '')} on={v === x} onPress={() => setV(x)} />
            ))}
          </View>
          <GroupToggle title="Mostrar o meu nome" sub="Na lista de quem contribuiu" value={name} onChange={setName} />
        </>
      ) : null}
      {c.tipo === 'compra' ? (
        <>
          <Lab>Tamanho</Lab>
          <View style={{ flexWrap:'wrap',flexDirection:'row',gap:8 }}>
            {(c.dados.tamanhos ?? []).map((s: string) => (
              <GroupChoice key={s} t={s} on={size === s} onPress={() => setSize(s)} />
            ))}
          </View>
        </>
      ) : null}
      <Lab>Como pagar</Lab>
      {quoteError?<Problem error={quoteError}/>:null}<GroupPanel><PayMethods q={q} value={m} onChange={setM} /></GroupPanel>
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
  const { q, error:quoteError } = useQuote(d?.cobrancaId ? { para: 'cobranca', alvo: d.cobrancaId, extra: { meses: k } } : null);
  if (!d) return <Screen back eyebrow="A minha quota" title="…">{q0.error ? <Problem error={q0.error} onRetry={q0.reload} /> : <Loading />}</Screen>;
  if (!d.cobrancaId) return <Screen back eyebrow={g.data?.nome ?? ''} title="A minha quota"><Empty title="Este grupo não cobra quota" sub="Quando um admin activar a quota mensal, pagas aqui." /></Screen>;
  const o = d.opcoes.find((x: any) => x.meses === k)??d.opcoes[0];
  if (!o) return <Screen back title="A minha quota"><Empty title="Sem opções de pagamento"/></Screen>;
  return (
    <Screen back eyebrow={g.data?.nome ?? ''} title="A minha quota" footer={<Btn label={`Pagar ${kz(o.total)} · ${methodLabel(m, q)}`} disabled={!!d.isento||!q||!q.metodos.includes(m)||!d.opcoes.some((x:any)=>x.meses===k)} onPress={() => setOpen(true)} />}>
      <GroupMetric title="Quota mensal" value={kz(d.valorKz)} detail={d.isento?'Isento':d.emDia?'Em dia':'Em atraso'}/>
      <View style={{ flexDirection: 'row', gap: 8,flexWrap:'wrap' }}>
        {[
          [d.pagaAte ? dm(d.pagaAte) : '—', 'Paga até'],
          [dm(d.proxima), 'Próxima'],
        ].map(([n, l]) => (
          <Stat key={l} label={l} value={n}/>
        ))}
        <View style={{ flex: 1, padding: 10, justifyContent: 'center' }}>
          <St t={d.isento ? 'Isento' : d.emDia ? 'Em dia' : 'Em atraso'} tone={d.emDia || d.isento ? 'g' : 'r'} />
        </View>
      </View>
      <Lab>Adiantar meses</Lab>
      {d.opcoes.map((x: any) => (
        <GroupChoice key={x.meses} t={`${x.meses} ${x.meses === 1 ? 'mês' : 'meses'} · ${kz(x.total)}`} s={x.descontoPct ? `−${x.descontoPct}%` : undefined} on={k === x.meses} onPress={() => setK(x.meses)} />
      ))}
      <GroupDetails rows={[[`${k} × ${kz(d.valorKz)}`, kz(o.bruto)], ...(o.desconto ? [[`Desconto ${o.descontoPct}%`, `−${kz(o.desconto)}`] as [string, string]] : []), ['Total', kz(o.total)], ['Fica paga até', dm(o.ficaPagaAte)]]} />
      <Lab>Como pagar</Lab>
      {quoteError?<Problem error={quoteError}/>:null}<GroupPanel><PayMethods q={q} value={m} onChange={setM} /></GroupPanel>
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
 const p=useLocalSearchParams<{id:string;filtro?:string;tab?:string}>(),id=p.id;
 const filters=['todos','atraso','capitaes','novos','inactivos'];
 const [f,setF]=useState(Math.max(0,filters.indexOf(p.filtro??'todos'))),[tab,setTab]=useState(p.tab==='pedidos'?1:0),[qq,setQq]=useState('');
 const group=useApi<any>(`/grupos/${id}/pagina`),perms:string[]=group.data?.eu?.permissoes??[],canApprove=perms.includes('aprovar');
 const canSeeMoney=perms.includes('caixa')||perms.includes('cobrar');
 useEffect(()=>{if(group.data&&!canApprove&&tab===1)setTab(0);},[group.data,canApprove,tab]);
 const safeFilter=f===1&&!canSeeMoney?'todos':filters[f];
 const q=useApi<any>(`/grupos/${id}/pessoas?filtro=${safeFilter}&q=${encodeURIComponent(qq)}`);
 const pend=useApi<any[]>(tab===1&&canApprove?`/grupos/${id}/pedidos`:null);
 const decide=useAction(async(atleta:string,aprovar:boolean)=>{await api(`/grupos/${id}/pedidos/${atleta}/decisao`,{method:'POST',body:{aprovar}});pend.reload();q.reload();group.reload();});
 const d=q.data;
 const filterOptions=[['Todos',0],...(canSeeMoney?[[`Em atraso ${d?.contagem?.atraso??''}`,1]]:[]),[`Capitães ${d?.contagem?.capitaes??''}`,2],[`Novos ${d?.contagem?.novos??''}`,3],[`Inactivos ${d?.contagem?.inactivos??''}`,4]] as [string,number][];
 return <Screen back eyebrow={group.data?.nome??'Grupo'} title="Membros" footer={d?.podeCobrar&&safeFilter==='atraso'?<Btn label={`Cobrar atrasados · ${d.contagem.atraso}`} href={`/grupo-caixa?id=${id}`}/>:<Btn label="Convidar pessoas" href={`/grupo-convidar?id=${id}`}/>}>
  <View style={{flexDirection:'row',gap:8}}><Stat label="Membros" value={d?.contagem?.todos}/><Stat label="Capitães" value={d?.contagem?.capitaes}/>{canApprove?<Stat label="Pedidos" value={d?.contagem?.pedidos}/>:null}</View>
  <View style={{flexDirection:'row',gap:5,borderRadius:24,padding:4,backgroundColor:C.sand}}>
   {([['Membros',0],...(canApprove?[['Pedidos',1]]:[]),['Funções',2]] as [string,number][]).map(([label,i])=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:tab===i}} onPress={()=>i===2?router.push(`/grupo-funcoes?id=${id}`):setTab(i)} style={{flex:1,minHeight:44,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:tab===i?C.ink:'transparent'}}><Text style={groupText(13,500,tab===i?C.paper:C.ink)}>{label}</Text></Pressable>)}
  </View>
  {tab===1&&canApprove?<GroupSection title="Pedidos de entrada" detail="Revê cada pedido antes de aceitar">
    {pend.error?<Problem error={pend.error} onRetry={pend.reload}/>:null}
    {(pend.data??[]).map(x=><GroupRowCard key={x.atletaId} name={x.nome} photo={x.foto} color={x.cor} subtitle={x.pedidoEm?`Pediu ${dayMonth(x.pedidoEm)}`:'Pedido de entrada'} tail={<Two><Btn2 label="Recusar" onPress={()=>{if(!decide.busy)void decide.run(x.atletaId,false)}}/><Btn label="Aceitar" disabled={decide.busy} onPress={()=>decide.run(x.atletaId,true)}/></Two>}/>)}
    {pend.data&&!pend.data.length?<Empty title="Sem pedidos" sub="Novos pedidos de entrada aparecem aqui."/>:!pend.data&&!pend.error?<Loading/>:null}
    {decide.error?<Note tone="r">{decide.error}</Note>:null}
  </GroupSection>:<>
    <View style={{flexDirection:'row',alignItems:'center',gap:9,borderRadius:16,backgroundColor:C.sand,paddingHorizontal:12,minHeight:48}}><Icon name="search" color={C.muted} size={20}/><TextInput accessibilityLabel="Procurar membros" maxLength={60} value={qq} onChangeText={setQq} placeholder="Nome ou @utilizador" placeholderTextColor={C.faint} style={{flex:1,minWidth:0,height:48,...groupText(14)}}/></View>
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{filterOptions.map(([label,i])=><Pressable key={i} accessibilityRole="button" accessibilityState={{selected:safeFilter===filters[i]}} onPress={()=>setF(i)} style={{borderRadius:18,paddingHorizontal:11,minHeight:40,justifyContent:'center',backgroundColor:safeFilter===filters[i]?C.ink:C.sand}}><Text style={groupText(12,500,safeFilter===filters[i]?C.paper:C.ink)}>{label}</Text></Pressable>)}</View>
    {q.error?<Problem error={q.error} onRetry={q.reload}/>:null}
    <GroupSection title="Equipa" detail={d?`${d.lista?.length??0} resultados`:undefined}>{(d?.lista??[]).map((m:any)=><GroupRowCard key={m.atletaId} name={m.nome+(m.eu?' · tu':'')} color={m.cor} photo={m.foto} subtitle={m.sub||GROUP_ROLE[m.papel]||m.papel} status={m.etiqueta??GROUP_ROLE[m.papel]} href={d.podeGerir||d.podeCobrar?`/grupo-pessoa?id=${id}&atleta=${m.atletaId}`:`/atleta?id=${m.atletaId}`}/>)}
    {d&&!d.lista?.length?<Empty title="Sem resultados" sub="Experimenta outro filtro ou nome."/>:!d&&!q.error?<Loading/>:null}</GroupSection>
  </>}
 </Screen>;
}

/* ═════════════ GR6B · Acções do membro ═════════════ */
export function PessoaScreen() {
 const {id,atleta}=useLocalSearchParams<{id:string;atleta:string}>();
 const q=useApi<any>(`/grupos/${id}/pessoas/${atleta}`),g=useApi<any>(`/grupos/${id}/pagina`),[confirm,setConfirm]=useState<'suspender'|'remover'|null>(null);
 const ch=useAction(async(body:any)=>{const r=await api<any>(`/grupos/${id}/pessoas/${atleta}`,{method:'PATCH',body});setConfirm(null);if(r.removido)router.back();else q.setData(r);});
 const m=q.data;
 if(!m)return <Screen back eyebrow="Membro" title="Membro">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
 const canManage=!!m.podeGerir&&m.papel!=='dono',canPace=!!m.podeGerir||(g.data?.eu?.permissoes??[]).includes('treinos');
 return <Screen back eyebrow={g.data?.nome??'Membros'} title={m.nome} footer={<Btn label="Mensagem privada" href={`/mensagens?com=${atleta}`}/>}>
   <View style={{borderRadius:23,backgroundColor:C.ink,padding:17,gap:15}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:13}}><Face size={66} uri={m.foto} name={m.nome} color={m.cor}/><View style={{flex:1,minWidth:0,gap:5}}><Text style={groupText(18,500,C.paper)}>{m.nome}</Text><Text style={groupText(13,400,C.dkMuted)}>{GROUP_ROLE[m.papel]??m.papel}</Text></View></View>
    <View style={{flexDirection:'row',gap:8}}><Stat label="Corridas" value={m.treinos} dark/><Stat label="Desde" value={m.desde?dm(m.desde):'—'} dark/><Stat label="Grupo de ritmo" value={m.grupoRitmo??'—'} dark/></View>
   </View>
   <GroupAction title="Ver perfil" subtitle="Actividades e perfil público" icon="profile" href={`/atleta?id=${atleta}`}/>
   {(m.quotas&&m.podeCobrar)||m.podeIsentar?<GroupSection title="Quotas" detail="Gestão de pagamentos da equipa">
    {m.quotas&&m.podeCobrar?<GroupAction title={kz(m.quotas.valorKz)} subtitle={`Quotas de ${m.quotas.meses.join(' e ')}`} icon="wallet" href={`/grupo-caixa?id=${id}`}/>:null}
    {m.podeIsentar?<><GroupAction title={m.isento?'Retirar isenção':'Isentar quota'} subtitle={m.isento?`Isento · ${m.isento}`:'Fica registado na caixa'} icon="gift" disabled={ch.busy} onPress={()=>ch.run({isentar:m.isento?null:'decisao do admin'})}/>{m.quotas?<Btn2 label="Perdoar 1 mês" onPress={()=>{if(!ch.busy)void ch.run({perdoarMeses:1})}}/>:null}</>:null}
   </GroupSection>:null}
   {canManage?<GroupSection title="Função" detail="Escolhe a responsabilidade deste membro"><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{(m.funcoes??[]).map((f:any)=><Pressable key={f.papel} accessibilityRole="button" accessibilityState={{selected:m.papel===f.papel,disabled:ch.busy}} disabled={ch.busy||m.papel===f.papel} onPress={()=>ch.run({papel:f.papel})} style={{borderRadius:19,paddingHorizontal:12,minHeight:43,justifyContent:'center',backgroundColor:m.papel===f.papel?C.ink:C.sand}}><Text style={groupText(13,500,m.papel===f.papel?C.paper:C.ink)}>{f.nome}</Text></Pressable>)}</View></GroupSection>:null}
   {m.gruposRitmo?.length?<GroupSection title="Grupo de ritmo" detail={m.grupoRitmo?'Ritmo actual · '+m.grupoRitmo:'Ainda sem ritmo'}><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{m.gruposRitmo.map((r:any)=><Pressable key={r.nome} accessibilityRole="button" accessibilityState={{selected:m.grupoRitmo===r.nome,disabled:!canPace||ch.busy}} disabled={!canPace||ch.busy||m.grupoRitmo===r.nome} onPress={()=>ch.run({grupoRitmo:r.nome})} style={{padding:12,borderRadius:16,backgroundColor:m.grupoRitmo===r.nome?C.ink:C.sand}}><Text style={groupText(14,500,m.grupoRitmo===r.nome?C.paper:C.ink)}>{r.nome} · {r.de}–{r.ate}</Text></Pressable>)}</View></GroupSection>:null}
   {canManage?<GroupSection title="Moderação"><GroupAction title="Suspender por 30 dias" subtitle={m.suspensoAte?`Suspenso até ${dayMonth(m.suspensoAte)}`:'Bloqueia treinos e chat durante 30 dias'} icon="lock" danger disabled={ch.busy} onPress={()=>setConfirm('suspender')}/><GroupAction title="Denunciar" subtitle="Avisar admins e MUNTU RUN" icon="shield" href={`/denunciar?id=${atleta}`}/><GroupAction title="Remover do grupo" icon="close" danger disabled={ch.busy} onPress={()=>setConfirm('remover')}/>
     {confirm?<View style={{backgroundColor:C.badBg,padding:13,borderRadius:17,gap:9}}><Text style={groupText(14,500,C.bad)}>{confirm==='remover'?'Confirmar remoção de '+m.nome+'?':'Confirmar suspensão de '+m.nome+' por 30 dias?'}</Text><Two><Btn2 label="Cancelar" onPress={()=>setConfirm(null)}/><Btn label="Confirmar" disabled={ch.busy} onPress={()=>ch.run(confirm==='remover'?{remover:true}:{suspenderDias:30})}/></Two></View>:null}
   </GroupSection>:null}
   {ch.error?<Note tone="r">{ch.error}</Note>:null}
 </Screen>;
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
    <Screen back eyebrow="Funções" title="Funções e permissões" footer={d.podeEditar?<Btn label="Gerir membros" href={`/grupo-membros?id=${id}`}/>:undefined}>
      <GroupMetric title="Estrutura da equipa" value={String(d.funcoes.length)+" funções"} detail={d.podeEditar?"Seleciona uma função para rever os seus acessos":"Consulta as funções e os acessos atribuídos"} icon="shield"/>
      {d.funcoes.map((f: any) => (
        <GroupPanel key={f.papel}><Pressable accessibilityRole="button" accessibilityState={{expanded:open===f.papel}} onPress={()=>setOpen(open===f.papel?null:f.papel)} style={{gap:9}}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt style={T.bodyStrong}>{f.nome}</Txt>
            <View style={{flexDirection:"row",alignItems:"center",gap:8}}><St t={String(f.pessoas)}/><Icon name={open===f.papel?"up":"down"} size={19}/></View>
          </View>
          <Text style={[T.small, { color: C.muted }]}>{f.papel === 'admin' ? 'Tudo, incluindo apagar o grupo' : f.nomes.join(', ') || (f.papel === 'membro' ? 'Chat, treinos, pagar e votar' : 'Ninguém ainda')}</Text>
          </Pressable>{open === f.papel && f.papel !== 'admin' && f.papel !== 'membro'
            ? d.permissoes.map((p: string) => (
                <GroupToggle key={p} title={PERM_LABEL[p]?.[0] ?? p} sub={PERM_LABEL[p]?.[1]} value={f.permissoes.includes(p)} disabled={!d.podeEditar||save.busy} onChange={(v) => save.run(f.papel, v ? [...f.permissoes, p] : f.permissoes.filter((x: string) => x !== p))} />
              ))
            : null}
        </GroupPanel>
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
    <Screen back eyebrow="Módulos" title="Módulos" footer={d?.podeEditar ? <Btn label={save.busy?"A guardar…":"Guardar alterações"} disabled={save.busy||!m} onPress={save.run} /> : undefined}>
      {!d?q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>:<>
      <GroupMetric title="Personalizar o grupo" value={`${items.filter(([k])=>v[k]).length} módulos ativos`} detail="O que desligas deixa de aparecer no perfil e nas opções dos membros." icon="settings"/>
      {[
        ['Organização',['horarios','ritmos','regulamento','sos']],
        ['Competição',['desafios','ranking']],
        ['Finanças e parceiros',['quotas','caixaAberta','loja','patrocinios','seguro']]
      ].map(([label,keys])=><GroupSection key={String(label)} title={String(label)}>{items.filter(([k])=>(keys as string[]).includes(k)).map(([k,t,s])=><GroupToggle key={k} title={t} sub={s} value={!!v[k]} disabled={!d.podeEditar||save.busy} onChange={x=>setM({...v,[k]:x})}/>)}</GroupSection>)}
      {save.error?<Note tone="r">{save.error}</Note>:null}</>}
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
      <Screen back eyebrow={`Versão ${d.versao + 1}`} title="Editar" footer={<Two><Btn2 label="+ Regra" onPress={() => setEdit([...edit, { t: '', s: '' }])} /><Btn label="Publicar" disabled={save.busy||edit.some(r=>!r.t.trim()||!r.s.trim())} onPress={save.run} /></Two>}>
        <GroupMetric title="Regulamento" value={`Versão ${d.versao+1}`} detail="As alterações serão publicadas para todos os membros." icon="book"/>
        {edit.map((r, i) => (
          <GroupPanel key={i}>
            <Input label={`${i + 1} · título`} value={r.t} onChangeText={(t) => setEdit(edit.map((x, j) => (j === i ? { ...x, t } : x)))} />
            <Input label="Regra" value={r.s} onChangeText={(s) => setEdit(edit.map((x, j) => (j === i ? { ...x, s } : x)))} multiline />
          </GroupPanel>
        ))}
        {save.error ? <Note tone="r">{save.error}</Note> : null}
      </Screen>
    );
  return (
    <Screen back eyebrow={`versão ${d.versao}${d.actualizado ? ` · ${dayMonth(d.actualizado)}` : ''}`} title="Regulamento" footer={behind ? <Btn label={`Aceitar versão ${d.versao}`} disabled={accept.busy} onPress={accept.run} /> : d.podeEditar ? <Btn2 label="Editar" onPress={() => setEdit(d.regras.length ? d.regras : [{ t: 'Pontualidade', s: '' }])} /> : undefined}>
      <GroupMetric title="Regras do grupo" value={`Versão ${d.versao}`} detail={behind?"Por aceitar": "Versão aceite"} icon="book"/>
      {d.regras.map((r: any, i: number) => (
        <View key={i} style={{ flexDirection: 'row', gap: 12, padding:14,borderRadius:19,borderWidth:1,borderColor:C.line }}>
          <Txt style={[T.bodyStrong, { color: d.mudaram.includes(i + 1) && behind ? C.accent : C.ink, width: 18 }]}>{String(i + 1)}</Txt>
          <View style={{ flex: 1 }}>
            <Txt style={T.bodyStrong}>{r.t}</Txt>
            <P>{r.s}</P>
          </View>
        </View>
      ))}
      {!d.regras.length ? <Empty title="Este grupo ainda não tem regulamento"/> : null}
      {accept.error?<Note tone="r">{accept.error}</Note>:null}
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
  const [confirm,setConfirm]=useState<string|null>(null);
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
      <GroupMetric title="Segurança da comunidade" value={d?`${d.abertas.length} em análise`:"Denúncias"} detail="Avalia cada ocorrência antes de tomar uma decisão." icon="shield"/>
      <Seg options={[`Abertas ${d?.abertas.length ?? ''}`, `Resolvidas ${d?.resolvidas.length ?? ''}`]} value={tab} onChange={setTab} />
      {q.error ? <Problem error={q.error} /> : null}
      {list.map((r: any) => (
        <GroupPanel key={r.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{`${r.tipo === 'mensagem' ? 'Mensagem no chat' : r.tipo} · ${r.em ? dayMonth(r.em) : ''}`}</Lab>
            <St t={r.motivo} tone="r" />
          </View>
          {r.atleta ? <Person first name={r.atleta.nome} color={r.atleta.cor} sub={`“${r.texto}”`} /> : null}
          <P>{`Denunciada por ${r.denuncias} · ${r.ocorrencia}.ª ocorrência${r.accao ? ` · ${r.accao}` : ''}`}</P>
          {!tab ? (
            <>
              {acts.map(([k, t, s]) => (
                <GroupChoice key={k} t={t} s={s} on={pick[r.id] === k} onPress={() => {setConfirm(null);setPick({ ...pick, [r.id]: k })}} />
              ))}
              {confirm===r.id?<><Note tone="a">{`Confirmar: ${acts.find(([k])=>k===pick[r.id])?.[1]}?`}</Note><Two><Btn2 label="Cancelar" onPress={()=>setConfirm(null)}/><Btn label="Confirmar decisão" disabled={decide.busy} onPress={async()=>{await decide.run(r.id,pick[r.id]!);setConfirm(null)}}/></Two></>:<Btn label="Rever decisão" disabled={!pick[r.id]||decide.busy} onPress={()=>setConfirm(r.id)}/>}
            </>
          ) : null}
        </GroupPanel>
      ))}
      {d && !list.length ? <Empty title="Nada aqui."/> : !d&&!q.error?<Loading/>:null}
      {decide.error?<Note tone="r">{decide.error}</Note>:null}
      <Note>Batota e fraude vão também para a equipa MUNTU RUN, que pode suspender a conta.</Note>
    </Screen>
  );
}

/* ═════════════ FU3 · Criar grupo (Identidade) · FU3B Treinos e entrada · FU3C Convites ═════════════ */
export function CriarGrupoScreen() {
  const { conta } = useLocalSearchParams<{ conta?: string }>();
  const here = useHere();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<any>({ nome: '', modalidade: 'corrida', cidade: 'Luanda', base: '', niveis: ['iniciante', 'intermedio', 'avancado'], descricao: '', horarios: [{ dia: 'Ter', hora: '06:00', local: '', treino: 'Rodagem Z2' }], ritmos: [{ nome: 'A', de: '4:45', ate: '5:15' }, { nome: 'B', de: '5:15', ate: '6:00' }, { nome: 'C', de: '6:00', ate: '7:00' }], entrada: 'aprovacao', limite: '150', idade: 16, quota: '0', gratis: 2, termo: true, rankingInterno: true });
  const [g, setG] = useState<any>(null);
  const createdId=useRef<string|null>(null);
  const [inv, setInv] = useState<string[]>([]);
  const set = (p: any) => setF({ ...f, ...p });
  const create = useAction(async () => {
    if(f.nome.trim().length<3||f.nome.trim().length>60)throw new Error('Indica um nome de 3 a 60 caracteres.');
    if(f.horarios.some((h:any)=>h.local&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(h.hora)))throw new Error('Indica a hora no formato HH:MM nos horários com local.');
    if(Number(f.quota)!==0&&(Number(f.quota)<100||Number(f.quota)>500000))throw new Error('A quota deve ser 0 (grátis) ou entre 100 e 500 000 Kz.');
    if(Number(f.limite)!==0&&(Number(f.limite)<2||Number(f.limite)>5000))throw new Error('O limite de membros deve ser 2–5000 ou 0 (sem limite).');
    const r = createdId.current ? {id:createdId.current} : await api<any>('/grupos', { method: 'POST', body: { nome: f.nome.trim(), tipos: [f.modalidade], entrada: f.entrada, rankingInterno: f.rankingInterno } });
    createdId.current=r.id;
    const slug = f.nome.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
    const body: any = { modalidade: f.modalidade, cidade: f.cidade, base: f.base, niveis: f.niveis, descricao: f.descricao, horarios: f.horarios.filter((h: any) => h.local), gruposRitmo: f.ritmos, limite: Number(f.limite) || null, idadeMinima: f.idade, quotaKz: Number(f.quota) || 0, semanasGratis: f.gratis, termo: f.termo, link: slug.length >= 3 ? slug : undefined };
    if (here) Object.assign(body, { lat: here.latitude, lng: here.longitude });
    const page = await api<any>(`/grupos/${r.id}`, { method: 'PATCH', body }).catch(() => api<any>(`/grupos/${r.id}`, { method: 'PATCH', body: { ...body, link: undefined } }));
    if (Number(f.quota) > 0) await api(`/grupos/${r.id}/cobrancas`, { method: 'POST', body: { tipo: 'quota', valorKz: Number(f.quota), semanasGratis: f.gratis } });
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
          <GroupSection title="Identidade do grupo" detail="Como os corredores vão encontrar a tua equipa."><Input label="Nome" value={f.nome} onChangeText={(t) => set({ nome: t })} placeholder="Corredores de Talatona" maxLength={60} /></GroupSection>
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
            <View key={i} style={{padding:13,gap:10,borderRadius:19,borderWidth:1,borderColor:C.line}}>
              <Text style={groupText(13,600,C.earth)}>HORÁRIO {i+1}</Text>
              <Two>{(['dia','hora'] as const).map(k=><Input key={k} label={k==='dia'?'Dia':'Hora'} value={h[k]} placeholder={k==='dia'?'Ter':'06:00'} onChangeText={t=>set({horarios:f.horarios.map((x:any,j:number)=>j===i?{...x,[k]:t}:x)})}/>)}</Two>
              {(['local','treino'] as const).map(k=><Input key={k} label={k==='local'?'Local':'Treino'} value={h[k]} onChangeText={t=>set({horarios:f.horarios.map((x:any,j:number)=>j===i?{...x,[k]:t}:x)})}/>)}
            </View>
          ))}
          <Mini label="+ Adicionar" onPress={() => {if(f.horarios.length<14)set({ horarios: [...f.horarios, { dia: 'Qui', hora: '06:00', local: '', treino: '' }] })}} />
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
          <Toggle title="Ranking interno" sub="Só entre membros" value={f.rankingInterno} onChange={(v)=>set({rankingInterno:v})}/>
        </>
      ) : null}
      {step === 2 && g ? (
        <>
          <Card>
            <Lab>Link do grupo</Lab>
            <Txt style={T.bodyStrong}>{typeof g.link==='string'?g.link.replace(/^https?:\/\//, ''):'Link indisponível'}</Txt>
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
export function InviteFollowers({value,onChange}:{value:string[];onChange:(v:string[])=>void}) {
 const list=useApi<any[]>('/atletas?q='),me=useSession(x=>x.userId),[search,setSearch]=useState('');
 const all=(list.data??[]).filter(a=>a.id!==me&&(a.segues||a.segueTe));
 const selected=all.filter(a=>value.includes(a.id));
 const visible=all.filter(a=>normalizeInviteName(a.nome+' '+(a.utilizador??'')).includes(normalizeInviteName(search))).slice(0,30);
 const toggle=(id:string)=>onChange(value.includes(id)?value.filter(x=>x!==id):value.length<200?[...value,id]:value);
 return <InviteSection title="Convida amigos" subtitle="Os convites só serão enviados ao finalizar."><InviteSelection selected={selected} max={200} onRemove={toggle}/><InviteSearch value={search} onChange={setSearch} placeholder="Procurar amigos"/>{list.error?<InviteEmpty message="Não foi possível carregar os amigos." onRetry={list.reload}/>:visible.length?visible.map(a=><InviteRow key={a.id} person={{...a,sub:a.utilizador?'@'+a.utilizador:undefined}} selected={value.includes(a.id)} onPress={()=>toggle(a.id)}/>):<InviteEmpty message={list.loading?'A procurar…':'Segue amigos para convidá-los daqui.'}/>}</InviteSection>;
}

/* ═════════════ EX1 · Explorar grupos (EV6 · sem resultados) ═════════════ */
export function ExplorarScreen() {
 const here=useHere(),[qq,setQq]=useState(''),[mode,setMode]=useState(0),[f,setF]=useState<number[]>([]),[kmR,setKmR]=useState(10);
 const flags={modalidade:[undefined,'corrida','trail'][mode],madrugada:f.includes(0),gratis:f.includes(1)};
 const path=`/grupos/explorar?km=${kmR}${qq?'&q='+encodeURIComponent(qq):''}${here?`&lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}`:''}${flags.modalidade?'&modalidade='+flags.modalidade:''}${flags.madrugada?'&madrugada=1':''}${flags.gratis?'&gratis=1':''}`;
 const q=useApi<any>(path),list=(q.data?.lista??[]).filter((g:any)=>runningGroup(g.modalidade)&&(!flags.modalidade||flags.modalidade===g.modalidade));
 return <Screen back eyebrow="Comunidade" title="Explorar grupos" footer={<Btn label="Criar grupo" href="/grupo-novo"/>}>
  <View style={{padding:16,borderRadius:23,backgroundColor:C.ink,gap:9}}><Icon name="community" color={C.accent} size={28}/><Text style={groupText(22,500,C.paper)}>Encontra a tua equipa.</Text><Text style={groupText(13,400,C.dkMuted)}>Descobre corredores na tua zona, com horários e ritmos compatíveis.</Text></View>
  <View style={{flexDirection:'row',alignItems:'center',gap:10,borderRadius:17,paddingHorizontal:12,minHeight:49,backgroundColor:C.sand}}><Icon name="search" size={20} color={C.muted}/><TextInput accessibilityLabel="Procurar grupos" value={qq} onChangeText={setQq} placeholder="Grupo ou cidade" placeholderTextColor={C.faint} style={{flex:1,minWidth:0,height:48,...groupText(14)}}/></View>
  <Seg options={['Todos','Corrida','Trail']} value={mode} onChange={setMode}/><Chips multi options={['Madrugada','Grátis']} value={f} onChange={setF}/>
  <GroupSection title="Distância" detail="Raio de pesquisa"><Seg options={['10 km','25 km','50 km']} value={[10,25,50].indexOf(kmR)} onChange={i=>setKmR([10,25,50][i]!)}/></GroupSection>
  {q.error?<Problem error={q.error} onRetry={q.reload}/>:null}
  <GroupSection title="Grupos encontrados" detail={q.data?`${list.length} resultados`:undefined}>
   {list.map((g:any,i:number)=><Up key={g.id} delay={Math.min(i*40,160)}><Pressable accessibilityRole="button" accessibilityLabel={g.nome} onPress={()=>router.push(`/grupo?id=${g.id}`)} style={{padding:14,borderRadius:21,borderWidth:1,borderColor:C.line,gap:11}}><View style={{flexDirection:'row',gap:11,alignItems:'center'}}><View style={{width:48,height:48,backgroundColor:C.sand,borderRadius:24,alignItems:'center',justifyContent:'center'}}><Icon name="community" size={24}/></View><View style={{flex:1,minWidth:0,gap:5}}><Text style={groupText(16,500)}>{g.nome}</Text><Text style={groupText(12,400,C.muted)}>{SPORT[g.modalidade]} · {g.membros} membros</Text></View><Icon name="chevron" size={18} color={C.faint}/></View><View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>{[g.eu==='activo'?'Membro':g.eu==='pendente'?'Pedido':GROUP_ENTRY[g.entrada],g.aKm!=null?String(g.aKm).replace('.',',')+' km':null,g.quotaKz?kz(g.quotaKz)+'/mês':'Grátis',g.ritmos||null].filter(Boolean).map((x:any,j:number)=><View key={j} style={{backgroundColor:C.sand,borderRadius:15,paddingHorizontal:10,paddingVertical:6}}><Text style={groupText(11,500)}>{String(x)}</Text></View>)}</View>{g.horarios?<Text style={groupText(12,400,C.muted)}>{g.horarios}</Text>:null}</Pressable></Up>)}
   {q.data&&!list.length?<Empty title={`Nenhum grupo a menos de ${kmR} km`} sub="Ajusta os filtros ou cria um grupo na tua zona."/>:!q.data&&!q.error?<Loading/>:null}
   {q.data?.maisLonge?<Note>{`A ${q.data.maisLonge.km} km há ${q.data.maisLonge.grupo}, ${q.data.maisLonge.membros} membros.`}</Note>:null}
  </GroupSection>
 </Screen>;
}
