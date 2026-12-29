import {integerKz,moneyError,clockError} from '../lib/ux-rules';
import React, { useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { sound } from '../sound';
import { QrScanner } from '../qr';
import { Btn, Btn2, Card, Chips, Empty, Input, Lab, Loading, Mini, Note, P, Problem, Row, Screen, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { BigStat, Check, copy, IconBox, ini, kz, Person, Progress, QR, SegSimple, ShareScreen, Summary } from '../kit';
import { api, useSession, uuidv7 } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { OrgPanel, OrgSection, validClock } from './organizer-ui';
import { createRoom, joinRoom, patchMember, patchRoom, useRoom, useRooms, type Room, type RoomMember } from '../lib/rooms';
import { dayMonth, first, hhmm, km, num, weekday } from '../lib/fmt';


/*
 * DM1/PA1–PA4 · Desafios de marca (sala "desafio-marca"), MK1/MK2 · Parceiros (catálogo de recompensas),
 * CO1/CO2 · Eventos da comunidade (sala "evento").
 * As marcas só vêem números agregados e os códigos de prémio de quem completou.
 */
const TYPES = [
  { k: 'km', t: 'Km acumulados', s: 'Ex.: 50 km no mês' },
  { k: 'territorio', t: 'Território', s: 'Fechar círculos' },
  { k: 'despique', t: 'Despique', s: 'Corrida no dia' },
  { k: 'estafeta', t: 'Estafeta', s: 'Por equipas' },
];
const daysLeft = (iso?: string) => (iso ? Math.max(0, Math.ceil((+new Date(iso) - Date.now()) / 86_400_000)) : null);
const prizeCode = (r: Room, who: string) => `${(r.dados.marca ?? 'MK').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}-${parseInt(r.id.replace(/-/g, '').slice(-4), 16) % 9000 + 1000}-${who.replace(/-/g, '').slice(-2).toUpperCase()}`;

/** Progresso do atleta no desafio, a partir das actividades e do território desde que se inscreveu. */
function useProgress(r: Room | null | undefined) {
  const acts = useApi<any[]>(r && r.dados.tipo === 'km' ? '/actividades' : null);
  const hist = useApi<any>(r && r.dados.tipo === 'territorio' ? '/territorio/historico' : null);
  const since = r?.eu?.dados.desde ? +new Date(r.eu.dados.desde) : r?.criadaEm ? +new Date(r.criadaEm) : 0;
  return useMemo(() => {
    if (!r) return { feito: 0, meta: 1 };
    const meta = Number(r.dados.meta) || 1;
    if (r.dados.tipo === 'km') return { feito: (acts.data ?? []).filter((a) => a.desporto === 'corrida' && a.estado === 'valida' && +new Date(a.inicio) >= since).reduce((s, a) => s + (Number(a.distanciaValidaM ?? a.distanciaM) || 0), 0) / 1000, meta };
    if (r.dados.tipo === 'territorio') return { feito: (hist.data?.lista ?? []).filter((x: any) => x.tipo === 'ganho' && +new Date(x.em) >= since).length, meta };
    return { feito: r.eu?.dados.feito ? meta : 0, meta };
  }, [r, acts.data, hist.data]);
}

/* ═════════════ DM1 · Desafios de marca ═════════════ */
export function MarcasScreen() {
  const list = useRooms('desafio-marca');
  return (
    <Screen back eyebrow="Empresas que te desafiam" title="Desafios de marca">
      {(list.data ?? []).filter((r) => r.estado !== 'rascunho' || r.dono).map((r, i) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          <OrgPanel tone={i===0?"ink":"paper"} icon="trophy" label={r.dados.marca} title={r.titulo} onPress={()=>router.push(`/marca?id=${r.id}`)}>
            <Lab color={i === 0 ? C.accent : undefined}>{r.dono ? 'O teu desafio' : 'Desafio de marca'}</Lab>


            <Text style={[T.body, { color: i === 0 ? C.dkMuted : C.grey }]}>{`Prémio: ${r.dados.premio} · ${r.participantes} inscritos${daysLeft(r.dados.ate) !== null ? ` · faltam ${daysLeft(r.dados.ate)} dias` : ''}`}</Text>
          </OrgPanel>
        </Up>
      ))}
      {list.data && !list.data.length ? <Empty title="Ainda sem desafios de marca" sub="Quando uma marca lançar um desafio na tua cidade, aparece aqui." /> : null}
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : !list.data ? <Loading /> : null}
      <Card href="/marca/propor">
        <Lab>És uma empresa?</Lab>
        <P>Cria um desafio para a comunidade MUNTU RUN: alcance, seguidores e vendas, sem acesso aos dados pessoais de ninguém.</P>
      </Card>
      <Row left={<IconBox name="gift" />} title="Parceiros" sub="Troca os teus pontos" href="/parceiros" />
    </Screen>
  );
}

