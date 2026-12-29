import {integerKz,moneyError} from '../lib/ux-rules';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Btn, Btn2, Card, Chips, Empty, Input, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { ActionTiles, Choices, Composer, HoldButton, InkHero, KAV, kz, MessageList, PeoplePicker, Person, Progress, SegSimple, ShareTiles, QR, shareText, type Msg } from '../kit';
import { GrupoMembro as GrupoMembro2, PedidoEntrada as PedidoEntrada2, InviteFollowers } from './grupo2';
import { api, useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { GroupAction, GroupRowCard, GroupSection, GroupMetric,GroupPanel,GroupDetails,GroupChoice, GROUP_ENTRY, GROUP_ROLE, groupText } from './group-design';
import * as Clipboard from 'expo-clipboard';
import { createRoom, patchMember, sendMessage, useMessages, useRooms, type Room } from '../lib/rooms';
import { currentPosition } from '../lib/permissions';
import { dayMonth, first, initials, when } from '../lib/fmt';

const ENTRADA: Record<string, string> = { publica: 'entrada livre', aprovacao: 'com aprovação', convite: 'só convite' };

/* ═════════════ GR1 · Grupo (membro) e FU4 · Pedido de entrada (convidado) ═════════════ */
export function GrupoScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string; conta?: string }>();
  if (p.criar) return <Redirect href={{pathname:'/grupo-novo',params:p.conta?{conta:p.conta}:{}}}/>;
  if (!p.id) return <GrupoDirectory />;
  return <Grupo id={p.id} />;
}

function GrupoDirectory(){
 const mine=useApi<any[]>('/grupos'),discover=useApi<any[]>('/grupos/descobrir'),[code,setCode]=useState('');
 const join=useAction(async()=>{const r=await api<any>(`/grupos/codigo/${code}/entrar`,{method:'POST'});router.push(`/grupo?id=${r.grupoId}`);});
 return <Screen back eyebrow="Comunidade" title="Grupos" footer={<Btn label="Criar grupo" href="/grupo-novo"/>}>
  <View style={{padding:16,borderRadius:23,backgroundColor:C.ink,gap:10}}><Icon name="community" size={29} color={C.accent}/><Text style={groupText(22,500,C.paper)}>A tua comunidade de corrida</Text><Text style={groupText(13,400,C.dkMuted)}>Encontra a equipa, acompanha conversas e organiza as próximas corridas.</Text></View>
  <GroupSection title="Os teus grupos" detail={mine.data?`${mine.data.length} grupos`:undefined}>{mine.error?<Problem error={mine.error} onRetry={mine.reload}/>:null}{(mine.data??[]).map(g=><GroupRowCard key={g.id} name={g.nome} subtitle={`${g.membros} membros · ${GROUP_ROLE[g.papel]??'Grupo'}`} status={g.estado==='activo'?'Membro':'Pendente'} href={`/grupo?id=${g.id}`}/>)}{mine.data&&!mine.data.length?<Empty title="Ainda sem grupos" sub="Explora equipas e encontra quem corre contigo."/>:!mine.data&&!mine.error?<Loading/>:null}</GroupSection>
  <GroupSection title="Tens um convite?" detail="Usa o código recebido para abrir o grupo."><View style={{borderRadius:18,borderWidth:1,borderColor:C.line,padding:13,gap:10}}><Input label="Código do grupo" value={code} onChangeText={v=>setCode(v.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12))} placeholder="Código do convite" autoCapitalize="characters"/><Btn label={join.busy?'A verificar…':'Entrar com código'} disabled={join.busy||code.length<4} onPress={join.run}/>{join.error?<Note tone="r">{join.error}</Note>:null}</View></GroupSection>
  <GroupSection title="Descobrir" action={{label:'Explorar',onPress:()=>router.push('/grupos-explorar')}}>{discover.error?<Problem error={discover.error} onRetry={discover.reload}/>:null}{(discover.data??[]).map(g=><GroupRowCard key={g.id} name={g.nome} subtitle={`${g.membros} membros · ${GROUP_ENTRY[g.entrada]??'Grupo'}`} href={`/grupo?id=${g.id}`}/>)}{discover.data&&!discover.data.length?<Empty title="Não há outros grupos abertos"/>:!discover.data&&!discover.error?<Loading/>:null}</GroupSection>
 </Screen>;
}

