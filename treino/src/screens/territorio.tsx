import React, { useState } from 'react';
import { Text, View, ScrollView, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T, TERRITORY, type } from '../theme';
import { Icon, Mark } from '../brand';
import { StatusIsland } from '../status-island';
import { RunnerSection, RunnerSegment, RunnerTile } from './athlete-ui';
import { usePaymentOverlay } from '../lib/payment-overlay';
import { DEMO_WORLD, DEMO_CENTER } from '../lib/demo-config';
import { haptic } from '../motion';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { Btn, Btn2, Card, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Two, Txt, Up } from '../ui';
import { BigStat, IconBox, Person, Progress, SegSimple, ShareScreen, Summary } from '../kit';
import { useHere } from './tabs';
import { api } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { dayMonth, dec, first, km } from '../lib/fmt';

/* Território: TE5 disputa, TE6 o meu território, TE7 a tua cor, TE10 histórico, TE11 partilhar. */

// Marcos de área da temporada. Não há resgate de prémios por tamanho na API.
const AREAS = [0.5, 1, 2];
type Mine = { temporada: string; km2: number; circulos: number; cor: string; nome: string | null; desde: string | null; zonas: number; defesas: number };

/* ═════════════ TE6 · O meu território ═════════════ */
export function MeuTerritorioScreen() {
  const q=useApi<Mine>('/territorio/meu'),loc=useHere(),here=DEMO_WORLD?DEMO_CENTER:loc;
  const map=useApi<TerritoryFC>(here ? `/territorio?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : null);
  const [edit,setEdit]=useState<string|null>(null),[details,setDetails]=useState(false),[recenter,setRecenter]=useState(0);
  const overlay=usePaymentOverlay(x=>x.active),m=q.data,{height}=useWindowDimensions();
  const next=AREAS.find(n=>(m?.km2??0)<n),days=m?.desde?Math.max(1,Math.round((Date.now()-+new Date(m.desde))/86400000)):0;
  const features=map.data?.features??[],mineOnly=features.filter(f=>f.properties.eu);
  const save=useAction(async()=>{
    const nome=edit?.trim();if(!nome||nome.length<2)return;
    await api('/territorio/nome',{method:'PUT',body:{nome}});
    haptic('success');setEdit(null);q.reload();map.reload();
  });
  const metric=(value:string,label:string)=><View style={{flex:1,minWidth:0,gap:4,paddingHorizontal:4}}><Text style={{...type(22,600),color:C.paper}} adjustsFontSizeToFit numberOfLines={1}>{value}</Text><Text style={{...T.small,color:C.dkMuted}}>{label}</Text></View>;
  const footer=<View style={{gap:9}}>
   <View style={{gap:8}}>
    {q.error?<Problem error={q.error} onRetry={q.reload}/>:!m?<Loading/>:<View style={{gap:7}}>
      <Press accessibilityLabel={details?'Recolher detalhes do território':'Expandir detalhes do território'} accessibilityState={{expanded:details}} onPress={()=>setDetails(v=>!v)} style={{flexDirection:'row',alignItems:'center',gap:9}}>
       <View style={{width:37,height:37,borderRadius:19,backgroundColor:m.cor??C.accent,alignItems:'center',justifyContent:'center'}}><Mark color={C.ink} size={22}/></View>
       <View style={{flex:1,minWidth:0}}><Text style={{...T.small,color:C.dkMuted}}>O MEU TERRITÓRIO</Text><Text numberOfLines={1} style={{...T.h3,color:C.paper}}>{m.nome??'Dar um nome'}</Text></View><Icon name={details?'down':'up'} color={C.paper} size={20}/>
      </Press>
      <View style={{flexDirection:'row',gap:6}}>{metric(dec(m.km2??0,2),'km²')}{metric(days?days+' dias':'—','Posse')}{metric(String(m.defesas??0),'Defesas')}</View>
      {map.error?<Text style={{...T.small,color:C.accent}}>Não foi possível carregar os limites. <Text onPress={map.reload}>Tentar novamente</Text></Text>:null}
      {!!map.data&&!map.loading&&!map.error&&!mineOnly.length?<Text style={{...T.small,color:C.dkMuted}}>Ainda não existe uma zona tua neste mapa.</Text>:null}
    </View>}
    {details&&m?<ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:Math.min(180,height*.21)}} contentContainerStyle={{gap:8,paddingVertical:4}}>
      {edit!==null?<><Input label="Nome" value={edit} onChangeText={setEdit} maxLength={40} placeholder="Recanto 6AM"/><Two><Btn2 label="Cancelar" onPress={()=>setEdit(null)}/><Btn label={save.busy?'A guardar…':'Guardar nome'} disabled={save.busy||edit.trim().length<2} onPress={save.run}/></Two>{save.error?<Problem error={save.error}/>:null}</>:<RunnerTile label={m.nome?'Mudar nome':'Dar um nome'} icon="edit" onPress={()=>setEdit(m.nome??'')}/>}
      {next?<Progress left={dec(m.km2??0,2)+' de '+dec(next,1)+' km²'} right={'Faltam '+dec(next-(m.km2??0),2)+' km²'} pct={100*(m.km2??0)/next}/>:<P>Já conquistaste pelo menos 2 km² nesta temporada.</P>}
      <RunnerTile icon="list" label="Histórico" desc="Ganhos, perdas e defesas" href="/territorio/historico"/>
      <RunnerTile icon="territory" label="A tua cor" desc="Única no teu bairro" href="/territorio/cor"/>
      <RunnerTile icon="lock" label="Segurança" desc="Zona de casa escondida e horários" href="/territorio/regras"/>
    </ScrollView>:null}
   </View>
   <Two><Btn2 label="Partilhar" href="/territorio/partilhar"/><Btn label={m?.km2?'Aumentar território':'Conquistar zona'} href="/territorio/fechar"/></Two>
  </View>;
  return <Screen bare flush scroll={false} title="O meu território" footer={footer}>
   <View style={{flex:1,minHeight:90,backgroundColor:C.sand}}>
    <RealMap style={{flex:1,width:'100%',borderRadius:0}} height={0} center={here??undefined} follow={here} zoom={14} recenterKey={recenter} territory={map.data} territoryLabels={DEMO_WORLD} positionDot me={here} interactive/>
    <View pointerEvents={overlay?'none':'box-none'} style={{position:'absolute',top:9,left:0,right:0,alignItems:'center',opacity:overlay?0:1}}>
     <StatusIsland label={m?.nome??'O meu território'} detail={DEMO_WORLD?'MUNTU · SIMULAÇÃO':'MAPA DO TERRITÓRIO'} icon="territory" onPress={()=>setDetails(v=>!v)}/>
    </View>
    <Press accessibilityLabel="Centrar mapa" onPress={()=>setRecenter(v=>v+1)} style={{position:'absolute',right:12,bottom:12,width:44,height:44,borderRadius:22,backgroundColor:C.paper,alignItems:'center',justifyContent:'center'}}><Icon name="pin" color={C.ink} size={23}/></Press>
   </View>
  </Screen>;
}

/* ═════════════ TE7 · A tua cor ═════════════ */
export function TerritorioCorScreen() {
  const mine = useApi<Mine>('/territorio/meu');
  const used = useApi<{ ocupadas: string[] }>('/territorio/cores');
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy,setBusy]=useState(false);
  const cur = sel ?? mine.data?.cor ?? TERRITORY[0].hex;
  const taken = new Set((used.data?.ocupadas ?? []).map((x) => x.toLowerCase()));
  const save = async () => {
    if(busy||!mine.data||!used.data||taken.has(cur.toLowerCase())&&cur.toLowerCase()!==mine.data.cor?.toLowerCase())return;
    setBusy(true);setErr(null);
    try {
      await api('/eu/perfil', { method: 'PATCH', body: { cor: cur } });
      haptic('success');
      router.back();
    } catch (e) {
      setErr((e as Error).message);
    } finally {setBusy(false)}
  };
  const name = TERRITORY.find((x) => x.hex === cur)?.name ?? 'A tua cor';
  return (
    <Screen back eyebrow="Cada atleta tem uma cor única na cidade" title="A tua cor" footer={<Btn label={busy?"A guardar…":"Guardar cor"} disabled={busy||!mine.data||!used.data||cur===mine.data.cor||taken.has(cur.toLowerCase())} onPress={save} />}>
      {mine.error||used.error?<Problem error={mine.error??used.error} onRetry={()=>{mine.reload();used.reload()}}/>:null}
      {mine.loading||used.loading?<Loading/>:null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {TERRITORY.map((c) => {
          const occ = taken.has(c.hex.toLowerCase()) && c.hex.toLowerCase() !== mine.data?.cor?.toLowerCase();
          return (
            <Press key={c.hex} accessibilityRole="radio" accessibilityLabel={c.name+(occ?' ocupada':'')} accessibilityState={{checked:cur===c.hex,disabled:occ}} disabled={occ||!used.data||!mine.data||busy} onPress={occ ? undefined : () => (setSel(c.hex), haptic('select'))} style={{ width: '22%', minWidth: 70, gap: 6, opacity: occ ? 0.35 : 1 }}>
              <View style={{ height: 64, borderRadius:18, alignItems:'center',justifyContent:'center', backgroundColor: c.hex, borderWidth: cur === c.hex ? 3 : 0, borderColor: C.ink }}>{cur===c.hex?<Icon name="check" color={C.paper} size={24}/>:null}</View>
              <Text style={T.mini}>{`${c.name}${occ ? ' · ocupada' : ''}`}</Text>
            </Press>
          );
        })}
      </View>
      <P>As cores com pouca opacidade já pertencem a outros atletas do teu bairro. A tua aparece em todos os mapas e no cartão de resultado.</P>
      <Lab>Pré-visualização</Lab>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: cur, opacity: 0.85 }} />
          <View>
            <Txt style={T.bodyStrong}>{name}</Txt>
            <Lab>{`${mine.data?.nome ?? 'O teu território'} · ${dec(mine.data?.km2 ?? 0, 2)} km²`}</Lab>
          </View>
        </View>
      </Card>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ TE10 · Histórico ═════════════ */
type Hist = { ganhos: number; perdidos: number; maiorKm2: number; lista: any[] };
export function TerritorioHistoricoScreen() {
  const q = useApi<Hist>('/territorio/historico');
  const mine = useApi<Mine>('/territorio/meu');
  const [f, setF] = useState(0);
  const items = (q.data?.lista ?? []).filter((x) => f === 0 || (f === 1 ? x.tipo === 'ganho' : x.tipo === 'perdido'));
  const days = mine.data?.desde ? Math.max(1, Math.round((Date.now() - +new Date(mine.data.desde)) / 86_400_000)) : 0;
  return (
    <Screen back eyebrow={`${mine.data?.nome ?? 'O teu território'} e anteriores`} title="Histórico">
      {q.data ? <Stats items={[[String(q.data.ganhos), 'Ganhos'], [String(q.data.perdidos), 'Perdidos'], [dec(q.data.maiorKm2, 2), 'Maior km²'], [String(days), 'Dias de posse']]} /> : !q.error?<Loading />:null}
      <RunnerSegment items={['Tudo','Ganhos','Perdidos']} selected={f} onChange={setF}/>
      {items.map((x, i) => (
        <Up key={x.id + x.tipo} delay={Math.min(i * 30, 200)}>
          {x.tipo === 'ganho' ? (
            <Row first={i === 0} left={<IconBox name="territory" tone="orange" />} title={`Fechaste um círculo de ${dec(x.km2, 2)} km²`} sub={`${dayMonth(x.em)} · ${km(x.perimetroM, 1)} km${(x.tiraste??[]).length ? ` · tiraste a ${(x.tiraste??[]).map((t: any) => first(t.nome)).join(', ')}` : ''}`} right={<St t="Ganho" tone="g" />} href={x.actividadeId ? `/actividade?id=${x.actividadeId}` : undefined} />
          ) : (
            <Row first={i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: x.por.cor }} />} title={`${first(x.por.nome)} tirou-te ${dec(x.km2, 2)} km²`} sub={dayMonth(x.em)} right={<St t="Perdido" tone="r" />} href={`/territorio/disputa?atleta=${x.por.atletaId}&km2=${x.km2}`} />
          )}
        </Up>
      ))}
      {q.data && !items.length ? (
        q.data.lista.length ? <Empty title={f === 2 ? 'Ainda não perdeste território' : 'Ainda não ganhaste território'} /> :
          <Empty title="Ainda sem histórico" sub="Fecha o teu primeiro círculo a correr." action={<Mini label="Fechar um círculo" href="/territorio/fechar" />} />
      ) : null}
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
    </Screen>
  );
}

/* ═════════════ TE5 · Território em disputa ═════════════ */
export function TerritorioDisputaScreen() {
  const { atleta, km2 }=useLocalSearchParams<{atleta:string;km2?:string}>();
  const q=useApi<any>(atleta?`/atletas/${atleta}/perfil`:null),loc=useHere(),here=DEMO_WORLD?DEMO_CENTER:loc;
  const map=useApi<TerritoryFC>(here?`/territorio?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}`:null);
  const [details,setDetails]=useState(false),overlay=usePaymentOverlay(x=>x.active),a=q.data,name=first(a?.nome??'Atleta');
  const footer=<View style={{gap:8}}>
   {a?<Press accessibilityRole="button" accessibilityLabel={details?'Recolher disputa':'Expandir disputa'} accessibilityState={{expanded:details}} onPress={()=>setDetails(v=>!v)} style={{flexDirection:'row',alignItems:'center',gap:9}}>
      <View style={{backgroundColor:a.cor??C.accent,width:39,height:39,borderRadius:20,alignItems:'center',justifyContent:'center'}}><Icon name="territory" size={22}/></View>
      <View style={{flex:1,minWidth:0}}><Text style={{...T.bodyStrong,color:C.paper}}>{a.nome}</Text><Text style={{...T.small,color:C.dkMuted}}>{km2&&Number.isFinite(Number(km2))?dec(Number(km2),2)+' km² em disputa':'Território em disputa'}</Text></View><Icon name={details?'down':'up'} color={C.paper} size={20}/>
   </Press>:q.error?<Problem error={q.error} onRetry={q.reload}/>:atleta?<Loading/>:<P>Não foi indicado um atleta para a disputa.</P>}
   {details?<ScrollView style={{maxHeight:170}} contentContainerStyle={{gap:7}}><Text style={{...T.small,color:C.dkMuted}}>Para recuperar terreno, fecha um novo círculo sobre a zona disputada. Entre 22:00 e 05:00 o território não muda de dono.</Text>{a?<RunnerTile icon="profile" label="Perfil do atleta" href={`/atleta?id=${atleta}`}/>:null}</ScrollView>:null}
   {map.error?<Problem error={map.error} onRetry={map.reload}/>:null}
   <Two><Btn2 label="Desafiar" onPress={atleta&&a?()=>router.push(`/chase?adversario=${atleta}`):undefined}/><Btn label="Defender agora" href="/territorio/fechar"/></Two>
  </View>;
  return <Screen bare flush scroll={false} title="Território em disputa" footer={footer}>
    <View style={{flex:1,minHeight:90,backgroundColor:C.sand}}>
      <RealMap height={0} style={{flex:1,width:'100%'}} center={here??undefined} territory={map.data} territoryLabels={DEMO_WORLD} zoom={14} interactive/>
      <View pointerEvents={overlay?'none':'box-none'} style={{position:'absolute',left:0,right:0,top:9,opacity:overlay?0:1}}><StatusIsland label={a?'Disputa · '+name:'Território em disputa'} detail={DEMO_WORLD?'MUNTU · SIMULAÇÃO':'MAPA DO TERRITÓRIO'} icon="flag" onPress={()=>setDetails(v=>!v)}/></View>
    </View>
  </Screen>;
}

/* ═════════════ TE11 · Partilhar território ═════════════ */
export function TerritorioPartilharScreen() {
  const q=useApi<Mine>('/territorio/meu'),m=q.data;
  const lb = useApi<any>('/territorio/classificacao');
  const pos = lb.data?.lista?.findIndex((x: any) => x.eu);
  if(!m)return <Screen back eyebrow="Território" title="Partilhar território">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
  return (
    <ShareScreen kicker={`Território${pos != null && pos >= 0 ? ` · ${pos + 1}.º` : ''}`} title={m?.nome ? `O meu território · ${m.nome}` : 'O meu território no MUNTU RUN'} sub={m ? `${dec(m.km2, 2)} km² · ${(m.circulos??0)} círculo${(m.circulos??0) === 1 ? '' : 's'} este mês` : ''}>
      {m ? <BigStat n={dec(m.km2, 2)} l="km²" color={m.cor} /> : null}
    </ShareScreen>
  );
}
