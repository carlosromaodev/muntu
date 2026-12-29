import {integerKz,moneyError,canonicalIban,ibanError} from '../lib/ux-rules';
import React, { useEffect, useState } from 'react';
import { Text, TextInput, View, Platform } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Bar, Btn, Btn2, Card, Chips, Empty, Input, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { Choices, Composer, Done, IconBox, InkHero, KAV, kz, MessageList, Person, Progress, SegSimple, shareText, Summary, type Msg } from '../kit';
import { api, useSession } from '../lib/api';
import { useAction,useApi } from '../lib/query';
import { createRoom, dmKey, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms } from '../lib/rooms';
import { flush, pendingList } from '../lib/pending';
import { dayMonth, dur, first, km, num, pace, toDate, when } from '../lib/fmt';
import {CommentComposer,CommentRows} from './community-chat-design';
import {GroupMetric,GroupPanel,GroupDetails,GroupSection,GroupAction,GroupToggle,GroupChoice,Stat,groupText} from './group-design';

/* Histórico de corridas. A rota original /publicacoes mantém os links guardados. */
export function PublicacoesScreen() {
  const acts = useApi<any[]>('/actividades');
  const [f, setF] = useState(0);
  const runs = (acts.data ?? []).filter((a) => a.desporto === 'corrida');
  const list = f === 1 ? runs.filter((a) => a.recorde === true) : runs;
  const tones = [C.ink, C.sand, C.accent, C.sand, C.ink, C.dk2];
  return (
    <Screen back eyebrow="Corridas recentes" title="Histórico" footer={list.length ? <Two><Btn2 label="Cartão" href={`/cartao?id=${list[0].id}`} /><Btn label="Nova corrida" href="/nova-corrida" /></Two> : undefined}>
      <GroupMetric title='Corridas registadas' value={String(runs.length)} detail='O teu histórico de atividade' icon='run'/>
      <SegSimple options={['Todas', 'Recordes']} value={f} onChange={setF} />
      {acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : null}
      {acts.data && !list.length ? (
        f && runs.length
          ? <Empty title="Ainda sem recordes" sub="As corridas com recordes oficiais ficam aqui." action={<Mini label="Ver todas" onPress={() => setF(0)} />} />
          : <Empty title="Ainda sem corridas" sub="Grava a primeira corrida com o GPS do telefone." action={<Mini label="Nova corrida" href="/nova-corrida" />} />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {list.map((a, i) => {
          const bg = tones[i % tones.length]!;
          const dark = bg === C.ink || bg === C.dk2;
          const fg = dark ? C.paper : C.ink;
          return (
            <Up key={a.id} delay={Math.min(i * 30, 240)} style={{ flexBasis:'47%',flexGrow:1,minWidth:120 }}>
              <Press href={`/actividade?id=${a.id}`} scaleTo={0.96} style={{ minHeight:112,borderRadius:19,backgroundColor:bg,padding:13,justifyContent:'flex-end' }}>
                {i % 3 === 2 ? (
                  <>
                    <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 24, color: fg }}>{dur(a.tempoMovimentoS)}</Text>
                    <Text style={[T.tab, { color: fg }]}>{`${km(a.distanciaM, 1)} km`}</Text>
                  </>
                ) : (
                  <Text style={[T.small, { color: fg, fontFamily: 'Outfit_500Medium' }]} numberOfLines={2}>{`${km(a.distanciaM, 1)} km · ${dayMonth(a.inicio)}`}</Text>
                )}
              </Press>
            </Up>
          );
        })}
      </View>
      {acts.loading && !acts.data ? <Loading /> : null}
    </Screen>
  );
}