function Grupo({ id }: { id: string }) {
  const g = useApi<any>(`/grupos/${id}`);
  const d = g.data;
  if (!d) return <Screen back eyebrow="Grupo" title="…">{g.error ? <Problem error={g.error} onRetry={g.reload} /> : <Loading />}</Screen>;
  // GR1 e FU4 do desenho novo: página do grupo e pedido de entrada com regulamento e emergência.
  if (d.eu?.estado === 'activo') return <GrupoMembro2 id={id} />;
  return <PedidoEntrada2 id={id} />;
}

function GrupoMembro({ id, g }: { id: string; g: any }) {
  const members = useApi<any[]>(`/grupos/${id}/membros`);
  const msgs = useApi<any[]>(`/conversas/grupo:${id}/mensagens`);
  const conv = useApi<any[]>('/conversas');
  const treinos = useRooms('corrida-grupo', id);
  const cobr = useRooms('cobranca', id);
  const feed = useApi<any>('/feed?ambito=grupos');
  const runs = (feed.data?.lista ?? []).filter((x: any) => x.desporto === 'corrida');
  const admin = g.eu?.papel !== 'membro';
  const unread = conv.data?.find((c) => c.chave === `grupo:${id}`)?.porLer ?? 0;
  const next = (treinos.data ?? []).filter((r) => r.estado === 'aberta' && r.comeca && new Date(r.comeca).getTime() > Date.now() - 3_600_000).sort((a, b) => +new Date(a.comeca!) - +new Date(b.comeca!))[0];
  const openCharge = (cobr.data ?? []).find((r) => r.estado === 'aberta');
  const caixa = (cobr.data ?? []).reduce((s, r) => s + (Number(r.dados.valorKz) || 0) * Math.max(0, (r.dados.pagos as number) ?? 0), 0);
  const last = (msgs.data ?? []).slice(-2).reverse();
  return (
    <Screen flush>
      <InkHero back eyebrow={`Grupo · ${ENTRADA[g.entrada] ?? ''}`} title={g.nome}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row' }}>
            {(members.data ?? []).slice(0, 5).map((m, i) => (
              <View key={m.atletaId} style={{ width: 26, height: 26, borderRadius: 13, marginLeft: i ? -7 : 0, backgroundColor: m.cor ?? C.dk3, borderWidth: 2, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[T.tab, { color: C.paper, fontSize: 8 }]}>{initials(m.nome)}</Text>
              </View>
            ))}
          </View>
          <Text style={[T.small, { color: C.dkMuted }]}>{`${g.membros} membros`}</Text>
        </View>
      </InkHero>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Up>
          <ActionTiles
            items={[
              { icon: 'message', t: 'Chat', href: `/grupo-chat?id=${id}`, badge: unread ? String(unread) : undefined },
              { icon: 'warn', t: 'Alerta', href: `/grupo-alerta?id=${id}`, tone: 'red' },
              { icon: 'gift', t: 'Cobrar', href: admin ? `/grupo-cobrar?id=${id}` : `/grupo-caixa?id=${id}`, tone: 'orange' },
              { icon: 'lock', t: 'Membros', href: `/grupo-membros?id=${id}` },
            ]}
          />
        </Up>
        <Up delay={80}>
          {next ? (
            <Card href={`/corrida-grupo?id=${next.id}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon name="run" size={24} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Lab>Próxima corrida</Lab>
                  <Txt style={T.bodyStrong}>{`${dayMonth(next.comeca!)} ${new Date(next.comeca!).toTimeString().slice(0, 5)} · ${next.titulo}`}</Txt>
                  <Text style={[T.small, { color: C.muted }]}>{`${next.dados.distanciaM ? `${(next.dados.distanciaM / 1000).toFixed(0)} km · ` : ''}${next.participantes} vão`}</Text>
                </View>
                <Mini label={next.euEstado ? 'Vou' : 'Ver'} filled={!!next.euEstado} href={`/corrida-grupo?id=${next.id}`} />
              </View>
            </Card>
          ) : (
            <Card href={`/corrida-grupo?criar=1&grupo=${id}`}>
              <Lab>Próxima corrida</Lab>
              <Txt style={T.bodyStrong}>Ainda sem corrida marcada</Txt>
              <P>Marca uma corrida em grupo: o grupo recebe o convite e vê quem vai.</P>
            </Card>
          )}
        </Up>
        <Up delay={140}>
          <Card href={`/grupo-caixa?id=${id}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab>Caixa do grupo</Lab>
              <Txt style={T.value}>{kz(caixa)}</Txt>
            </View>
            {openCharge ? <Progress left={openCharge.titulo} right={`${openCharge.dados.pagos ?? 0} de ${openCharge.participantes} pagaram`} pct={((openCharge.dados.pagos ?? 0) / Math.max(1, openCharge.participantes)) * 100} /> : <P>Sem cobranças abertas.</P>}
          </Card>
        </Up>
        <Up delay={200}>
          <Lab>No grupo</Lab>
          {last.map((m, i) => (
            <Row key={m.id} first={i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: m.cor ?? C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { color: C.paper }]}>{initials(m.nome)}</Text></View>} title={`${first(m.nome)}: ${m.texto}`} sub={m.em ? when(m.em) : undefined} href={`/grupo-chat?id=${id}`} />
          ))}
          {runs.slice(0, 3).map((f: any, i: number) => (
            <Row key={f.actividadeId} first={!last.length && i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: f.cor ?? C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { color: C.paper }]}>{initials(f.nome)}</Text></View>} title={`${first(f.nome)} correu ${(f.distanciaM / 1000).toFixed(1).replace('.', ',')} km`} sub={`${when(f.inicio)} · ${f.aplausos?.total ?? 0} aplausos`} href={`/comentarios?id=${f.actividadeId}`} />
          ))}
          {!last.length && !runs.length ? <P>Ainda nada no grupo. Escreve no chat ou marca uma corrida.</P> : null}
          <Row left={<View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><Icon name="flag" size={18} /></View>} title="Grupo vs Grupo" sub="Desafiar outro grupo" href="/gvg" />
        </Up>
      </View>
    </Screen>
  );
}

