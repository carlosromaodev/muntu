import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import qrcode from 'qrcode-generator';
import { C, T } from '../theme';
import { AthleteListRow, RunnerSearch, RunnerSegment, RunnerSection, RunnerTile } from './athlete-ui';
import { haptic } from '../motion';
import { sound } from '../sound';
import { say } from '../voice';
import { cell, Av, Bar, Big, Btn, Btn2, Card, Empty, Input, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { RingProgress } from '../map';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { Icon } from '../brand';
import { QrScanner } from '../qr';
import { Person } from '../kit';
import { Recorder } from './monitorizar2';
import { useHere } from './tabs';
import { api, uuidv7, useSession } from '../lib/api';
import { useAction,useApi } from '../lib/query';
import {GroupAction,GroupPanel,GroupMetric,GroupDetails,GroupSection,GroupToggle,Stat,groupText} from './group-design';
import { isRoomKind } from '../lib/rooms';
import { closesIn, dayMonth, dec, dur, first, initials, km, METRIC, num, pace, weekday, when } from '../lib/fmt';
import { lastResult } from '../lib/pending';
import { LUANDA, toLL, type LL } from '../lib/geo';

/* ═════════════ TE1 · Mapa de territórios (real, da temporada do mês) ═════════════ */
export function TerritorioScreen() {
  const here = useHere();
  const [center, setCenter] = useState<LL | null>(null);
  const c = center ?? here;
  const q = c ? `lat=${c.latitude.toFixed(4)}&lng=${c.longitude.toFixed(4)}` : null;
  const map = useApi<TerritoryFC & { temporada: string }>(q ? `/territorio?${q}` : null);
  const mine = useApi<any>('/territorio/meu');
  const board = useApi<any>(q ? `/territorio/classificacao?${q}` : null);
  const feats = [...(map.data?.features ?? [])].sort((a, b) => b.properties.km2 - a.properties.km2);
  const myPos = board.data?.lista?.findIndex((x: any) => x.eu);
  return (
    <Screen
      back
      eyebrow={map.data ? `Temporada de ${monthName(map.data.temporada)} · ${feats.length} atleta${feats.length === 1 ? '' : 's'} no mapa` : 'Território'}
      title="Território"
      footer={
        <Two>
          <Btn2 label="Classificação" href={q ? `/territorio/classificacao?${q}` : '/territorio/classificacao'} />
          <Btn label="Fechar um círculo" href="/territorio/fechar" />
        </Two>
      }
    >
      <Up style={{borderRadius:22,overflow:"hidden",borderWidth:1,borderColor:C.line}}>
        {c ? <RealMap height={300} center={c} zoom={14} me={here} territory={map.data} onRegion={(r) => (Math.abs(r.latitude - c.latitude) > 0.02 || Math.abs(r.longitude - c.longitude) > 0.02 ? setCenter(r) : null)} /> : <Loading label="A procurar a tua posição" />}
      </Up>
      {map.error ? <Problem error={map.error} onRetry={map.reload} /> : null}
      <Up delay={80}>
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          {feats.slice(0, 8).map((f) => (
            <Press key={f.properties.atletaId} feedback={false} href={f.properties.eu ? undefined : `/atleta?id=${f.properties.atletaId}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 10, height: 10, backgroundColor: f.properties.cor }} />
              <Text style={{ fontFamily: f.properties.eu ? 'Outfit_600SemiBold' : 'Outfit_400Regular', fontSize: 11, color: f.properties.eu ? C.ink : C.grey }}>{`${first(f.properties.nome)} · ${dec(f.properties.km2, 2)}`}</Text>
            </Press>
          ))}
        </View>
      </Up>
      <Up delay={160}>
        <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}><Stat label="Círculos teus" value={mine.data?.circulos}/><Stat label="km²" value={mine.data?dec(mine.data.km2,2):undefined}/><Stat label="No bairro" value={myPos!=null&&myPos>=0?`${myPos+1}.º`:undefined}/></View>
      </Up>
      <Up delay={200}>
        <View style={{gap:8}}>
          <GroupAction title="O meu território" icon="territory" href="/territorio/meu"/><GroupAction title="Histórico" icon="clock" href="/territorio/historico"/><GroupAction title="A minha cor" icon="edit" href="/territorio/cor"/>
        </View>
      </Up>
      <Up delay={240}>
        <GroupAction title="Como se conquista" subtitle="Fecha um percurso de pelo menos 800 m" icon="book" href="/territorio/regras"/>
      </Up>
    </Screen>
  );
}
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthName = (s: string) => MONTHS[Number(s.slice(5, 7)) - 1] ?? s;

/* ═════════════ TE2 + TE9 · Regras e segurança ═════════════ */
export function TerritorioRegrasScreen() {
  return (
    <Screen back eyebrow="Território · regras do jogo" title="Fecha o círculo" footer={<Btn label="Começar a correr" href="/territorio/fechar" />}>
      <Up>
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <RingProgress size={180} pct={0.86} track={C.lineStrong} />
          <View style={{ position: 'absolute', top: 70, alignItems: 'center' }}>
            <Icon name="territory" size={40} color={C.accent} />
          </View>
        </View>
      </Up>
      <Up delay={80} style={{ gap: 7 }}>
        {[
          'Corre um percurso que volte ao ponto de partida, a menos de 50 m.',
          'A área dentro do círculo passa a ser tua e fica com a tua cor.',
          'Perímetro mínimo 800 m. Máximo 1 km² por círculo.',
          'Se alguém fechar um círculo por cima do teu, fica com a parte em comum.',
        ].map((t) => (
          <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ width: 6, height: 6, marginTop: 7, backgroundColor: C.accent }} />
            <Txt style={[T.p, { flex: 1 }]}>{t}</Txt>
          </View>
        ))}
      </Up>
      <Up delay={160}>
        <Lab>Joga seguro</Lab>
        <GroupDetails rows={[['Vias sem passeio e vias rápidas', 'Não contam'], ['Acima de 20 km/h', 'Não conta'], ['Entre 22:00 e 05:00', 'Sem mudanças'], ['500 m à volta de casa', 'Nunca aparecem']]} />
      </Up>
    </Screen>
  );
}


/* ═════════════ TE3 · A fechar o círculo: gravação com o GPS em modo território ═════════════ */
export function TerritorioFecharScreen() {
  return <Recorder mode="territorio" sport="corrida" />;
}

/* ═════════════ TE4 · Círculo fechado ═════════════ */
export function TerritorioConquistadoScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const a = useApi<any>(id ? `/actividades/${id}` : null, { refocus: false });
  const t = lastResult.id === id ? lastResult.data?.territorio : null;
  const route: LL[] = (a.data?.percurso ?? []).map(toLL);
  const map = useApi<TerritoryFC>(route.length ? `/territorio?lat=${route[0]!.latitude.toFixed(4)}&lng=${route[0]!.longitude.toFixed(4)}` : null, { refocus: false });
  useEffect(() => {
    if (t?.conquistado) {
      haptic('success');
      say({ chave: 'terr-conquistado' }, { ttl: 30_000 });
    }
  }, []);
  if (!id || !a.data) {
    return (
      <Screen back eyebrow="Território" title="Círculo">
        {!id ? <Empty title="Escolhe uma corrida no histórico" action={<Mini label="Ver histórico" href="/territorio/historico" />} /> : a.error ? <Problem error={a.error} onRetry={a.reload} /> : <Loading />}
      </Screen>
    );
  }
  return (
    <Screen
      back
      eyebrow={when(a.data.inicio)}
      title={t?.conquistado ? 'Território teu' : 'Percurso da corrida'}
      footer={
        <Two>
          <Btn2 label="Partilhar" href={`/territorio/partilhar?id=${id}`} />
          <Btn label="Ver o meu território" href="/territorio/meu" />
        </Two>
      }
    >
      <Up>{route.length ? <RealMap height={220} territory={map.data} route={route} start={route[0]} fit={route} /> : <P>Esta corrida não tem um percurso visível.</P>}</Up>
      <Mini label="Ver a corrida" onPress={() => router.replace({ pathname: '/actividade', params: { id: id!, novo: '1' } })} />
      {t?.conquistado ? (
        <>
          <Up delay={80}>
            <Card tone="orange">
              <Lab color={C.ink}>Conquistaste</Lab>
              <Big n={dec(t.km2, 2)} unit="km²" size={72} />
              <P color={C.ink}>{`${t.celulas} células · perímetro ${km(t.perimetroM, 1)} km`}</P>
            </Card>
          </Up>
          <Up delay={160}>
            <KV
              rows={[
                ['Posição no bairro', t.classificacao?.depois ? `${t.classificacao.depois}.º${t.classificacao.antes && t.classificacao.antes !== t.classificacao.depois ? ` (eras ${t.classificacao.antes}.º)` : ''}` : '–'],
                ...((t.tiraste ?? []).map((x: any) => [`Tiraste a ${first(x.nome)}`, `${dec(x.km2, 2)} km²`]) as [string, string][]),
                ['Pontos', lastResult.data?.pontosGanhos ? `+${lastResult.data.pontosGanhos}` : 'Sem pontos extra hoje'],
              ]}
            />
          </Up>
        </>
      ) : (
        <Up delay={80}>
          <P>Podes consultar os teus círculos no mapa do território.</P>
        </Up>
      )}
    </Screen>
  );
}

/* ═════════════ TE8 · Classificação do bairro ═════════════ */
export function TerritorioClassificacaoScreen() {
  const p = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const here = useHere();
  const c = p.lat&&p.lng&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng))?{latitude:Number(p.lat),longitude:Number(p.lng)}:here;
  const q = useApi<any>(c ? `/territorio/classificacao?lat=${c.latitude.toFixed(4)}&lng=${c.longitude.toFixed(4)}&tipo=atletas` : null);
  return (
    <Screen back eyebrow={q.data ? `Temporada de ${monthName(q.data.temporada)} · o teu bairro e à volta` : 'Território'} title="Classificação">
      <Up>
        {q.data ? (
          q.data.lista.length ? (
            q.data.lista.map((x: any, i: number) => <Row key={x.atletaId ?? x.nome} first={i === 0} left={<Av t={String(x.pos)} me={x.eu} color={x.eu ? undefined : x.cor} />} title={x.nome} sub={`${dec(x.km2, 2)} km²`} href={x.atletaId && !x.eu ? `/atleta?id=${x.atletaId}` : undefined} />)
          ) : (
            <Empty title="Ninguém tem território aqui este mês" sub="Sê a primeira pessoa: fecha um círculo." action={<Mini label="Fechar um círculo" filled href="/territorio/fechar" />} />
          )
        ) : q.error ? (
          <Problem error={q.error} onRetry={q.reload} />
        ) : (
          <Loading />
        )}
      </Up>
    </Screen>
  );
}

/* ═════════════ FU6 · Feed ═════════════ */
export function FeedScreen() {
 return <Redirect href="/comunidade?section=feed"/>;
}

/* ═════════════ FU1 · Atletas: procurar e perfil ═════════════ */
export function AtletaScreen(){
 const {id}=useLocalSearchParams<{id?:string}>();
 return id?<Redirect href={{pathname:'/atleta',params:{id}}}/>:<AtletaProcura/>;
}
export function AtletaProcura(){
 const [q,setQ]=useState(''),[term,setTerm]=useState(''),[tab,setTab]=useState(0),[busy,setBusy]=useState<string|null>(null),[notice,setNotice]=useState<string|null>(null);
 const me=useSession(x=>x.userId);
 useEffect(()=>{const timer=setTimeout(()=>setTerm(q.trim()),250);return()=>clearTimeout(timer);},[q]);
 const list=useApi<any[]>(`/atletas?q=${encodeURIComponent(term)}`);
 const rows=(Array.isArray(list.data)?list.data:[]).filter(a=>a.id!==me).filter(a=>tab===1?a.segues&&a.segueTe:tab===2?a.segues:true);
 const follow=async(a:any)=>{if(busy)return;setBusy(a.id);setNotice(null);try{await api(`/atletas/${a.id}/seguir`,{method:a.segues?'DELETE':'POST'});list.reload();haptic('success');}catch(e){setNotice((e as Error).message);}finally{setBusy(null);}};
 return <Screen back eyebrow="Comunidade" title="Encontrar atletas" footer={<Btn2 label="Convidar um amigo" href="/convidar"/>}>
   <View style={{backgroundColor:C.ink,borderRadius:26,padding:18,gap:10}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Icon name="community" color={C.accent} size={25}/><Text style={[T.lab,{color:C.dkMuted}]}>MUNTU RUN · CONEXÕES</Text></View><Text style={{fontFamily:'Outfit_500Medium',fontSize:23,lineHeight:28,color:C.paper}}>Corre melhor em comunidade.</Text><Text style={{...T.small,color:C.dkMuted}}>Descobre outros corredores, segue-os e começa uma conversa ou desafio.</Text></View>
   <RunnerSearch value={q} onChange={setQ}/>
   <RunnerSegment items={['Todos','Amigos','A seguir']} selected={tab} onChange={setTab}/>
   {notice?<Problem error={notice}/>:null}{list.error?<Problem error={list.error} onRetry={list.reload}/>:!list.data?<Loading/>:rows.length?<RunnerSection title={term?'Resultados':tab===1?'Os teus amigos':tab===2?'Atletas a seguir':'Atletas'} eyebrow={`${rows.length} encontrados`}>{rows.map(a=><AthleteListRow key={a.id} person={a} sub={a.segues&&a.segueTe?'Amigos MUNTU':a.segueTe?'Segue-te':a.segues?'A seguir':a.cidade} following={!!a.segues} busy={busy===a.id} onFollow={()=>follow(a)} onOpen={()=>router.push(`/atleta?id=${a.id}`)}/>)}</RunnerSection>:<Empty title={term?'Ninguém com esse nome':'Ainda não há atletas nesta lista'} sub="Experimenta outra pesquisa ou convida um amigo."/>}
   <RunnerTile label="Explorar grupos" icon="community" desc="Encontra quem corre contigo" href="/grupos-explorar"/>
 </Screen>;
}

/* ═════════════ FU2 · Convidar (QR com o código pessoal) ═════════════ */
function QR({ text, size = 200 }: { text: string; size?: number }) {
  const m = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    return { n, dark: (x: number, y: number) => q.isDark(y, x) };
  }, [text]);
  const cell = Math.floor(size / m.n);
  return (
    <View style={{ backgroundColor: '#fff', padding: 12 }}>
      {Array.from({ length: m.n }, (_, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {Array.from({ length: m.n }, (_, x) => (
            <View key={x} style={{ width: cell, height: cell, backgroundColor: m.dark(x, y) ? C.ink : '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}
export function ConvidarScreen() {
  const inv = useApi<any>('/convites/meu', { refocus: false });
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const accept=useAction(async()=>{await api(`/convites/${code}/aceitar`,{method:'POST'});haptic('success');setMsg('Convite aceite.');inv.reload();});
  const text = inv.data ? `Corre comigo no MUNTU RUN. Código ${inv.data.codigo} · ${inv.data.link}` : '';
  return (
    <Screen back eyebrow="Convidar amigos" title="Traz alguém">
      {inv.data ? (
        <>
          <GroupPanel><View style={{alignItems:"center"}}>
            <QR text={inv.data.link} size={190} />
          </View></GroupPanel>
          <Up delay={80}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Lab>O teu código</Lab>
              <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34, letterSpacing: 6 }}>{inv.data.codigo}</Txt>
            </View>
          </Up>
          <Up delay={160}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn2 label="Partilhar" style={{ flex: 1 }} onPress={() => Share.share({ message: text }).catch(() => {})} />
              <Btn2 label="Copiar" style={{ flex: 1 }} onPress={async () => (await Clipboard.setStringAsync(text), haptic('success'), setMsg('Copiado.'))} />
            </View>
          </Up>
          <Up delay={240}>
            <P>Quem entrar com o teu código fica logo teu amigo, e tu ganhas 50 pontos por cada pessoa.</P>
            <KV rows={[['Aceites', String(inv.data.aceites)]]} />
          </Up>
        </>
      ) : inv.error ? (
        <Problem error={inv.error} onRetry={inv.reload} />
      ) : (
        <Loading />
      )}
      <Up delay={300} style={{ gap: 8 }}>
        <Lab>Recebeste um código?</Lab>
        {scan ? (
          <QrScanner hint="Aponta para o QR do convite" accept={(raw) => raw.toUpperCase().match(/(?:\/C\/)?([A-Z0-9]{6})\s*$/)?.[1] ?? null} onCode={(c) => (setCode(c), setScan(false))} />
        ) : (
          <Mini label="Ler o QR de um amigo" onPress={() => setScan(true)} />
        )}
        <Input label="Código de um amigo" value={code} onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="ZM4P63" autoCapitalize="characters" />
        <Btn label={accept.busy?'A aceitar…':'Usar código'} disabled={accept.busy||code.length!==6} onPress={accept.run}/>
        {accept.error?<Problem error={accept.error}/>:null}
      </Up>
      {msg ? <Note tone={msg.startsWith('Convite aceite') || msg === 'Copiado.' ? 'g' : 'a'}>{msg}</Note> : null}
    </Screen>
  );
}

/* ═════════════ FU3 · Grupos: os meus, descobrir, criar, entrar por código, aprovar ═════════════ */
export function GrupoScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string }>();
  if (p.id) return <GrupoDetalhe id={p.id} />;
  return <Grupos startCreating={!!p.criar} />;
}
function Grupos({ startCreating }: { startCreating: boolean }) {
  const mine = useApi<any[]>('/grupos');
  const disc = useApi<any[]>('/grupos/descobrir');
  const [creating, setCreating] = useState(startCreating);
  const [name, setName] = useState('');
  const [entry, setEntry] = useState(0);
  const [rank, setRank] = useState(true);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const create = async () => {
    setMsg(null);
    try {
      const g = await api('/grupos', { method: 'POST', body: { nome: name.trim(), tipos: ['corrida'], entrada: ['publica', 'aprovacao', 'convite'][entry], rankingInterno: rank } });
      haptic('success');
      router.replace({ pathname: '/grupo', params: { id: g.id } });
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  if (creating)
    return (
      <Screen back={() => setCreating(false)} eyebrow="Comunidade" title="Criar grupo" footer={<Btn label="Criar grupo" disabled={name.trim().length < 3} onPress={create} />}>
        <Up>
          <Input label="Nome" value={name} onChangeText={setName} placeholder="Corredores do Kilamba" maxLength={60} />
        </Up>
        <Up delay={80} style={{ gap: 6 }}>
          <Lab>Quem pode entrar</Lab>
          <Seg options={['Todos', 'Com aprovação', 'Só convite']} value={entry} onChange={setEntry} />
        </Up>
        <Up delay={160}>
          <Toggle title="Ranking interno" sub="Mensal, só entre membros" value={rank} onChange={setRank} />
        </Up>
        {msg ? <Problem error={msg} /> : null}
      </Screen>
    );
  return (
    <Screen back eyebrow="Comunidade" title="Grupos" footer={<Btn label="Criar grupo" onPress={() => setCreating(true)} />}>
      <Up>
        <Lab>Os teus</Lab>
        {mine.data ? (
          mine.data.length ? (
            mine.data.map((g, i) => <Row key={g.id} first={i === 0} left={<Av t={initials(g.nome)} />} title={g.nome} sub={`${g.membros} membros${g.estado !== 'activo' ? ' · à espera de aprovação' : ''}`} href={`/grupo?id=${g.id}`} />)
          ) : (
            <P>Ainda não estás em nenhum grupo.</P>
          )
        ) : (
          <Loading />
        )}
      </Up>
      <Up delay={80} style={{ gap: 8 }}>
        <Lab>Entrar com código</Lab>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input label="Código do grupo" value={code} onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="LVAES8" autoCapitalize="characters" />
          </View>
          <Mini
            label="Entrar"
            filled
            onPress={async () => {
              setMsg(null);
              try {
                const r = await api(`/grupos/codigo/${code}/entrar`, { method: 'POST' });
                haptic('success');
                router.push({ pathname: '/grupo', params: { id: r.grupoId } });
              } catch (e) {
                setMsg((e as Error).message);
              }
            }}
          />
        </View>
        {msg ? <Problem error={msg} /> : null}
      </Up>
      <Up delay={160}>
        <Lab>Descobrir</Lab>
        {disc.data ? (
          disc.data.length ? (
            disc.data.map((g, i) => <Row key={g.id} first={i === 0} left={<Av t={initials(g.nome)} />} title={g.nome} sub={`${g.membros} membros · ${g.entrada === 'publica' ? 'entrada livre' : 'com aprovação'}`} href={`/grupo?id=${g.id}`} />)
          ) : (
            <P>Não há outros grupos abertos.</P>
          )
        ) : (
          <Loading />
        )}
      </Up>
    </Screen>
  );
}
function GrupoDetalhe({ id }: { id: string }) {
  const g = useApi<any>(`/grupos/${id}`);
  const admin = g.data?.eu && g.data.eu.estado === 'activo' && g.data.eu.papel !== 'membro';
  const pend = useApi<any[]>(admin ? `/grupos/${id}/pedidos` : null);
  const rank = useApi<any>(g.data?.eu?.estado === 'activo' && g.data.rankingInterno ? `/rankings?tipo=consistencia&grupoId=${id}` : null);
  const [msg, setMsg] = useState<string | null>(null);
  const d = g.data;
  const join = async () => {
    try {
      const r = await api(`/grupos/${id}/entrar`, { method: 'POST', body: {} });
      haptic('success');
      setMsg(r.estado === 'pendente' ? 'Pedido enviado. Quem gere o grupo vai aprovar.' : 'Entraste no grupo.');
      g.reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <Screen back eyebrow={d ? `${d.membros} membros · ${d.entrada === 'publica' ? 'entrada livre' : d.entrada === 'aprovacao' ? 'com aprovação' : 'só convite'}` : 'Grupo'} title={d?.nome ?? '…'} footer={d && !d.eu ? <Btn label={d.entrada === 'aprovacao' ? 'Pedir para entrar' : 'Entrar'} onPress={join} /> : undefined}>
      {!d ? (
        g.error ? <Problem error={g.error} /> : <Loading />
      ) : (
        <>
          {d.eu?.estado === 'pendente' ? <Note tone="a">O teu pedido está à espera de aprovação.</Note> : null}
          {msg ? <Note tone="g">{msg}</Note> : null}
          {d.codigoConvite ? (
            <Up>
              <Card>
                <Lab>Código de convite</Lab>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 30, letterSpacing: 5 }}>{d.codigoConvite}</Txt>
                  <Mini label="Partilhar" onPress={() => Share.share({ message: `Entra no grupo ${d.nome} no MUNTU RUN com o código ${d.codigoConvite}` }).catch(() => {})} />
                </View>
              </Card>
            </Up>
          ) : null}
          {pend.data?.length ? (
            <Up delay={80}>
              <Lab>Pedidos para entrar</Lab>
              {pend.data.map((p, i) => (
                <Row
                  key={p.atletaId}
                  first={i === 0}
                  left={<Av t={initials(p.nome)} />}
                  title={p.nome}
                  right={
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <Mini label="Recusar" onPress={async () => (await api(`/grupos/${id}/pedidos/${p.atletaId}/decisao`, { method: 'POST', body: { aprovar: false } }).catch(() => {}), pend.reload(), g.reload())} />
                      <Mini label="Aprovar" filled onPress={async () => (await api(`/grupos/${id}/pedidos/${p.atletaId}/decisao`, { method: 'POST', body: { aprovar: true } }).catch(() => {}), haptic('success'), pend.reload(), g.reload())} />
                    </View>
                  }
                />
              ))}
            </Up>
          ) : null}
          {rank.data ? (
            <Up delay={160}>
              <Lab>{`Ranking do mês · dias de corrida`}</Lab>
              {rank.data.lista.length ? rank.data.lista.map((r: any, i: number) => <Row key={r.atletaId} first={i === 0} left={<Av t={String(r.pos)} me={r.eu} />} title={r.nome} sub={r.detalhe} right={<Txt style={T.value}>{String(r.valor)}</Txt>} />) : <P>Ainda ninguém correu este mês.</P>}
            </Up>
          ) : null}
          <Up delay={240}>
            <KV rows={[['Tipos', (d.tipos ?? []).join(' · ') || '–'], ['Ranking interno', d.rankingInterno ? 'Sim' : 'Não'], ['Membros criam desafios', d.membrosCriamDesafios ? 'Sim' : 'Não']]} />
          </Up>
        </>
      )}
    </Screen>
  );
}

/* ═════════════ FU11 · Calendário: semana, mês e lista ═════════════ */
const WD = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
type CalItem = { id: string; tipo: string; titulo: string; sub: string; quando: string; estado: 'inscrito' | 'a_tua_vez' | 'talvez' | 'ver'; link: string };
export function CalendarioScreen() {
  const q = useApi<CalItem[]>('/calendario?dias=45');
  const me = useApi<any>('/eu', { refocus: false });
  const [view, setView] = useState(0);
  const [offset,setOffset]=useState(0);
  const [day, setDay] = useState<string | null>(null);
  const now = new Date();
  const list = (q.data ?? []).filter((item) =>
    (isRoomKind(item.tipo) || ['corrida','estafeta','treino','territorio'].includes(item.tipo))&&Number.isFinite(Date.parse(item.quando))&&new Date(item.quando).getTime()>=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),
  ).sort((a,b)=>Date.parse(a.quando)-Date.parse(b.quando));
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const week = list.filter((x) => new Date(x.quando).getTime() - now.getTime() < 7 * 86_400_000);
  const later = list.filter((x) => new Date(x.quando).getTime() - now.getTime() >= 7 * 86_400_000);
  const state = (x: CalItem) =>
    x.estado === 'inscrito' ? <St t={me.data?.sexo === 'm' ? 'Inscrito' : 'Inscrita'} tone="g" /> : x.estado === 'a_tua_vez' ? <St t="A tua vez" tone="a" /> : x.estado === 'talvez' ? <St t="Talvez" tone="m" /> : <Mini label="Ver" href={x.link} />;
  const row = (x: CalItem, i: number, av: string) => <Row key={x.id} first={i === 0} left={<Av t={av} />} title={x.titulo} sub={x.sub} right={state(x)} href={x.link} />;
  // Mês: grelha de segunda a domingo; os dias com coisas marcadas têm um ponto laranja.
  const first0 = new Date(now.getFullYear(), now.getMonth()+offset, 1);
  const lead = (first0.getDay() + 6) % 7;
  const inMonth = new Date(first0.getFullYear(), first0.getMonth() + 1, 0).getDate();
  const byDay = new Map<string, CalItem[]>();
  for (const x of list) byDay.set(key(new Date(x.quando)), [...(byDay.get(key(new Date(x.quando))) ?? []), x]);
  const picked = day ? byDay.get(day) ?? [] : [];
  return (
    <Screen back eyebrow={`${MONTHS[now.getMonth()]} ${now.getFullYear()}`} title="Calendário">
      <GroupMetric title="Agenda de corrida" value={`${list.length} eventos`} detail="Próximas provas, treinos em grupo e desafios" icon="calendar"/>
      <Seg options={['Semana', 'Mês', 'Lista']} value={view} onChange={(v) => (setView(v), setDay(null))} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {!q.data && !q.error ? <Loading /> : null}
      {q.data && view === 2 ? (
        <>
          {week.length ? <View><Lab>Esta semana</Lab><View style={{ height: 12 }} />{week.map((x, i) => row(x, i, WD[new Date(x.quando).getDay()]!))}</View> : null}
          {later.length ? <View><Lab>Próximas</Lab><View style={{ height: 12 }} />{later.map((x, i) => row(x, i, String(new Date(x.quando).getDate())))}</View> : null}
          {!list.length ? <Empty title="Nada marcado" sub="Aqui aparecem as provas, os desafios e as corridas em grupo." /> : null}
        </>
      ) : null}
      {q.data && view === 0 ? (
        <View>
          {Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)).map((d, i) => {
            const xs = byDay.get(key(d)) ?? [];
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 12, padding:12,borderRadius:18,borderWidth:1,borderColor:C.line,marginBottom:7 }}>
                <View style={{ width: 34, alignItems: 'center' }}>
                  <Lab color={i === 0 ? C.accent : undefined}>{WD[d.getDay()]}</Lab>
                  <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 21 }}>{d.getDate()}</Txt>
                </View>
                <View style={{ flex: 1, gap: 6, justifyContent: 'center' }}>
                  {xs.length ? xs.map((x) => (
                    <Press key={x.id} href={x.link} style={{ gap: 1 }}>
                      <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{x.titulo}</Txt>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{x.sub}</Text>
                    </Press>
                  )) : <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.faint }}>Livre</Text>}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {q.data && view === 1 ? (
        <GroupPanel><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Press accessibilityRole="button" accessibilityLabel="Mês anterior" disabled={offset===0} onPress={()=>{setOffset(0);setDay(null)}}><Icon name="chevron" size={22} color={offset===0?C.faint:C.ink}/></Press><Text style={groupText(16,500)}>{MONTHS[first0.getMonth()]} {first0.getFullYear()}</Text><Press accessibilityRole="button" accessibilityLabel="Próximo mês" disabled={offset===1} onPress={()=>{setOffset(1);setDay(null)}}><Icon name="chevron" size={22} color={offset===1?C.faint:C.ink}/></Press></View>
          <View style={{ flexDirection: 'row' }}>
            {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
              <Lab key={i} style={{ flex: 1, textAlign: 'center' }}>{d}</Lab>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {Array.from({ length: lead + inMonth }, (_, i) => {
              const n = i - lead + 1;
              if (n < 1) return <View key={i} style={{ width: `${100 / 7}%`, height: 44 }} />;
              const d = new Date(first0.getFullYear(), first0.getMonth(), n);
              const k = key(d);
              const has = byDay.has(k);
              const on = day === k;
              const today = offset===0&&n===now.getDate();
              return (
                <Press key={i} accessibilityRole='button' accessibilityLabel={`${n} de ${MONTHS[d.getMonth()]}${has?' · com eventos':''}`} accessibilityState={{selected:on}} onPress={() => setDay(on ? null : k)} style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? C.ink : 'transparent',borderRadius:15 }}>
                  <Text style={{ fontFamily: today ? 'Outfit_600SemiBold' : 'Outfit_400Regular', fontSize: 14, color: on ? C.paper : today ? C.accent : C.ink }}>{n}</Text>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: has ? C.accent : 'transparent' }} />
                </Press>
              );
            })}
          </View>
          {picked.length ? <View>{picked.map((x, i) => row(x, i, WD[new Date(x.quando).getDay()]!))}</View> : day?<Empty title='Sem eventos neste dia'/>:null}
        </GroupPanel>
      ) : null}
    </Screen>
  );
}

/* ═════════════ FU10 · Avisos ═════════════ */
export function AvisosScreen() {
  const q = useApi<any[]>('/avisos');
  const me = useApi<any>('/eu', { refocus: false });
  const [err,setErr]=useState<string|null>(null),[filter,setFilter]=useState(0);
  const open = async (a: any) => {
    setErr(null);try{if(!a.lido)await api(`/avisos/${a.id}/lido`,{method:'POST'});q.reload();}catch(e){setErr((e as Error).message);}
    if (a.link) router.push(a.link);
    else q.reload();
  };
  const setPref=useAction(async(p:Record<string,boolean>)=>{await api('/eu/avisos',{method:'PATCH',body:p});me.reload();});
  return (
    <Screen back eyebrow="Central de alertas" title="Avisos">
      <GroupMetric title="Por ler" value={q.data?String(q.data.filter(a=>!a.lido).length):"—"} detail="Todos os avisos da tua conta" icon="bell"/><Seg options={['Todos','Por ler']} value={filter} onChange={setFilter}/>{err?<Problem error={err}/>:null}
      {q.data ? (
        q.data.some(a=>!filter||!a.lido) ? (
          <View>
            {q.data.filter(a=>!filter||!a.lido).map((a) => (
              // .r sem ícone: o aviso e, à direita, a acção (Ver para o que está a acontecer, Entrar para convites).
              <Press key={a.id} onPress={() => open(a)} scaleTo={1} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding:12,borderRadius:18,borderWidth:1,borderColor:C.line,marginBottom:8, backgroundColor: hovered ? '#f4f1ea' : 'transparent' })}>
                <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                  <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }} numberOfLines={2}>{a.titulo}</Txt>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }} numberOfLines={1}>{`${a.texto ? `${a.texto}` : when(a.quando)}${a.entrega === 'resumo' ? ' · no resumo das 20:00' : ''}`}</Text>
                </View>
                {a.link && ['convite', 'sala'].includes(a.tipo) ? <Mini label="Entrar" onPress={() => open(a)} /> : a.link && !a.lido ? <Mini label="Ver" filled onPress={() => open(a)} /> : null}
              </Press>
            ))}
          </View>
        ) : (
          <Empty title={filter?"Sem avisos por ler":"Sem avisos"} sub="Quando alguém te seguir, desafiar ou ficar com o teu território, aparece aqui." />
        )
      ) : q.error ? (
        <Problem error={q.error} onRetry={q.reload} />
      ) : (
        <Loading />
      )}
      {me.data?.avisos ? (
        <Up delay={120}>
          <Lab>Preferências</Lab>
          <View style={{ height: 12 }} />
          <GroupToggle title="Máximo 3 avisos por dia" sub="O resto num resumo às 20:00" value={me.data.avisos.max3} disabled={setPref.busy} onChange={max3=>setPref.run({max3})}/>
          <GroupToggle title="Silêncio 22:00–06:00" value={me.data.avisos.silencio} disabled={setPref.busy} onChange={silencio=>setPref.run({silencio})}/>{setPref.error?<Problem error={setPref.error}/>:null}
        </Up>
      ) : null}
    </Screen>
  );
}

/* ═════════════ FU9 · Privacidade ═════════════ */
export function PrivacidadeScreen() {
  const me = useApi<any>('/eu');
  const [err, setErr] = useState<string | null>(null);
  const u = me.data;
  const [busy,setBusy]=useState(false),[confirmHome,setConfirmHome]=useState(false);
  const patch = async (path: string, body: object) => {
    setErr(null);setBusy(true);
    try {
      me.setData(await api(path, { method: 'PATCH', body }));
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  const vis = ['todos', 'seguidores', 'amigos', 'eu'];
  const names = ['nome', 'iniciais', 'anonimo'];
  return (
    <Screen back eyebrow="Perfil" title="Privacidade">
      {!u ? (
        me.error ? <Problem error={me.error} /> : <Loading />
      ) : (
        <>
          <GroupMetric title="Controlo dos teus dados" value="Privacidade" detail="Escolhe quem pode ver as atividades e a localização" icon="shield"/>
          <Up style={{ gap: 6 }}>
            <Lab>Quem vê as tuas corridas</Lab>
            <Seg options={['Todos', 'Seguidores', 'Amigos', 'Só eu']} value={vis.indexOf(u.privacidade?.actividades)} onChange={(i) => patch('/eu/privacidade', { actividades: vis[i] })} />
          </Up>
          <Up delay={60} style={{ gap: 6 }}>
            <Lab>Nome nos rankings</Lab>
            <Seg options={['Nome', 'Iniciais', 'Atleta']} value={names.indexOf(u.privacidade?.nomeRankings)} onChange={(i) => patch('/eu/privacidade', { nomeRankings: names[i] })} />
          </Up>
          <Up delay={120}>
            <GroupToggle disabled={busy} title="Localização ao vivo" sub="Só nas competições em que entras" value={u.privacidade?.localizacaoAoVivo} onChange={(v) => patch('/eu/privacidade', { localizacaoAoVivo: v })} />
            <GroupToggle disabled={busy} title="Espectadores" sub="Amigos podem seguir as tuas corridas" value={u.privacidade?.espectadores} onChange={(v) => patch('/eu/privacidade', { espectadores: v })} />
            <GroupToggle disabled={busy} title="Zona privada" sub={u.zonaPrivadaDefinida ? 'Esconde 500 m à volta de casa · casa definida' : 'Esconde 500 m à volta de casa · casa por definir'} value={u.privacidade?.zonaPrivada} onChange={(v) => patch('/eu/privacidade', { zonaPrivada: v })} />
            <View style={{ paddingVertical: 8, alignSelf: 'flex-start' }}>
              <GroupAction icon="pin" title={u.zonaPrivadaDefinida?"Marcar casa de novo aqui":"Estou em casa · marcar"} onPress={()=>setConfirmHome(true)}/>{confirmHome?<GroupPanel><P>Usar a localização atual como centro da zona privada?</P><Two><Btn2 label="Cancelar" onPress={()=>setConfirmHome(false)}/><Btn label="Confirmar" disabled={busy} onPress={async()=>{setBusy(true);
                  try {
                    const { currentPosition } = await import('../lib/permissions');
                    const c = await currentPosition();
                    await api('/eu/zona-privada', { method: 'PUT', body: { lat: c.latitude, lng: c.longitude } });
                    haptic('success');
                    me.reload();setConfirmHome(false);
                  } catch (e) {
                    setErr((e as Error).message || 'Sem acesso à localização.');
                  }finally{setBusy(false)}
                }}/></Two></GroupPanel>:null}
            </View>
          </Up>
          {err ? <Problem error={err} /> : null}
        </>
      )}
      <Row title="Dispositivos" sub="Relógios, cintas e sensores ligados" href="/dispositivos" left={<Icon name="device" />} />
    </Screen>
  );
}

/* ═════════════ RW1 · Pontos e recompensas ═════════════ */
const REASON: Record<string, string> = { semana3: 'Semana com 3 corridas', recorde: 'Marca pessoal melhorada', desafio: 'Desafio completo', metaEquipa: 'Meta da equipa', meta_equipa: 'Meta da equipa', territorio: 'Território conquistado', convite: 'Convite aceite', troca: 'Troca de pontos' };
export function RecompensasScreen() {
  const r = useApi<any>('/recompensas');
  const h = useApi<any[]>('/recompensas/historico');
  const d = r.data;
  return (
    <Screen back eyebrow={d ? `Nível ${d.nivel}` : 'Recompensas'} title="Pontos" footer={<View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn2 label="Parceiros" href="/parceiros" /></View><View style={{ flex: 1 }}><Btn label="Trocar pontos" href="/recompensas/catalogo" /></View></View>}>
      {!d ? (
        r.error ? <Problem error={r.error} onRetry={r.reload} /> : <Loading />
      ) : (
        <>
          <Up>
            <GroupMetric title={`Nível ${d.nivel}`} value={`${num(d.pontos)} pontos`} detail={`Faltam ${num(d.faltam)} para o nível ${d.nivel+1}`} icon="star"/>
          </Up>
          <Up delay={80}>
            <Lab>Como ganhar</Lab>
            <GroupDetails rows={Object.entries(d.comoGanhar??{}).map(([k, v]) => [REASON[k] ?? k, `+${v}`])} />
            <P>{d.limiteDiario}</P>
          </Up>
        </>
      )}
      <Up delay={160}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab>Histórico</Lab>
          <Mini label="Ver tudo" href="/pontos-historico" />
        </View>
        {h.data ? h.data.length ? <KV rows={h.data.slice(0, 20).map((x) => [`${REASON[x.motivo] ?? x.motivo} · ${dayMonth(x.quando)}`, `${x.delta > 0 ? '+' : ''}${x.delta}`])} /> : <P>Ainda sem pontos. Corre três vezes numa semana para ganhar pontos.</P> : h.error?<Problem error={h.error} onRetry={h.reload}/>:<Loading />}
      </Up>
    </Screen>
  );
}

/* ═════════════ RW3 · Catálogo e troca ═════════════ */
export function CatalogoScreen() {
  const cat = useApi<any[]>('/recompensas/catalogo?ambito=parceiro');
  const r = useApi<any>('/recompensas');
  const [code, setCode] = useState<{ codigo: string; validoAte: string; titulo: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending,setPending]=useState<{item:any;key:string}|null>(null);
  const redeem=useAction(async()=>{if(!pending)return;const x=pending.item;const res=await api<any>('/recompensas/trocas',{method:'POST',body:{itemId:x.id,chaveIdempotencia:pending.key}});setCode({codigo:res.codigo,validoAte:res.validoAte,titulo:x.titulo});setPending(null);haptic('success');r.reload();cat.reload();});
  const pts = r.data?.pontos ?? 0;
  const list = (cat.data ?? []).filter((x) => x.ambito === 'parceiro');
  return (
    <Screen back eyebrow={`${num(pts)} pontos`} title="Catálogo" footer={pending?<><P>{`Trocar ${num(pending.item.pontos)} pontos por ${pending.item.titulo}?`}</P><Two><Btn2 label="Cancelar" onPress={()=>!redeem.busy&&setPending(null)}/><Btn label={redeem.busy?"A trocar…":"Confirmar troca"} disabled={redeem.busy} onPress={redeem.run}/></Two>{redeem.error?<Problem error={redeem.error}/>:null}</>:undefined}>
      <GroupMetric title="Pontos disponíveis" value={num(pts)} detail="Escolhe um benefício e confirma a troca" icon="gift"/>
      {code ? (
        <Card tone="orange">
          <Lab color={C.ink}>{code.titulo}</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 36, letterSpacing: 3 }}>{code.codigo}</Txt>
          <P color={C.ink}>{`Mostra este código. Válido até ${dayMonth(code.validoAte)}.`}</P>
        </Card>
      ) : null}
      {err ? <Problem error={err} /> : null}
      <Up delay={80}>
        {cat.data ? (
          list.length ? (
            list.map((x, i) => (
              <Row
                key={x.id}
                first={i === 0}
                left={<Av t={initials(x.parceiro)} />}
                title={x.titulo}
                sub={`${x.parceiro}${x.restantes != null ? ` · ${x.restantes ? `${x.restantes} restantes` : 'esgotado'}` : ''}`}
                right={
                  <Mini label={`${num(x.pontos)} pontos`} filled={pts>=x.pontos&&x.restantes!==0} onPress={()=>{if(redeem.busy)return;setErr(null);if(x.restantes===0){setErr('Esta recompensa está esgotada.');return;}if(pts<x.pontos){setErr(`Faltam ${num(x.pontos-pts)} pontos.`);return;}setPending({item:x,key:uuidv7()});}}/>
                }
              />
            ))
          ) : (
            <Empty title="Sem recompensas disponíveis" sub="Os benefícios dos parceiros vão aparecer aqui." />
          )
        ) : cat.error ? (
          <Problem error={cat.error} onRetry={cat.reload} />
        ) : (
          <Loading />
        )}
      </Up>
      <Up delay={160}>
        <P>Os parceiros pagam pelos benefícios trocados, nunca pelos teus dados.</P>
      </Up>
    </Screen>
  );
}

/* ═════════════ RW2 · Conquistas ═════════════ */
export function ConquistasScreen() {
  const q = useApi<any>('/conquistas');
  const ev = useApi<any>('/evolucao', { refocus: false });
  const [cat, setCat] = useState(0);
  const cats = [null, 'consistencia', 'evolucao', 'equipa'];
  const list = (q.data?.lista ?? []).filter((c: any) => !cats[cat] || c.categoria === cats[cat]);
  return (
    <Screen back eyebrow={q.data ? `${q.data.feitas} de ${q.data.total}` : 'Conquistas'} title="Conquistas">
      <GroupMetric title="O teu progresso" value={q.data?`${q.data.feitas} / ${q.data.total}`:"—"} detail="Conquistas desbloqueadas" icon="trophy"/>
      <Up>
        <Seg options={['Todas', 'Consistência', 'Evolução', 'Equipa']} value={cat} onChange={setCat} />
      </Up>
      <Up delay={80}>
        {q.data && !list.length ? <Empty title="Sem conquistas nesta categoria" /> : q.data ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {list.map((c: any) => (
              <View key={c.codigo} style={{ flexBasis:'47%',flexGrow:1,minHeight:100,borderRadius:19,padding:12,gap:7,justifyContent:'space-between',backgroundColor:c.feita?C.okBg:C.paper,borderWidth:1,borderColor:c.feita?C.ok:C.line }}>
                <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 26, color: c.feita ? C.ok : C.faint }}>{c.numero}</Text>
                <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 11, lineHeight: 13, color: c.feita ? C.ink : C.muted }}>{c.titulo}</Text>
              </View>
            ))}
          </View>
        ) : q.error ? (
          <Problem error={q.error} onRetry={q.reload} />
        ) : (
          <Loading />
        )}
      </Up>
      {ev.data?.marcas?.length ? (
        <Up delay={160}>
          <Lab>Recordes</Lab>
          <KV rows={ev.data.marcas.map((m: any) => [`${METRIC[m.metrica] ?? m.metrica} · ${dayMonth(m.data)}`, dur(m.segundos)])} />
        </Up>
      ) : null}
    </Screen>
  );
}