/* ═════════════ PF3 · Mensagens ═════════════ */
export function MensagensScreen() {
  const { com } = useLocalSearchParams<{ com?: string }>();
  return <Redirect href={{ pathname: '/comunidade', params: typeof com === 'string' && com ? { com } : { section: 'messages' } }} />;
}
function Conversas() {
  const list = useApi<any[]>('/conversas');
  const [q, setQ] = useState('');
  const people = useApi<any[]>(q.trim().length >= 2 ? `/atletas?q=${encodeURIComponent(q.trim())}` : null);
  const unread = (list.data ?? []).reduce((s, c) => s + c.porLer, 0);
  const href = (c: any) => (c.tipo === 'dm' ? `/mensagens?com=${c.atletaId}` : c.tipo === 'grupo' ? `/grupo-chat?id=${c.chave.slice(6)}` : `/sala?id=${c.chave.slice(5)}`);
  return (
    <Screen back eyebrow={unread ? `${unread} por ler` : 'Tudo lido'} title="Mensagens">
      <TextInput value={q} onChangeText={setQ} placeholder="Procurar pessoas ou marcas" placeholderTextColor={C.faint} style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }]} />
      {q.trim().length >= 2 ? (
        (people.data ?? []).map((a, i) => <Person key={a.id} first={i === 0} name={a.nome} sub={a.utilizador ? `@${a.utilizador}` : undefined} color={a.cor} photo={a.foto} onPress={() => router.push(`/mensagens?com=${a.id}`)} right={<Mini label="Escrever" />} />)
      ) : list.error ? (
        <Problem error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <Loading />
      ) : list.data.length ? (
        list.data.map((c, i) => (
          <Row
            key={c.chave}
            first={i === 0}
            left={c.tipo === 'dm' ? <View style={{ width: 34, height: 34, backgroundColor: c.cor ?? C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { color: C.paper }]}>{c.titulo.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</Text></View> : <IconBox name={c.tipo === 'grupo' ? 'community' : c.tipo === 'act' ? 'message' : 'flag'} />}
            title={c.titulo}
            sub={`${c.tipo === 'dm' ? '' : `${first(c.autor)}: `}${c.ultima}`}
            right={c.porLer ? <St t={String(c.porLer)} tone="o" /> : <Text style={[T.tab, { color: C.muted }]}>{c.em ? when(c.em) : ''}</Text>}
            href={href(c)}
          />
        ))
      ) : (
        <Empty title="Sem conversas" sub="Procura alguém pelo nome para escrever. O chat dos teus grupos e salas também aparece aqui." />
      )}
    </Screen>
  );
}
function Conversa({ com }: { com: string }) {
  const me = useSession((s) => s.userId);
  const other = useApi<any>(`/atletas/${com}`);
  const key = me ? dmKey(me, com) : null;
  const m = useMessages(key);
  return (
    <Screen back eyebrow={other.data?.utilizador ? `@${other.data.utilizador}` : 'Mensagem'} title={other.data?.nome ?? '…'} scroll={false} flush right={<Mini label="Perfil" href={`/atleta?id=${com}`} />}>
      <KAV>
        {m.error ? <View style={{ padding: 16 }}><Problem error={m.error} /></View> : <MessageList items={(m.data ?? []) as Msg[]} empty="Escreve a primeira mensagem." />}
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: C.line }}>
          <Composer onSend={async (t) => (key ? (await sendMessage(key, { texto: t }).catch(() => {}), m.reload()) : undefined)} />
        </View>
      </KAV>
    </Screen>
  );
}