function PedidoEntrada({ id, g, reload }: { id: string; g: any; reload: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    try {
      const r = await api(`/grupos/${id}/entrar`, { method: 'POST', body: {} });
      haptic('success');
      setMsg(r.estado === 'pendente' ? 'Pedido enviado. Recebes a resposta por notificação.' : 'Entraste no grupo.');
      reload();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const pending = g.eu?.estado === 'pendente';
  return (
    <Screen
      back
      eyebrow={`Grupo · ${ENTRADA[g.entrada] ?? ''}`}
      title={g.nome}
      footer={
        pending ? (
          <Btn2 label="Voltar" onPress={() => router.back()} />
        ) : (
          <Two>
            <Btn2 label="Agora não" onPress={() => (router.canGoBack() ? router.back() : router.replace('/comunidade'))} />
            <Btn label={busy ? 'A enviar…' : g.entrada === 'aprovacao' ? 'Pedir entrada' : 'Entrar'} disabled={busy || g.entrada === 'convite'} onPress={join} />
          </Two>
        )
      }
    >
      <Up>
        <Stats items={[[String(g.membros), 'Membros'], [(g.tipos ?? []).length ? String(g.tipos.length) : '–', 'Tipos'], [g.rankingInterno ? 'Sim' : 'Não', 'Ranking interno']]} />
      </Up>
      {(g.tipos ?? []).length ? (
        <Up delay={60}>
          <P>{g.tipos.join(' · ')}</P>
        </Up>
      ) : null}
      <Up delay={120}>
        <Lab>Regras do grupo</Lab>
        <KV rows={[['Entrada', ENTRADA[g.entrada] ?? '–'], ['Ranking interno', g.rankingInterno ? 'Sim' : 'Não'], ['Membros criam desafios', g.membrosCriamDesafios ? 'Sim' : 'Não']]} />
      </Up>
      {pending ? <Note tone="a">O teu pedido está à espera de aprovação.</Note> : g.entrada === 'convite' ? <Note tone="a">Este grupo é só por convite: pede o código a quem gere.</Note> : <Note>{g.entrada === 'aprovacao' ? 'O pedido vai para os administradores. Recebes a resposta por notificação.' : 'Entras logo e passas a ver o chat e os treinos.'}</Note>}
      {msg ? <Note tone="g">{msg}</Note> : null}
    </Screen>
  );
}

/* ═════════════ GR2 · Chat do grupo ═════════════ */
export function GrupoChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/comunidade', params: typeof id === 'string' && id ? { grupo: id } : {} }} />;
}

/* ═════════════ GR3 · Alerta ao grupo ═════════════ */
const ALERTS = ['Ajuda', 'Local', 'Atraso', 'Perigo'];
const ALERT_TXT = ['Preciso de ajuda', 'Estou aqui', 'Vou chegar atrasado', 'Cuidado nesta zona'];
const ALERT_SUB = [
  'Envia a tua localização aos membros do grupo. Se ninguém responder, liga para o teu contacto de emergência.',
  'Partilha onde estás para o grupo te encontrar.',
  'Avisa o grupo de que vais chegar mais tarde à corrida.',
  'Avisa o grupo de um perigo nesta zona (trânsito, buracos, assaltos).',
];
export function GrupoAlertaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = useApi<any>(`/grupos/${id}`);
  const [k, setK] = useState(0);
  const [where, setWhere] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [err,setErr]=useState<string|null>(null),[busy,setBusy]=useState(false),[shareLocation,setShareLocation]=useState(false);
  React.useEffect(() => {
    if(!shareLocation){setWhere(null);return;}
    let active=true;currentPosition()
      .then((c) => {if(active)setWhere(`${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}`);})
      .catch(() => {if(active)setWhere(null)});return()=>{active=false;};
  }, [shareLocation]);
  const fire = async () => {
    if(busy||sent||g.data?.eu?.estado!=='activo')return;setBusy(true);setErr(null);
    try {
      await sendMessage(`grupo:${id}`, { tipo: 'alerta', texto: ALERT_TXT[k]!, dados: { tipo: ALERTS[k], local: shareLocation&&where ? `https://maps.google.com/?q=${where.replace(' ', '')}` : null } });
      setSent(true);
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  return (
    <Screen back eyebrow={g.data ? `Vai para ${g.data.membros} membros` : 'Alerta'} title="Alerta ao grupo" footer={sent ? <Btn label="Ver no chat" onPress={() => router.replace(`/grupo-chat?id=${id}`)} /> : <Btn2 label="Cancelar" onPress={() => router.back()} />}>
      <GroupMetric title="Segurança do grupo" value={ALERT_TXT[k]!} detail={ALERT_SUB[k]} icon="warn"/>
      <GroupSection title="Tipo de alerta"><View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>{ALERTS.map((x,i)=><View key={x} style={{flexBasis:"46%",flexGrow:1}}><GroupChoice t={x} on={i===k} onPress={()=>!busy&&!sent&&setK(i)}/></View>)}</View></GroupSection>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        {sent ? (
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
            <Icon name="check" size={56} color={C.accent} stroke={2.2} />
            <Txt style={T.h3}>Enviado ao grupo</Txt>
          </View>
        ) : (
          g.data?.eu?.estado==='activo'?<HoldButton label={busy?"A enviar…":"Mantém 3 segundos"} ms={3000} onDone={fire}/>:<Note tone="a">Só os membros ativos podem enviar alertas ao grupo.</Note>
        )}
      </View>
      {!sent?<GroupPanel><Toggle title="Anexar localização atual" sub="Só será partilhada se enviares o alerta" value={shareLocation} onChange={setShareLocation}/><P>{shareLocation?where?`${where} (GPS)`:'Localização indisponível ou a procurar':'Sem localização anexada'}</P></GroupPanel>:null}
      {g.error?<Problem error={g.error} onRetry={g.reload}/>:null}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ GR4 · Cobrar ao grupo ═════════════ */
export function GrupoCobrarScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const members = useApi<any[]>(`/grupos/${id}/membros`);
  const me = useSession((s) => s.userId);
  const [tipo, setTipo] = useState(0);
  const [para, setPara] = useState('');
  const [valor, setValor] = useState('');
  const [ate, setAte] = useState('');
  const [quem, setQuem] = useState(0);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [recebe, setRecebe] = useState('Multicaixa Express · conta do grupo');
  const [sms,setSms]=useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const all = (members.data ?? []).filter((m) => m.atletaId !== me);
  const targets = quem === 2 ? escolhidos : all.map((m) => m.atletaId);
  const v = integerKz(valor)??0;
  const send = async () => {
    if(busy||integerKz(valor)===null||v<=0)return;setBusy(true);
    setErr(null);
    try {
      const titulo = `${para.trim()}${['', '', ''][tipo]}`;
      const r = await createRoom({ tipo: 'cobranca', titulo, grupoId: id, visibilidade: 'grupo', dados: { tipoCobranca: ['inscricao', 'compra', 'quota'][tipo], valorKz: v, ate: ate.trim(), recebe, lembreteSms: sms, quem: ['todos', 'quem-vai', 'escolhidos'][quem], pagos: 0 }, convidados: quem === 1 ? [] : targets });
      await sendMessage(`grupo:${id}`, { tipo: 'cobranca', texto: `${titulo} · ${kz(v)}`, dados: { salaId: r.id, detalhe: `${ate.trim() ? `Até ${ate.trim()} · ` : ''}${recebe}`, accoes: ['Pagar'] } });
      haptic('success');
      router.replace(`/grupo-caixa?id=${id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const n = quem === 1 ? all.length : targets.length;
  return (
    <Screen back eyebrow="Nova cobrança" title="Cobrar" footer={<Btn label={busy ? 'A enviar…' : 'Enviar cobrança'} disabled={busy || para.trim().length < 3 || !v} onPress={send} />}>
      <SegSimple options={['Inscrição', 'Compra', 'Quota']} value={tipo} onChange={setTipo} />
      <Input label="Para quê" value={para} onChangeText={setPara} placeholder={['Meia Maratona de Luanda · 21 km', 'Camisolas do grupo', 'Quota de Novembro'][tipo]} maxLength={70} />
      <Two>
        <Input label="Valor por membro" validate={v=>moneyError(v)} value={valor} onChangeText={setValor} keyboardType="number-pad" placeholder="8 000 Kz" />
        <Input label="Até" value={ate} onChangeText={setAte} placeholder="15 Nov" maxLength={20} />
      </Two>
      <Lab>Quem paga</Lab>
      <Chips options={['Todos', 'Só quem vai', 'Escolher']} value={[quem]} onChange={(x) => setQuem(x[0] ?? 0)} />
      {quem === 2 ? (
        <View>
          {all.map((m, i) => (
            <Person key={m.atletaId} first={i === 0} name={m.nome} color={m.cor} photo={m.foto} onPress={() => setEscolhidos(escolhidos.includes(m.atletaId) ? escolhidos.filter((x) => x !== m.atletaId) : [...escolhidos, m.atletaId])} status={escolhidos.includes(m.atletaId) ? 'Paga' : undefined} tone="o" />
          ))}
        </View>
      ) : null}
      <Input label="Recebe em" value={recebe} onChangeText={setRecebe} maxLength={60} />
      <Toggle title="Lembrete" sub="A quem não pagou, 2 dias antes" value={sms} onChange={setSms} />
      <Card tone="orange">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab color={C.ink}>{`${n} × ${kz(v)}`}</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 28 }}>{kz(n * v)}</Txt>
        </View>
      </Card>
      <Note>O MUNTU RUN não recebe dinheiro: cada membro paga para a conta que indicas e quem gere confirma o pagamento.</Note>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ GR5 · Cobranças e caixa ═════════════ */
export function GrupoCaixaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useRooms('cobranca', id);
  const [sel, setSel] = useState<string | null>(null);
  const cur = sel ?? list.data?.find((r) => r.estado === 'aberta')?.id ?? list.data?.[0]?.id ?? null;
  const room = useApi<Room>(cur ? `/salas/${cur}` : null);
  const r = room.data;
  const total = (list.data ?? []).reduce((s, x) => s + (Number(x.dados.valorKz) || 0) * (Number(x.dados.pagos) || 0), 0);
  const payers = (r?.membros ?? []).filter((m) => m.papel !== 'organizador');
  const paid = payers.filter((m) => m.estado === 'pago').length;
  const mark = async (atleta: string, estado: 'pago' | 'inscrito') => {
    if (!r) return;
    const n = await patchMember(r.id, atleta, { estado });
    const pagos = n.membros.filter((m) => m.papel !== 'organizador' && m.estado === 'pago').length;
    if (n.gerir) await api(`/salas/${r.id}`, { method: 'PATCH', body: { dados: { pagos } } }).catch(() => {});
    haptic('success');
    room.reload();
    list.reload();
  };
  const remind = async (nome?: string) => {
    if (!r) return;
    await sendMessage(`grupo:${id}`, { tipo: 'cobranca', texto: `${nome ? `${first(nome)}, ` : ''}falta pagar: ${r.titulo} · ${kz(r.dados.valorKz ?? 0)}`, dados: { salaId: r.id, accoes: ['Pagar'] } }).catch(() => {});
    haptic('success');
  };
  return (
    <Screen back eyebrow="Caixa do grupo" title={kz(total)} footer={r?.gerir ? <Two><Btn2 label="Lembrar todos" onPress={() => remind()} /><Btn label="Nova cobrança" href={`/grupo-cobrar?id=${id}`} /></Two> : undefined}>
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {list.data && !list.data.length ? <Empty title="Sem cobranças" sub="Quem gere o grupo cria cobranças de inscrições, compras ou quotas." action={<Mini label="Nova cobrança" href={`/grupo-cobrar?id=${id}`} />} /> : null}
      {(list.data ?? []).length > 1 ? <Chips options={list.data!.map((x) => x.titulo)} value={[Math.max(0, list.data!.findIndex((x) => x.id === cur))]} onChange={(v) => setSel(list.data![v[0] ?? 0]!.id)} /> : null}
      {r ? (
        <>
          <Up>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt style={T.bodyStrong}>{r.titulo}</Txt>
                <St t={r.estado === 'aberta' ? 'Aberta' : 'Fechada'} tone={r.estado === 'aberta' ? 'o' : 'm'} />
              </View>
              <Progress left={`${paid} de ${payers.length} pagaram`} right={`${kz(paid * (r.dados.valorKz ?? 0))} de ${kz(payers.length * (r.dados.valorKz ?? 0))}`} pct={(paid / Math.max(1, payers.length)) * 100} />
            </Card>
          </Up>
          <Up delay={80}>
            {payers.map((m, i) => (
              <Person
                key={m.atletaId}
                first={i === 0}
                name={m.nome}
                color={m.cor}
                photo={m.foto}
                me={m.eu}
                sub={m.estado === 'pago' ? 'Pago' : m.dados.declarou ? 'Diz que já pagou' : 'Falta pagar'}
                status={m.estado === 'pago' ? 'Pago' : undefined}
                tone="g"
                right={
                  m.estado === 'pago' ? (r.gerir ? <Mini label="Anular" onPress={() => mark(m.atletaId, 'inscrito')} /> : null) : r.gerir ? (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Mini label="Lembrar" onPress={() => remind(m.nome)} />
                      <Mini label="Pago" filled onPress={() => mark(m.atletaId, 'pago')} />
                    </View>
                  ) : m.eu ? (
                    <Mini label={m.dados.declarou ? 'Avisado' : 'Já paguei'} filled={!m.dados.declarou} onPress={async () => (await patchMember(r.id, m.atletaId, { dados: { declarou: true } }).catch(() => {}), room.reload())} />
                  ) : null
                }
              />
            ))}
            {!payers.length ? <P>Ninguém para pagar ainda: quem vai entra na lista quando confirma.</P> : null}
          </Up>
          <Up delay={140}>
            <KV rows={[['Valor por membro', kz(r.dados.valorKz ?? 0)], ['Até', r.dados.ate || '–'], ['Recebe em', r.dados.recebe || '–']]} />
          </Up>
        </>
      ) : list.data?.length ? (
        <Loading />
      ) : null}
    </Screen>
  );
}

/* ═════════════ GR6 · Gestão de membros (FU5 · Aprovar pedidos) ═════════════ */
export function GrupoMembrosScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const g = useApi<any>(`/grupos/${id}`);
  const list = useApi<any[]>(`/grupos/${id}/membros`);
  const admin = g.data?.eu?.papel && g.data.eu.papel !== 'membro';
  const pend = useApi<any[]>(admin ? `/grupos/${id}/pedidos` : null);
  const [t, setT] = useState(tab === 'pedidos' ? 1 : 0);
  const decide = async (atleta: string, aprovar: boolean) => {
    await api(`/grupos/${id}/pedidos/${atleta}/decisao`, { method: 'POST', body: { aprovar } }).catch(() => {});
    if (aprovar) haptic('success');
    pend.reload();
    list.reload();
    g.reload();
  };
  const role = async (atleta: string, papel: 'admin' | 'membro') => {
    const r = await api<any[]>(`/grupos/${id}/membros/${atleta}`, { method: 'PATCH', body: { papel } }).catch(() => null);
    if (r) list.setData(r);
  };
  const PAPEL: Record<string, string> = { dono: 'Dono · cobra e aprova', admin: 'Admin · cobra e aprova', membro: 'Membro' };
  return (
    <Screen back eyebrow={g.data?.nome ?? 'Grupo'} title="Membros" footer={<Btn2 label="Ver o chat do grupo" href={`/grupo-chat?id=${id}`} />}>
      <SegSimple options={[`Membros ${g.data?.membros ?? ''}`, `Pedidos ${pend.data?.length ?? 0}`, 'Funções']} value={t} onChange={setT} />
      {list.error ? <Problem error={list.error} /> : null}
      {t === 1 ? (
        admin ? (
          pend.data?.length ? (
            pend.data.map((p, i) => (
              <Person key={p.atletaId} first={i === 0} name={p.nome} sub={p.pedidoEm ? `Pediu ${when(p.pedidoEm)}` : 'Pedido de entrada'} right={<View style={{ flexDirection: 'row', gap: 6 }}><Mini label="Não" onPress={() => decide(p.atletaId, false)} /><Mini label="Aceitar" filled onPress={() => decide(p.atletaId, true)} /></View>} />
            ))
          ) : (
            <Empty title="Sem pedidos" sub="Quando alguém pedir para entrar aparece aqui." />
          )
        ) : (
          <Note>Só quem gere o grupo vê os pedidos.</Note>
        )
      ) : (
        <>
          {(list.data ?? []).map((m, i) => (
            <Person
              key={m.atletaId}
              first={i === 0}
              name={m.nome}
              color={m.cor}
              photo={m.foto}
              me={m.eu}
              sub={`${PAPEL[m.papel] ?? m.papel} · ${m.actividadesSemana} corrida${m.actividadesSemana === 1 ? '' : 's'} esta semana`}
              status={t === 0 ? (m.actividadesSemana ? 'Em dia' : undefined) : undefined}
              tone="g"
              onPress={m.eu ? undefined : () => router.push(`/atleta?id=${m.atletaId}`)}
              right={t === 2 && admin && m.papel !== 'dono' && !m.eu ? <Mini label={m.papel === 'admin' ? 'Admin' : 'Tornar admin'} filled={m.papel === 'admin'} onPress={() => role(m.atletaId, m.papel === 'admin' ? 'membro' : 'admin')} /> : t === 2 ? <Text style={[T.mini, { color: C.muted }]}>{m.papel === 'dono' ? 'Dono' : m.papel === 'admin' ? 'Admin' : ''}</Text> : null}
            />
          ))}
          {t === 2 ? <Note>Admins aprovam entradas e criam cobranças. Quem criou o grupo continua dono.</Note> : null}
        </>
      )}
      {list.loading && !list.data ? <Loading /> : null}
    </Screen>
  );
}

/* ═════════════ A11 · Convidar membros para o grupo ═════════════ */
export function GrupoConvidarScreen() {
 const {id,novo}=useLocalSearchParams<{id:string;novo?:string}>();
 const g=useApi<any>(`/grupos/${id}`),page=useApi<any>(`/grupos/${id}/pagina`),[selected,setSelected]=useState<string[]>([]),[sent,setSent]=useState<number|null>(null),[copied,setCopied]=useState(false),[qr,setQr]=useState(false);
 const code=typeof g.data?.codigoConvite==='string'?g.data.codigoConvite:null;
 const link=code?(typeof page.data?.link==='string'&&/^https?:\/\//i.test(page.data.link)?page.data.link:`https://muntu.ao/g/${code}`):'';
 const active=g.data?.eu?.estado==='activo';
 const send=useAction(async()=>{const r=await api<{convidados:number}>(`/grupos/${id}/convidar`,{method:'POST',body:{atletas:selected}});setSent(r.convidados);setSelected([]);});
 const share=()=>shareText(`Entra no grupo ${g.data.nome} no MUNTU RUN: ${link} (código ${code})`);
 return <Screen back eyebrow={g.data?.nome??'Grupo'} title="Convidar pessoas" footer={selected.length&&active?<Btn label={send.busy?'A enviar…':`Enviar ${selected.length} convite${selected.length===1?'':'s'}`} disabled={send.busy} onPress={send.run}/>:<Btn label={novo?'Continuar':'Ver o grupo'} onPress={()=>novo==='conta'?router.push('/conta/jogos'):router.replace(`/grupo?id=${id}`)}/>}>
  {!g.data?g.error?<Problem error={g.error} onRetry={g.reload}/>:<Loading/>:null}
  {g.data?<View style={{borderRadius:23,backgroundColor:C.ink,padding:16,gap:9}}><Icon name="addPerson" color={C.accent} size={28}/><Text style={groupText(21,500,C.paper)}>{g.data.nome}</Text><Text style={groupText(13,400,C.dkMuted)}>Convida pessoas que conheces ou partilha o código do grupo.</Text></View>:null}
  {code&&link?<GroupSection title="Link e código" detail="Disponível para quem gere o grupo"><View style={{borderRadius:20,padding:15,borderWidth:1,borderColor:C.line,gap:10}}><Text style={groupText(11,600,C.muted)}>CÓDIGO DE CONVITE</Text><Text selectable style={{...groupText(29,500),letterSpacing:4}}>{code}</Text><Text selectable style={groupText(13,400,C.muted)}>{link}</Text><Two><Btn2 label={copied?'Copiado':'Copiar link'} onPress={async()=>{await Clipboard.setStringAsync(link);setCopied(true)}}/><Btn label="Partilhar" onPress={share}/></Two><Btn2 label={qr?'Ocultar QR':'Mostrar código QR'} onPress={()=>setQr(!qr)}/>{qr?<View style={{alignSelf:'center',padding:8,backgroundColor:C.paper}}><QR text={link} size={170}/></View>:null}</View><Note>Quem receber o convite pode entrar com o código. Os pedidos pendentes ficam em Membros.</Note></GroupSection>:null}
  {active?<InviteFollowers value={selected} onChange={setSelected}/>:g.data?<Note tone="a">Só membros activos podem convidar pessoas.</Note>:null}
  {sent!==null?<Note tone="g">{sent===1?'Foi enviado 1 convite.':`Foram enviados ${sent} convites.`}</Note>:null}{send.error?<Note tone="r">{send.error}</Note>:null}
 </Screen>;
}