/* ═════════════ PA1 · Desafio patrocinado (e PA2 · Prémio desbloqueado) ═════════════ */
export function MarcaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id, 0, 'desafio-marca');
  const r = q.data;
  const prog = useProgress(r);
  const me = useSession((s) => s.userId);
  const [err,setErr]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  if (!r) return <Screen back eyebrow="Desafio de marca" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  if (r.gerir) return <Painel r={r} reload={q.reload} />;
  const joined = !!r.eu && !['convidado', 'recusado', 'saiu'].includes(r.eu.estado);
  const done = prog.feito >= prog.meta;
  if (joined && done) return <Premio r={r} />;
  const join = async () => {
    if(busy)return;setBusy(true);setErr(null);
    try {
      await joinRoom(r.id);
      if (me) await patchMember(r.id, me, { dados: { desde: new Date().toISOString() } });
      haptic('success');
      q.reload();
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  const unit = r.dados.tipo === 'km' ? 'km' : r.dados.tipo === 'territorio' ? 'círculos' : '';
  return (
    <Screen back eyebrow={`Patrocinado por ${r.dados.marca}`} title={r.titulo} footer={<Two><Btn2 label="Partilhar" href={`/marca/partilhar?id=${r.id}`} />{joined ? <Btn label={r.dados.tipo === 'territorio' ? 'Fechar um círculo' : 'Correr'} href={r.dados.tipo === 'territorio' ? '/territorio/fechar' : '/correr'} /> : <Btn label={busy?"A inscrever…":"Inscrever-me grátis"} disabled={busy||r.estado!=="aberta"} onPress={join} />}</Two>}>
      <OrgPanel tone="ink" label="PRÉMIO PARA QUEM COMPLETAR" icon="gift" title={r.dados.premio} detail={`${r.dados.meta ?? "–"} ${unit} · ${r.dados.ate?dayMonth(r.dados.ate):"Sem prazo indicado"}`} />
      {r.dados.descricao ? <P>{r.dados.descricao}</P> : null}
      {joined ? <Progress left={`Os teus ${unit}`} right={`${unit === 'km' ? prog.feito.toFixed(1).replace('.', ',') : prog.feito} de ${prog.meta}`} pct={prog.feito / prog.meta} /> : null}
      {(r.dados.redes ?? []).map((x: any, i: number) => <Row key={x.rede} first={i === 0} left={<IconBox name="share" />} title={x.conta} sub={x.rede} right={<Mini label="Seguir" onPress={() => copy(x.conta)} />} />)}
      <Summary rows={[...(r.dados.kit ? [['Kit no check-in', r.dados.kit] as [string, string]] : []), ...(r.dados.ate ? [['Termina', `${dayMonth(r.dados.ate)}`] as [string, string]] : []), ['Inscritos', String(r.membros.length - 1)]]} />
      <Note>A marca só vê números agregados (inscritos, km). Nunca o teu nome, percurso ou localização.</Note>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

function Premio({ r }: { r: Room }) {
  const me = useSession((s) => s.userId)!;
  const code = r.eu?.dados.premio?.codigo ?? prizeCode(r, me);
  const [confirmed,setConfirmed]=useState(!!r.eu?.dados.premio);
  const [issue,setIssue]=useState<string|null>(null);
  React.useEffect(() => {
    if (!r.eu?.dados.premio) {
      patchMember(r.id, me, { dados: { premio: { codigo: code, em: new Date().toISOString() } } }).then(()=>{setConfirmed(true);haptic("success");sound("sucesso");}).catch(e=>setIssue(String(e.message??e)));
    }
  }, []);
  if(!confirmed)return <Screen back eyebrow="PRÉMIO" title="A confirmar prémio">{issue?<Problem error={issue}/>:<Loading/>}</Screen>;
  return (
    <Screen back eyebrow={`${r.dados.meta} de ${r.dados.meta} · feito`} title="Ganhaste!" footer={<Two><Btn2 label="Partilhar" href={`/marca/partilhar?id=${r.id}`} /><Btn label="Guardar" onPress={() => copy(code)} /></Two>}>
      <Card tone="orange">
        <Lab color={C.ink}>{r.dados.premio}</Lab>
        <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34, letterSpacing: 2 }}>{code}</Txt>
      </Card>
      <View style={{ alignItems: 'center' }}>
        <QR text={`PR:${code}`} size={170} />
      </View>
      <Summary rows={[['Levantar em', r.dados.levantar ?? `Qualquer loja ${r.dados.marca}`], ['Válido até', r.dados.validoAte ? dayMonth(r.dados.validoAte) : '30 dias']]} />
      {r.eu?.dados.levantado ? <Note tone="g">Prémio levantado.</Note> : null}
    </Screen>
  );
}

/* ═════════════ PA3 · Painel da marca ═════════════ */
function Painel({r,reload}:{r:Room;reload:()=>void}) {
  const ath = r.membros.filter((m) => !m.eu);
  const done = ath.filter((m) => m.dados.premio);
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [msg,setMsg]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const stateChange=useAction(async(i:number)=>{await patchRoom(r.id,{estado:(["rascunho","aberta","terminada"] as const)[i]});reload();});
  const redeem = async (raw: string) => {
    const c = raw.replace(/^PR:/, '').trim().toUpperCase();
    const m = done.find((x) => String(x.dados.premio.codigo).toUpperCase() === c);
    setScan(false);
    if (!m) return setMsg('Código não encontrado neste desafio.');
    if (m.dados.levantado) return setMsg('Este prémio já foi levantado.');
    if(busy)return;setBusy(true);try{await patchMember(r.id,m.atletaId,{dados:{levantado:new Date().toISOString()}});reload();haptic("success");setMsg(`Prémio entregue (${c}).`);}catch(e){setMsg(`Erro: ${(e as Error).message}`);}finally{setBusy(false);}
  };
  if (scan) return <Screen dark back={() => setScan(false)} eyebrow="Prémio" title="Ler código"><QrScanner hint="Lê o QR do prémio" onCode={redeem} accept={(x) => (x.startsWith('PR:') ? x : null)} /></Screen>;
  const byDay = new Map<string, number>();
  ath.forEach((m) => {
    const d = m.dados.desde ? dayMonth(m.dados.desde) : '–';
    byDay.set(d, (byDay.get(d) ?? 0) + 1);
  });
  const maxDay = Math.max(1, ...byDay.values());
  return (
    <Screen back eyebrow={`${r.dados.marca} · ${r.titulo}`} title="Resultados" footer={<Two><Btn2 label="Exportar relatório" onPress={() => copy(`${r.dados.marca} · ${r.titulo}\nInscritos: ${ath.length}\nCompletaram: ${done.length}\nPrémios levantados: ${done.filter((m) => m.dados.levantado).length}`)} /><Btn label="Validar prémio" onPress={() => setScan(true)} /></Two>}>
      <Stats items={[[num(ath.length), 'Inscritos'], [num(done.length), 'Completaram'], [num(done.filter((m) => m.dados.levantado).length), 'Levantados']]} />
      <Lab>Inscrições por dia</Lab>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 80 }}>
        {[...byDay.entries()].slice(-14).map(([d, n]) => <View key={d} style={{ flex: 1, height: `${(n / maxDay) * 100}%`, backgroundColor: C.accent }} />)}
      </View>
      {!ath.length ? <P>Ainda sem inscritos. Partilha o desafio.</P> : null}
      <Input label="Código de prémio" value={code} onChangeText={setCode} placeholder="AP-7731-CB" />
      <Mini label="Validar código" filled onPress={() => redeem(code)} />
      {msg ? <Note tone="k">{msg}</Note> : null}
      {stateChange.error?<Problem error={stateChange.error}/>:null}
      <Lab>Estado</Lab>
      <SegSimple options={['Rascunho', 'Publicado', 'Terminado']} value={r.estado === 'rascunho' ? 0 : r.estado === 'terminada' ? 2 : 1} onChange={i=>!stateChange.busy&&stateChange.run(i)} />
      <Note>Só vês números e os códigos de quem completou: nunca nomes, percursos ou localização.</Note>
    </Screen>
  );
}