/* ═════════════ FU7 · Aplausos e comentários ═════════════ */
export function ComentariosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useApi<any>(`/actividades/${id}`);
  const m = useMessages(a.data?.desporto === 'corrida' ? `act:${id}` : null, 8000);
  const owner = useApi<any>(a.data?.desporto === 'corrida' && !a.data.eu ? `/atletas/${a.data.atletaId}` : null);
  const me = useSession((s) => s.userId);
  const d = a.data;
  const mine = d?.atletaId === me;
  const clap=useAction(async()=>{if(!d)return;await api(`/actividades/${id}/aplausos`,{method:d.aplausos?.meu?'DELETE':'POST'});haptic('success');a.reload();});
  return (
    <Screen back eyebrow={d ? `${mine ? 'Tu' : owner.data?.nome ?? '…'} · ${when(d.inicio)}` : 'Corrida'} title={d ? `${km(d.distanciaM, 1)} km · ${dur(d.tempoMovimentoS)}` : '…'} footer={d?.desporto==='corrida' ? <CommentComposer onSend={async t=>{await sendMessage(`act:${id}`,{texto:t});m.reload();}}/> : undefined}>
      {!d ? (
        a.error ? <Problem error={a.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <Stats items={[[pace(d.ritmoSKm), 'Ritmo'], [d.fcMedia ? String(d.fcMedia) : '–', 'FC média'], [km(d.distanciaM, 1), 'Km']]} />
          </Up>
          <Up delay={60}>
            <Two>
              <Btn label={`${d.aplausos?.meu ? 'Aplaudiste' : 'Aplaudir'} · ${d.aplausos?.total ?? 0}`} disabled={clap.busy||d.desporto!=='corrida'} onPress={clap.run} />
              <Btn2 label={mine?'Ver corrida':'Ver cartão'} href={mine?`/actividade?id=${id}`:`/cartao?id=${id}`}/>
            </Two>
          </Up>
          <Up delay={120}>
            <Lab>{`Comentários · ${m.data?.length ?? 0}`}</Lab>
            {clap.error?<Problem error={clap.error}/>:null}{m.error?<Problem error={m.error} onRetry={m.reload}/>:m.loading&&!m.data?<Loading/>:<CommentRows items={m.data??[]}/>}
            {m.data && !m.data.length ? <P>Ainda sem comentários.</P> : null}
          </Up>
        </>
      )}
    </Screen>
  );
}

/* ═════════════ FU13 · Sincronização (actividades gravadas sem rede) ═════════════ */
export function SincronizarScreen() {
  const [items, setItems] = useState<{ id: string; desporto: string; inicio: string; distanciaM: number; pontos: number; enviada: boolean }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recent = useApi<any[]>('/actividades', { refocus: false });
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      for (let i = 0; i < 10; i++) {
        const sent = await flush();
        if (!sent) break;
        const remaining = new Set((await pendingList()).map((x) => x.id));
        setItems((cur) => (cur ?? []).map((x) => ({ ...x, enviada: !remaining.has(x.id) })));
        haptic('success');
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    pendingList().then((l) => {
      setItems(l.map((x) => ({ ...x, enviada: false })));
      if (l.length) run();
    }).catch((e) => { setItems([]); setErr((e as Error).message); });
  }, []);
  const left = (items ?? []).filter((x) => !x.enviada).length;
  const done = (items ?? []).length - left;
  // Sem nada por enviar: as últimas actividades, já no servidor.
  const rows = items?.length ? items : (recent.data ?? []).filter((a) => a.desporto === 'corrida').slice(0, 3).map((a) => ({ id: a.id, desporto: a.desporto, inicio: a.inicio, distanciaM: a.distanciaM, pontos: -1, enviada: true }));
  return (
    <Screen back eyebrow={left ? 'Corridas por enviar' : 'Corridas'} title={busy ? 'A sincronizar' : 'Sincronização'} footer={left ? <Btn label={busy ? 'A enviar…' : 'Tentar de novo'} disabled={busy} onPress={run} /> : <Btn label="Ver histórico" href="/publicacoes" />}>
      <GroupMetric title='Sincronização de corridas' value={err?'Não confirmado':items===null?'A consultar':left?`${left} pendentes`:'Tudo sincronizado'} detail={err?'A sincronização não foi concluída':items?.length?`${done} de ${items.length} enviadas`:'Corridas guardadas no dispositivo'} icon='up'/>
      {items === null ? (
        <Loading />
      ) : (
        <>
          <View>
            {rows.map((x, i) => (
              <Row key={x.id} first={i === 0} title={`Corrida${x.distanciaM ? ` · ${km(x.distanciaM, 1)} km` : ''} · ${when(x.inicio)}`} sub={x.pontos >= 0 ? `${num(x.pontos)} pontos GPS` : 'No servidor'} right={<St t={x.enviada ? 'Enviada' : busy ? 'A enviar' : 'Pendente'} tone={x.enviada ? 'g' : 'a'} />} />
            ))}
          </View>
          {items.length ? <Bar pct={(done / items.length) * 100} /> : null}
          {!items.length && recent.error ? <Problem error={recent.error} onRetry={recent.reload} /> : null}
          {!items.length && !recent.data && !recent.error ? <Loading /> : null}
          {!rows.length && recent.data ? <Empty title="Sem corridas por enviar" sub="As corridas gravadas sem rede ficam aqui até serem sincronizadas." /> : null}
          {left ? <Note tone="k">Mantém a ligação à rede até ao fim do envio.</Note> : null}
          {err ? <Problem error={err} /> : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ A8b · Receber prémios (conta para transferências) ═════════════ */
const BANKS = ['BAI', 'BFA', 'BIC', 'BPC', 'Atlântico', 'Sol', 'Keve', 'Outro'];
export function PagamentosScreen() {
  const { conta } = useLocalSearchParams<{ conta?: string }>();
  const cur = useApi<any>('/eu/pagamentos');
  const [iban, setIban] = useState('');
  const [titular, setTitular] = useState('');
  const [banco, setBanco] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!cur.data) return;
    setIban(cur.data.iban ?? '');
    setTitular(cur.data.titular ?? '');
    const i = BANKS.indexOf(cur.data.banco);
    setBanco(i >= 0 ? i : null);
  }, [cur.data]);
  const next = () => (conta ? router.push('/conta/jogos') : router.canGoBack() ? router.back() : router.replace('/perfil'));
  const save = async () => {
    setErr(null);
    try {
      await api('/eu/pagamentos', { method: 'PUT', body: { iban:canonicalIban(iban), titular:titular.trim(), banco: banco === null ? '' : BANKS[banco] } });
      haptic('success');
      setOk(true);
      setTimeout(next, 500);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const fmtIban = iban.replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
  return (
    <Screen back eyebrow={conta ? 'Opcional' : 'Perfil · pagamentos'} title="Receber prémios" step={conta ? 3 : undefined} footer={<Two><Btn2 label="Mais tarde" onPress={next} /><Btn label="Guardar" disabled={!!ibanError(iban) || titular.trim().length < 3 || banco === null} onPress={save} /></Two>}>
      <Up>
        <GroupMetric title="Conta de recebimento" value="IBAN" detail="Bolsas e prémios de marcas são transferidos para esta conta." icon="bank"/>
      </Up>
      <Up delay={60}>
        <Input label="IBAN" validate={ibanError} value={fmtIban} onChangeText={(t) => setIban(t.replace(/\s/g, ''))} placeholder="AO06 ____ ____ ____ ____ ____ _" autoCapitalize="characters" maxLength={33} />
      </Up>
      <Up delay={100}>
        <Input label="Titular" value={titular} onChangeText={setTitular} maxLength={80} />
      </Up>
      <Up delay={140} style={{ gap: 6 }}>
        <Lab>Banco</Lab>
        <Chips options={BANKS} value={banco === null ? [] : [banco]} onChange={(v) => setBanco(v[0] ?? null)} />
      </Up>
      {ok ? <Note tone="g">Guardado.</Note> : <Note tone="g">Podes adicionar ou mudar depois em Perfil · Pagamentos.</Note>}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ PF4 · Patrocina-me (media kit) ═════════════ */
const OFFERS: [string, string, string][] = [
  ['Camisola ou equipamento', 'Visto em todas as corridas do mês', 'run'],
  ['Boné, garrafa ou acessório', 'Nas corridas em grupo', 'gift'],
  ['Fotos e vídeos com o material', 'Instagram e TikTok', 'camera'],
];
export function PatrocinaMeScreen() {
  const me = useApi<any>('/eu');
  const pub = useApi<any>(me.data ? `/atletas/${me.data.id}` : null);
  const acts = useApi<any[]>('/actividades');
  const month = (acts.data ?? []).filter((a) => a.desporto === 'corrida' && Date.now() - +toDate(a.inicio) < 30 * 86_400_000).length;
  const kit = useApi<any>(me.data ? `/atletas/${me.data.id}/media-kit` : null);
  const [prices, setPrices] = useState(['25000', '10000', '15000']);
  const [aceita, setAceita] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (kit.data?.pacotes?.length === 3) setPrices(kit.data.pacotes.map((p: any) => String(p.valorKz)));
  }, [kit.data]);
  const on = aceita ?? !!kit.data?.aceita;
  const save=useAction(async(a=on,preview=false)=>{setSaved(false);await api('/eu/media-kit',{method:'PUT',body:{aceita:a,pacotes:OFFERS.map(([t,sub],i)=>({t,s:sub,valorKz:Number(prices[i])||0}))}});setSaved(true);kit.reload();if(preview)router.push('/media-kit');});
  const text = me.data ? `${me.data.nome} no MUNTU RUN: ${pub.data?.seguidores ?? 0} seguidores, ${month} corridas no último mês. Patrocina-me: camisola ${kz(+prices[0]!)}, acessório ${kz(+prices[1]!)}, conteúdo ${kz(+prices[2]!)}. treinos.muntu.ao/@${me.data.utilizador ?? ''}` : '';
  return (
    <Screen back eyebrow="Patrocínios" title="Media kit" footer={<View style={{ gap: 6 }}><Two><Btn2 label="Pré-visualizar" onPress={()=>!save.busy&&save.run(on,true)} /><Btn label={save.busy?"A guardar…":"Guardar"} disabled={save.busy||!kit.data} onPress={()=>save.run()}/></Two><Two><Btn2 label="Propostas" href="/propostas" /><Btn2 label="Partilhar media kit" onPress={() => shareText(text)} /></Two></View>}>
      <GroupMetric title="Disponível para marcas" value="Media kit" detail="Uso o material da tua marca nas corridas, desafios e eventos." icon="gift"/>
      <View style={{gap:12}}>
        <Up>
          <Stats items={[[String(pub.data?.seguidores ?? '–'), 'Seguidores'], [String(month), 'Corridas/mês'], [String(pub.data?.corridas ?? '–'), 'Corridas']]} />
        </Up>
        <Up delay={80}>
          <Lab>O que uso da marca · preço</Lab>
          {OFFERS.map(([t, s, ic], i) => (
            <Row key={t} first={i === 0} left={<IconBox name={ic as never} />} title={t} sub={s} right={<TextInput accessibilityLabel={`Preço de ${t} em Kz`} value={prices[i]} onChangeText={(v) => setPrices(prices.map((p, j) => (j === i ? v.replace(/\D/g, '') : p)))} keyboardType="number-pad" style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { width: 90, textAlign: 'right', fontFamily: 'Outfit_500Medium', fontSize: 15, color: C.ink, borderBottomWidth: 1, borderColor: C.lineStrong }]} />} />
          ))}
        </Up>
        <GroupToggle title="Aceito patrocínios" sub="O botão Patrocinar aparece no teu perfil após guardar" value={on} disabled={save.busy} onChange={v=>{setAceita(v);setSaved(false);}}/>{save.error?<Problem error={save.error}/>:null}{kit.error?<Problem error={kit.error} onRetry={kit.reload}/>:null}
        {saved ? <Note tone="g">Media kit guardado.</Note> : null}
        <Up delay={140}>
          <Note tone="g">A marca combina contigo no chat e paga-te directamente. O MUNTU não fica com nada.</Note>
        </Up>
      </View>
    </Screen>
  );
}

/* ═════════════ PF5 · Propostas ═════════════ */
export function PropostasScreen() {
  const list = useRooms('proposta');
  const [t, setT] = useState(0);
  const groups = [(r: any) => r.estado === 'aberta' && r.euEstado === 'convidado', (r: any) => r.estado === 'a_decorrer' || (r.estado === 'aberta' && r.euEstado !== 'convidado'), (r: any) => r.estado === 'terminada'];
  const items = (list.data ?? []).filter(groups[t]!);
  const counts = groups.map((g) => (list.data ?? []).filter(g).length);
  return (
    <Screen back eyebrow="Patrocínios" title="Propostas" footer={<Two><Btn2 label="Media kit" href="/patrocina-me" /><Btn label="Receber pagamentos" href="/pagamentos" /></Two>}>
      <SegSimple options={[`Novas ${counts[0]}`, `Activas ${counts[1]}`, `Concluídas ${counts[2]}`]} value={t} onChange={setT} />
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : !list.data?<Loading/>:null}
      {items.map((r, i) => (
        <Up key={r.id} delay={i * 60}>
          <Card style={{borderRadius:21,padding:15}} tone={t === 0 ? 'ink' : 'sand'} href={`/acordo?id=${r.id}`}>
            <Lab color={t === 0 ? C.accent : undefined}>{t === 0 ? 'Nova proposta · abre o chat' : r.estado === 'terminada' ? 'Concluída' : 'Activa'}</Lab>
            <Txt style={T.h3}>{r.dados.marca ?? r.titulo}</Txt>
            <P>{r.titulo}</P>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab>{kz(r.dados.valorKz ?? 0)}</Lab>
              <Lab>{r.dados.responderAte ? `Responder até ${r.dados.responderAte}` : `${(r.dados.entregas ?? []).filter((e: any) => e.feito).length} de ${(r.dados.entregas ?? []).length} entregas`}</Lab>
            </View>
          </Card>
        </Up>
      ))}
      {list.data && !items.length ? <Empty title={['Sem propostas novas', 'Sem acordos activos', 'Ainda nada concluído'][t]!} sub="Partilha o teu media kit: as marcas propõem-te um acordo e falam contigo no chat." action={<Mini label="Media kit" href="/patrocina-me" />} /> : null}
      <Note>Cada proposta abre uma conversa com a marca. O pagamento é feito pela marca para o teu IBAN.</Note>
    </Screen>
  );
}