/* ═════════════ PA4 · Propor desafio ═════════════ */
export function MarcaProporScreen() {
  const [marca, setMarca] = useState('');
  const [titulo, setTitulo] = useState('');
  const [obj, setObj] = useState(0);
  const [tipo, setTipo] = useState(0);
  const [meta, setMeta] = useState('50');
  const [premio, setPremio] = useState('');
  const [orc, setOrc] = useState('350000');
  const [dias, setDias] = useState(30);
  const [redes, setRedes] = useState<string[]>(['Instagram']);
  const [conta, setConta] = useState('');
  const [kit, setKit] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const o = integerKz(orc)??0;
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState(false);
  const send = async () => {
    if(busy)return;setBusy(true);setErr(null);
    try {
      const r = await createRoom({ tipo: 'desafio-marca', titulo: titulo.trim(), visibilidade: 'publica', estado: 'aberta', dados: { marca: marca.trim(), objectivo: ['notoriedade', 'seguidores', 'vendas'][obj], tipo: TYPES[tipo]!.k, meta: Number(meta) || 1, premio: premio.trim(), orcamentoKz: o, ate: new Date(Date.now() + dias * 86_400_000).toISOString(), redes: redes.map((x) => ({ rede: x, conta: conta.trim() || `@${marca.trim().toLowerCase().replace(/\s/g, '')}` })), kit: kit.trim() || null } });
      haptic('success');
      router.replace(`/marca?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  return (
    <Screen back eyebrow="Para empresas" title="Novo desafio" footer={<Btn label={busy?"A publicar…":review?"Confirmar publicação":"Rever desafio"} disabled={busy||marca.trim().length<2||titulo.trim().length<3||!premio.trim()||!Number.isFinite(Number(meta))||Number(meta)<=0} onPress={()=>review?send():setReview(true)} />}>
      <OrgPanel label="PARCERIA MUNTU" title="Cria uma experiência de corrida" detail="Define um desafio, um objectivo e uma recompensa." icon="trophy" />
      {review?<Note tone="a">Confirma a publicação depois de rever os dados da campanha.</Note>:null}
      <Input label="Marca" value={marca} onChangeText={setMarca} placeholder="Água Pura" />
      <Input label="Título" value={titulo} onChangeText={setTitulo} placeholder="50 km em Novembro" />
      <Lab>Objectivo</Lab>
      <SegSimple options={['Notoriedade', 'Seguidores', 'Vendas']} value={obj} onChange={setObj} />
      <Lab>Tipo de desafio</Lab>
      {TYPES.map((x, i) => <Row key={x.k} first={i === 0} left={<Check on={tipo === i} onPress={() => setTipo(i)} />} title={x.t} sub={x.s} onPress={() => setTipo(i)} />)}
      <Two>
        <Input label={tipo === 0 ? 'Meta (km)' : tipo === 1 ? 'Círculos' : 'Meta'} value={meta} onChangeText={setMeta} keyboardType="number-pad" />
        <View style={{ gap: 6 }}>
          <Lab>Duração</Lab>
          <Chips options={['7 dias', '14 dias', '30 dias']} value={[[7, 14, 30].indexOf(dias)]} onChange={(x) => setDias([7, 14, 30][x[0] ?? 2]!)} />
        </View>
      </Two>
      <Input label="Prémio" value={premio} onChangeText={setPremio} placeholder="1 ano de água + camisola" />
      <Input label="Kit no check-in (opcional)" value={kit} onChangeText={setKit} placeholder="Camisola e garrafa" />
      <Input label="Orçamento (Kz)" validate={v=>moneyError(v)} value={orc} onChangeText={setOrc} keyboardType="number-pad" />
      <Lab>Redes a promover</Lab>
      <Chips multi options={['Instagram', 'TikTok', 'Facebook', 'Site']} value={['Instagram', 'TikTok', 'Facebook', 'Site'].map((x, i) => (redes.includes(x) ? i : -1)).filter((i) => i >= 0)} onChange={(x) => setRedes(x.map((i) => ['Instagram', 'TikTok', 'Facebook', 'Site'][i]!))} />
      <Input label="Conta" value={conta} onChangeText={setConta} placeholder="@aguapura.ao" />
      {o?<Note>Orçamento indicativo da campanha. Não representa cobrança nem garantia de alcance.</Note>:null}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

export function MarcaPartilharScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q=useRoom(id,0,"desafio-marca"),r=q.data;
  if(!r)return <Screen back eyebrow="Partilhar" title="Desafio de marca">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
  return <ShareScreen kicker={r ? `Desafio ${r.dados.marca}` : 'Desafio de marca'} title={r?.titulo ?? '…'} sub={r ? `Prémio: ${r.dados.premio}` : ''} />;
}

/* ═════════════ MK1 · Parceiros e MK2 · Detalhe e troca ═════════════ */
const CATS = ['Todos', 'Corrida', 'Alimentação', 'Saúde'];
const catOf = (t: string) => (/fisio|saúde|avalia|massag/i.test(t) ? 3 : /água|sumo|batido|nutri|bar|comida|pack/i.test(t) ? 2 : /sapat|corrida|camis|meias/i.test(t) ? 1 : 0);
export function ParceirosScreen() {
  const cat = useApi<any[]>('/recompensas/catalogo?ambito=parceiro');
  const r = useApi<any>('/recompensas');
  const [c, setC] = useState(0);
  const list = (cat.data ?? []).filter((x) => x.ambito === 'parceiro' && (!c || catOf(`${x.parceiro} ${x.titulo}`) === c));
  return (
    <Screen back eyebrow={`${num(r.data?.pontos ?? 0)} pontos · Luanda`} title="Parceiros">
      <OrgPanel label="RECOMPENSAS" title="Corre e ganha benefícios" detail="Descobre os parceiros e troca os pontos que conquistaste." icon="gift" tone="ink"/>
      <SegSimple options={CATS} value={c} onChange={setC} />
      {list.map((x, i) => <Row key={x.id} first={i === 0} left={<IconBox name="gift" />} title={x.parceiro} sub={`${x.titulo} · ${num(x.pontos)} pts`} right={<Mini label="Ver" href={`/parceiro?id=${x.id}`} />} />)}
      {cat.data && !list.length ? <Empty title="Sem parceiros nesta categoria" /> : null}
      {cat.error ? <Problem error={cat.error} onRetry={cat.reload} /> : !cat.data ? <Loading /> : null}
      <Note>Os parceiros pagam pelos benefícios trocados, não pela tua informação.</Note>
    </Screen>
  );
}

export function ParceiroScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cat = useApi<any[]>('/recompensas/catalogo?ambito=parceiro');
  const r = useApi<any>('/recompensas');
  const [err, setErr] = useState<string | null>(null);
  const x = (cat.data ?? []).find((i) => i.id === id && i.ambito === 'parceiro');
  const pts=r.data?.pontos??0;
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const [key]=useState(uuidv7);
  const trade = async () => {
    if(busy)return;setBusy(true);setErr(null);
    try {
      const t = await api('/recompensas/trocas', { method: 'POST', body: { itemId: id, chaveIdempotencia:key } });
      haptic('success');
      sound('sucesso');
      router.replace({ pathname: '/cupao', params: { codigo: t.codigo, titulo: x.titulo, parceiro: x.parceiro, ate: t.validoAte, pontos: String(x.pontos) } } as any);
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  if (!x) return <Screen back eyebrow="Parceiro" title="…">{cat.data ? <Empty title="Benefício não encontrado" /> : cat.error ? <Problem error={cat.error} onRetry={cat.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={x.parceiro} title={x.titulo} footer={<Btn label={busy?"A trocar…":confirm?"Confirmar troca":pts>=x.pontos?`Trocar ${num(x.pontos)} pontos`:`Faltam ${num(x.pontos-pts)} pontos`} disabled={!r.data||busy||pts<x.pontos||x.restantes===0} onPress={()=>confirm?trade():setConfirm(true)} />}>
      <OrgPanel tone="ink" label={`PARCEIRO · ${x.parceiro}`} title={x.titulo} icon="gift" />
      {confirm?<Note tone="a">A confirmação debita {num(x.pontos)} pontos do teu saldo.</Note>:null}
      {r.error?<Problem error={r.error} onRetry={r.reload}/>:null}
      <Summary rows={[['Custa', `${num(x.pontos)} pontos`], ['Ficas com', `${num(Math.max(0, pts - x.pontos))} pontos`], ['Validade', '30 dias'], ...(x.restantes != null ? [['Restantes', String(x.restantes)] as [string, string]] : [])]} />
      <Lab>Condições</Lab>
      <P>Uma troca por pessoa por mês. Não acumula com outras promoções.</P>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ CO1 · Eventos, criar ═════════════ */
const DISTANCES = ['3 km', '5 km', '10 km'];

// Eventos antigos podiam combinar várias provas. Conserva as distâncias
// originais das corridas, sem reclassificar inscrições de outra modalidade.
function raceCategories(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is string =>
    typeof item === 'string' && /^\d+(?:[.,]\d+)?\s*k?m$/i.test(item.trim()) && parseFloat(item.replace(',', '.')) > 0,
  );
}

export function EventosScreen() {
  const p = useLocalSearchParams<{ id?: string; criar?: string; grupo?: string }>();
  if (p.criar) return <CriarEvento grupo={p.grupo} />;
  if (p.id) return <Evento id={p.id} />;
  return <ListaEventos />;
}

function ListaEventos() {
  const list = useRooms('evento');
  const events = (list.data ?? []).filter((r) => raceCategories(r.dados.categorias).length);
  return (
    <Screen back eyebrow="Corridas da cidade" title="Eventos" footer={<Btn label="Criar evento" href="/eventos?criar=1" />}>
      {events.map((r, i) => (
        <Up key={r.id} delay={Math.min(i * 40, 200)}>
          <OrgPanel icon="calendar" label={r.comeca?`${weekday(r.comeca)} ${dayMonth(r.comeca)}`:"EVENTO"} title={r.titulo} onPress={()=>router.push(`/eventos?id=${r.id}`)}>
            <Lab color={r.euEstado && r.euEstado !== 'convidado' ? C.ink : undefined}>{r.comeca ? `${weekday(r.comeca)} ${dayMonth(r.comeca)} · ${hhmm(r.comeca)}` : ''}</Lab>

            <P>{`${r.dados.local ?? ''} · ${raceCategories(r.dados.categorias).join(' · ')} · ${r.participantes} inscritos`}</P>
          </OrgPanel>
        </Up>
      ))}
      {list.data && !events.length ? <Empty title="Sem eventos de corrida" sub="Os gestores de comunidade publicam aqui corridas abertas à cidade." /> : null}
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : !list.data ? <Loading /> : null}
    </Screen>
  );
}

function CriarEvento({ grupo }: { grupo?: string }) {
  const [nome, setNome] = useState('');
  const [dia, setDia] = useState(7);
  const [hora, setHora] = useState('06:30');
  const [local, setLocal] = useState('Talatona');
  const [cats, setCats] = useState([1, 2]);
  const [insc, setInsc] = useState(0);
  const [valor, setValor] = useState('2000');
  const [vagas, setVagas] = useState('400');
  const [vol, setVol] = useState('12');
  const [aberto, setAberto] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy,setBusy]=useState(false);
  const [review,setReview]=useState(false);
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.now() + i * 86_400_000));
  const create = async () => {
    if(busy)return;setBusy(true);setErr(null);
    const d = new Date(days[dia]!);
    const [h, m] = hora.split(':').map((x) => Number(x) || 0);
    d.setHours(h ?? 6, m ?? 30, 0, 0);
    try {
      const r = await createRoom({ tipo: 'evento', titulo: nome.trim(), comeca: d.toISOString(), grupoId: grupo, visibilidade: aberto ? 'publica' : grupo ? 'grupo' : 'convite', estado: 'aberta', dados: { local, categorias: cats.map((i) => DISTANCES[i]!), inscricao: ['gratis', 'paga', 'doacao'][insc], valorKz: insc ? integerKz(valor)??0 : 0, vagas: Number(vagas) || 0, voluntarios: Number(vol) || 0, dorsal: 100 } });
      haptic('success');
      router.replace(`/eventos?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  return (
    <Screen back eyebrow="Gestão de comunidade" title="Novo evento" footer={<Btn label={busy?"A publicar…":review?"Confirmar evento":"Rever evento"} disabled={busy||nome.trim().length<3||!cats.length||!validClock(hora)||!local.trim()||!Number.isInteger(Number(vagas))||Number(vagas)<1||(insc!==0&&(integerKz(valor)??0)<=0)} onPress={()=>review?create():setReview(true)} />}>
      <OrgPanel label="GESTÃO DE COMUNIDADE" title="Uma corrida, uma equipa" detail="Escolhe a data, o local e as condições de participação." icon="calendar"/>
      {!validClock(hora)?<Note tone="r">Indica a hora em formato 24 h (ex.: 06:30).</Note>:null}
      {review?<Note tone="a">Revê os dados antes de confirmar publicação.</Note>:null}
      <Input label="Nome" value={nome} onChangeText={setNome} placeholder="Corrida de Natal" maxLength={60} />
      <Lab>Data</Lab>
      <Chips options={days.filter((_, i) => i % 7 === 0 || i < 7).slice(0, 12).map((d) => `${weekday(d).slice(0, 3)} ${dayMonth(d)}`)} value={[Math.max(0, days.filter((_, i) => i % 7 === 0 || i < 7).findIndex((d) => d === days[dia]))]} onChange={(x) => setDia(days.indexOf(days.filter((_, i) => i % 7 === 0 || i < 7)[x[0] ?? 0]!))} />
      <Two>
        <Input label="Hora" validate={clockError} value={hora} onChangeText={setHora} maxLength={5} />
        <Input label="Local" value={local} onChangeText={setLocal} maxLength={40} />
      </Two>
      <Lab>Distâncias da corrida</Lab>
      <Chips multi options={DISTANCES} value={cats} onChange={setCats} />
      <Lab>Inscrição</Lab>
      <SegSimple options={['Grátis', 'Paga', 'Com doação']} value={insc} onChange={setInsc} />
      {insc ? <Input label="Valor (Kz)" validate={v=>moneyError(v)} value={valor} onChangeText={setValor} keyboardType="number-pad" /> : null}
      <Two>
        <Input label="Vagas" value={vagas} onChangeText={setVagas} keyboardType="number-pad" />
        <Input label="Voluntários" value={vol} onChangeText={setVol} keyboardType="number-pad" />
      </Two>
      <Toggle title="Aberto à cidade" sub="Aparece em Comunidade" value={aberto} onChange={setAberto} />
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

function Evento({ id }: { id: string }) {
  const q = useRoom(id, 8000, 'evento');
  const r = q.data;
  const me = useSession((s) => s.userId);
  const [cat, setCat] = useState(0);
  const [err,setErr]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  if (!r) return <Screen back eyebrow="Evento" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const categories = raceCategories(r.dados.categorias);
  const joined = !!r.eu && !['convidado', 'recusado', 'saiu'].includes(r.eu.estado);
  if (!categories.length || (!r.gerir && joined && r.eu?.dados.categoria && !categories.includes(r.eu.dados.categoria))) {
    return (
      <Screen back eyebrow="Eventos" title="Prova indisponível">
        <Empty title="Não há uma corrida disponível para esta inscrição" action={<Mini label="Ver corridas" href="/eventos" />} />
      </Screen>
    );
  }
  if (r.gerir) return <Inscritos r={r} reload={q.reload} />;
  const pending=joined&&!!r.dados.valorKz&&!["pago","pronto"].includes(r.eu?.estado??"");
  const join = async () => {
    if(busy)return;setBusy(true);setErr(null);
    try {
      await joinRoom(r.id);
      const n = r.membros.filter((m) => m.dados.dorsal).length;
      if (me) await patchMember(r.id, me, { dados: { categoria: categories[cat], dorsal: (r.dados.dorsal ?? 100) + n + 1 } });
      haptic('success');
      if (r.dados.valorKz) router.push(`/pagar?id=${r.id}`);
      q.reload();
    } catch (e) {
      setErr((e as Error).message);
    }finally{setBusy(false);}
  };
  return (
    <Screen back eyebrow={`${r.comeca ? `${dayMonth(r.comeca)} · ${hhmm(r.comeca)} · ` : ''}${r.dados.local ?? ''}`} title={r.titulo} footer={pending?<Btn label="Concluir pagamento" href={`/pagar?id=${r.id}`} />:joined ? <Btn2 label="Chat do evento" href={`/sala-chat?id=${r.id}`} /> : <Btn label={r.dados.valorKz ? `Inscrever-me · ${kz(r.dados.valorKz)}` : 'Inscrever-me'} disabled={!categories[cat]||busy||r.estado!=="aberta"} onPress={join} />}>
      {pending?<OrgPanel tone="warn" label="INSCRIÇÃO PENDENTE" title="A confirmar pagamento" detail="O dorsal e check-in ficam disponíveis quando o pagamento for confirmado." icon="wallet" />:joined ? (
        <>
          <Card tone="orange">
            <Lab color={C.ink}>{`Dorsal · ${r.eu?.dados.categoria ?? ''}`}</Lab>
            <BigStat n={String(r.eu?.dados.dorsal ?? '–')} l={r.eu?.dados.checkin ? 'Check-in feito' : 'Mostra o QR no check-in'} />
          </Card>
          {me ? <View style={{ alignItems: 'center' }}><QR text={`EV:${r.id.slice(0, 8)}:${me}`} size={180} /></View> : null}
        </>
      ) : (
        <>
          <Lab>Categoria</Lab>
          <SegSimple options={categories} value={cat} onChange={setCat} />
        </>
      )}
      <Summary rows={[['Inscrição', r.dados.inscricao === 'gratis' ? 'Grátis' : r.dados.inscricao === 'doacao' ? `Com doação · ${kz(r.dados.valorKz ?? 0)}` : kz(r.dados.valorKz ?? 0)], ['Vagas', `${r.membros.length - 1} de ${r.dados.vagas ?? '–'}`]]} />
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ CO2 · Inscritos e check-in ═════════════ */
function Inscritos({ r, reload }: { r: Room; reload: () => void }) {
  const [f, setF] = useState(0);
  const [scan, setScan] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [bib, setBib] = useState('');
  const categories = raceCategories(r.dados.categorias);
  const ath = r.membros.filter((m) => !m.eu && m.estado !== 'convidado' && categories.includes(m.dados.categoria));
  const shown = ath.filter((m) => (f === 2 ? !m.dados.checkin : true)).sort((a, b) => (f === 1 ? String(a.dados.categoria).localeCompare(String(b.dados.categoria)) : 0));
  const check = async (m: RoomMember) => {
    if(r.dados.valorKz&&!["pago","pronto"].includes(m.estado)){setMsg("Pagamento ainda não confirmado.");return false;}
    try{await patchMember(r.id,m.atletaId,{dados:{checkin:new Date().toISOString()}});haptic("success");reload();return true;}catch(e){setMsg(`Erro: ${(e as Error).message}`);return false;}
  };
  const onCode = async (raw: string) => {
    setScan(false);
    const who = raw.split(':')[2];
    const m = ath.find((x) => x.atletaId === who);
    if (!m) return setMsg('Este QR não é deste evento.');
    if (m.dados.checkin) return setMsg(`${m.nome} já fez check-in.`);
    if(await check(m))setMsg(`Check-in: ${m.nome} · dorsal ${m.dados.dorsal ?? '–'}`);
  };
  const byBib = async () => {
    const m = ath.find((x) => String(x.dados.dorsal ?? '') === bib.trim());
    if (!m) return setMsg('Nenhum inscrito com esse dorsal.');
    setScan(false);
    if (m.dados.checkin) return setMsg(`${m.nome} já fez check-in.`);
    if(await check(m))setMsg(`Check-in: ${m.nome} · dorsal ${m.dados.dorsal}`);
  };
  // CO2A · Ler QR de check-in, com o dorsal escrito à mão quando o QR não lê.
  if (scan)
    return (
      <Screen dark back={() => setScan(false)} eyebrow={`${r.titulo} · ${ath.filter((m) => m.dados.checkin).length} de ${ath.length}`} title="Check-in" footer={<Two><Input label="Escrever dorsal" value={bib} onChangeText={setBib} keyboardType="number-pad" /><Btn label="Concluir" onPress={bib.trim() ? byBib : () => setScan(false)} /></Two>}>
        <QrScanner hint="Lê o QR do atleta" onCode={onCode} accept={(x) => (x.startsWith(`EV:${r.id.slice(0, 8)}:`) ? x : null)} />
        <P>Inscrição paga. Se o QR não ler, escreve o número do dorsal.</P>
      </Screen>
    );
  return (
    <Screen back eyebrow={`${r.titulo}${r.comeca ? ` · ${dayMonth(r.comeca)}` : ''}`} title={`${ath.length} inscritos`} footer={<Two><Btn2 label="Chat" href={`/sala-chat?id=${r.id}`} /><Btn label="Ler QR de check-in" onPress={() => setScan(true)} /></Two>}>
      <Stats items={[[num(ath.length), 'Inscritos'], [num(ath.filter((m) => m.dados.checkin).length), 'Check-in'], [String(r.dados.voluntarios ?? 0), 'Voluntários']]} />
      <SegSimple options={['Todos', 'Categoria', 'Sem check-in']} value={f} onChange={setF} />
      {msg ? <Note tone={msg.startsWith("Check-in:")?"g":"a"}>{msg}</Note> : null}
      {shown.map((m, i) => <Person key={m.atletaId} first={i === 0} name={m.nome} color={m.cor} photo={m.foto} sub={`${m.dados.categoria ?? ''} · dorsal ${m.dados.dorsal ?? '–'}${r.dados.valorKz && m.estado !== 'pago' ? ' · por pagar' : ''}`} right={m.dados.checkin ? <St t="Check-in" tone="g" /> : r.dados.valorKz&&!['pago','pronto'].includes(m.estado)?<St t="Pendente" tone="a"/>:<Mini label="Check-in" onPress={()=>check(m)}/>} />)}
      {!ath.length ? <Empty title="Ainda sem inscritos" sub="Partilha o evento no teu grupo." /> : null}
      <Note>O check-in é feito pelo QR da app de cada atleta.</Note>
    </Screen>
  );
}