/* ═════════════ PA4/PF5 · Propor um patrocínio a um atleta (quem representa a marca) ═════════════ */
export function ProporScreen() {
  const { atleta } = useLocalSearchParams<{ atleta: string }>();
  const a = useApi<any>(atleta ? `/atletas/${atleta}` : null);
  const [marca, setMarca] = useState('');
  const [o, setO] = useState('');
  const [valor, setValor] = useState('');
  const [entregas, setEntregas] = useState('Despique de 10 km com a camisola\n2 publicações no Instagram');
  const [ate, setAte] = useState('');
  const [err,setErr]=useState<string|null>(null);
  const [created,setCreated]=useState<string|null>(null),[busy,setBusy]=useState(false);
  const send = async () => {
    if(busy)return;setBusy(true);setErr(null);
    try {
      const r = created?{id:created}:await createRoom({ tipo: 'proposta', titulo: o.trim(), convidados: [atleta], dados: { marca: marca.trim(), valorKz: integerKz(valor)??0, entregas: entregas.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ t, feito: false })), responderAte: ate.trim(), transferencias: [] } });
      setCreated(r.id);
      await sendMessage(`sala:${r.id}`, { tipo: 'proposta', texto: o.trim(), dados: { detalhe: `${kz(integerKz(valor)??0)} · ${marca.trim()}` } });
      haptic('success');
      router.replace(`/acordo?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  return (
    <Screen back eyebrow={a.data ? `Para ${a.data.nome}` : 'Patrocínio'} title="Propor acordo" footer={<Btn label={busy?"A enviar…":created?"Enviar no chat":"Enviar proposta"} disabled={busy||!atleta||!a.data||marca.trim().length<2||o.trim().length<3||!(integerKz(valor)??0)} onPress={send}/>}>
      <GroupMetric title="Proposta para" value={a.data?.nome??"Atleta"} detail="Combina condições e entregas antes de publicar." icon="gift"/>
      {created?<Note>O acordo já foi criado. Reenvia a mensagem ao chat sem duplicar o acordo.</Note>:null}
      <Input label="Marca" value={marca} onChangeText={setMarca} placeholder="SportZone Luanda" maxLength={40} />
      <Input label="O que propões" value={o} onChangeText={setO} placeholder="Camisola SportZone em 4 corridas" maxLength={80} />
      <Two>
        <Input label="Valor" validate={v=>moneyError(v,1)} value={valor} onChangeText={setValor} keyboardType="number-pad" placeholder="120 000 Kz" />
        <Input label="Responder até" value={ate} onChangeText={setAte} placeholder="8 Nov" maxLength={20} />
      </Two>
      <Input label="Entregas (uma por linha)" value={entregas} onChangeText={setEntregas} multiline style={{ minHeight: 80 }} />
      <Note>O atleta aceita ou faz uma contraproposta no chat. Pagas tu directamente para o IBAN do atleta.</Note>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ PF6 · Acordo e pagamento ═════════════ */
export function AcordoScreen() {
 const {id}=useLocalSearchParams<{id:string}>(),q=useRoom(id),r=q.data,pay=useApi<any>('/eu/pagamentos');
 const [confirm,setConfirm]=useState<'transferir'|number|null>(null),[status,setStatus]=useState<string|null>(null);
 const action=useAction(async(fn:()=>Promise<void>)=>{setStatus(null);await fn();q.reload()});
 if(!r)return <Screen back eyebrow="Patrocínio" title="Acordo">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
 const brandSide=r.gerir,me=r.membros.find(m=>m.eu),athlete=r.membros.find(m=>m.papel!=='organizador');
 const accepted=r.estado==='a_decorrer'||r.estado==='terminada'||r.membros.some(m=>m.papel!=='organizador'&&m.estado==='pronto');
 const editable=accepted&&r.estado!=='terminada'&&r.estado!=='cancelada',entregas:{t:string;feito:boolean;quando?:string}[]=r.dados.entregas??[],transf:{valorKz:number;em:string}[]=r.dados.transferencias??[],got:number[]=athlete?.dados.recebidas??[],total=Number(r.dados.valorKz??0),sent=transf.reduce((sum,t)=>sum+Number(t.valorKz),0),next=Math.min(Math.max(0,total-sent),transf.length?Math.max(0,total-sent):Math.ceil(total/2));
 const notify=async(texto:string)=>{try{await sendMessage(`sala:${id}`,{texto})}catch(e){setStatus('A ação foi registada; não foi possível enviar o aviso no chat.')}};
 const accept=()=>action.run(async()=>{if(!me||brandSide||accepted||r.estado!=='aberta')return;await patchMember(r.id,me.atletaId,{estado:'pronto'});await notify('Aceito a proposta.');haptic('success');});
 const toggle=(i:number)=>action.run(async()=>{if(!brandSide||!editable)return;const n=entregas.map((e,j)=>j===i?{...e,feito:!e.feito,quando:e.feito?undefined:new Date().toISOString()}:e);await patchRoom(r.id,{dados:{entregas:n},estado:r.estado==='aberta'?'a_decorrer':r.estado});});
 const transfer=()=>action.run(async()=>{if(!brandSide||!editable||next<=0)return;await patchRoom(r.id,{dados:{transferencias:[...transf,{valorKz:next,em:new Date().toISOString()}]},estado:'a_decorrer'});setConfirm(null);await notify(`Declarei o envio de ${kz(next)} para o teu IBAN. Confirma quando receberes.`);});
 const received=(i:number)=>action.run(async()=>{if(!me||brandSide||got.includes(i)||!transf[i])return;await patchMember(r.id,me.atletaId,{dados:{recebidas:[...got,i]}});setConfirm(null);await notify(`Confirmo ter recebido ${kz(transf[i]!.valorKz)}. Obrigado!`);router.push(`/pagamento-recebido?id=${r.id}&i=${i}`);});
 const canAccept=!!me&&!brandSide&&!accepted&&r.estado==='aberta';
 return <Screen back eyebrow={r.dados.marca??'Marca'} title="Acordo de patrocínio" footer={<Two><Btn2 label="Abrir chat" href={`/sala-chat?id=${r.id}`}/>{canAccept?<Btn label="Aceitar proposta" disabled={action.busy} onPress={accept}/>:brandSide&&editable&&next>0?<Btn label="Declarar transferência" disabled={action.busy} onPress={()=>setConfirm('transferir')}/>:<Btn label="Ver propostas" href="/propostas"/>}</Two>}>
  <GroupMetric title={r.estado==='cancelada'?'Acordo cancelado':accepted?'Acordo aceite':'Proposta pendente'} value={kz(total)} detail={r.titulo} icon="gift"/>
  <GroupDetails rows={[[ 'Marca',r.dados.marca??'—'],['Atleta',athlete?.nome??'—'],['Recebimento',brandSide?'Direto ao atleta':pay.data?.iban?`${pay.data.iban.slice(0,8)} **** ${pay.data.iban.slice(-4)}`:'Falta o IBAN'],['Transferências declaradas',kz(sent)]]}/>
  {!brandSide&&!pay.data?.iban?<GroupAction title="Adicionar IBAN" subtitle="Conta para receber" icon="bank" href="/pagamentos"/>:null}
  <GroupSection title="Entregas" detail={`${entregas.filter(e=>e.feito).length} de ${entregas.length} concluídas`}>{entregas.map((e,i)=><GroupAction key={i} title={e.t} subtitle={e.feito?'Concluída':'Por fazer'} icon={e.feito?'check':'clock'} disabled={!brandSide||!editable||action.busy} onPress={()=>toggle(i)}/>)}{!entregas.length?<Empty title="Ainda sem entregas"/>:null}</GroupSection>
  <GroupSection title="Transferências" detail="Registo manual entre marca e atleta, sem movimentar fundos na MUNTU.">{transf.map((t,i)=><GroupPanel key={i}><Text style={groupText(18,500)}>{kz(t.valorKz)}</Text><Text style={groupText(12,400,C.muted)}>{got.includes(i)?'Recebimento confirmado pelo atleta':'Envio declarado pela marca · aguarda confirmação'}</Text>{!brandSide&&!got.includes(i)?<Btn2 label="Confirmar recebimento" onPress={()=>setConfirm(i)}/>:null}</GroupPanel>)}{!transf.length?<Empty title="Sem transferências declaradas"/>:null}</GroupSection>
  {confirm!==null?<GroupPanel><Text style={groupText(17,500)}>{confirm==='transferir'?`Declarar envio de ${kz(next)}?`:`Confirmas que recebeste ${kz(transf[confirm]?.valorKz??0)}?`}</Text><P>Confirma apenas se a operação bancária externa realmente aconteceu.</P><Two><Btn2 label="Cancelar" onPress={()=>setConfirm(null)}/><Btn label="Confirmar" disabled={action.busy} onPress={()=>confirm==='transferir'?transfer():received(confirm)}/></Two></GroupPanel>:null}
  {action.error?<Problem error={action.error}/>:null}{status?<Note tone="a">{status}</Note>:null}
 </Screen>;
}

/* ═════════════ PF7 · Chat de uma sala (marca, despique, Foge!, corrida em grupo) ═════════════ */
export function SalaChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/comunidade', params: typeof id === 'string' && id ? { sala: id } : {} }} />;
}

/* ═════════════ PF8 · Pagamento recebido ═════════════ */
export function PagamentoRecebidoScreen() {
 const {id,i}=useLocalSearchParams<{id:string;i?:string}>();
 const r=useRoom(id),n=Number(i??0),t=r.data?.dados.transferencias?.[n],[busy,setBusy]=useState(false),[error,setError]=useState('');
 const confirmed=!!r.data?.membros.find(m=>m.eu)?.dados.recebidas?.includes(n);
 const thank=async()=>{if(busy)return;setBusy(true);setError('');try{await sendMessage(`sala:${id}`,{texto:'Obrigado! 🙌'});router.replace(`/sala-chat?id=${id}`);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false)}};
 return <Screen back eyebrow={r.data?.dados.marca??'Patrocínio'} title="Transferência" footer={<Two><Btn2 label="Ver acordo" href={`/acordo?id=${id}`}/><Btn label={busy?'A enviar…':'Agradecer no chat'} disabled={!t||!confirmed||busy} onPress={thank}/></Two>}>
  {r.error?<Problem error={r.error}/>:!r.data?<Loading/>:t?<><GroupMetric title={confirmed?'Recebimento declarado':'Envio declarado pela marca'} value={kz(t.valorKz)} detail={`${n+1}.ª de ${r.data?.dados.transferencias?.length??1} transferências`} icon="bank"/><GroupDetails rows={[[ 'Marca',r.data.dados.marca??'—'],['Destino','IBAN registado · operação externa'],['Valor',kz(t.valorKz)]]}/></>:<Empty title="Transferência indisponível"/>}
  {error?<Problem error={error}/>:null}
 </Screen>
}
