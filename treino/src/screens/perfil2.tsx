import {WorkSteps,WorkFeedback} from '../ux-feedback';
import {lengthError,UX} from '../lib/ux-rules';
import {useBrandRefresh,BrandRefreshGesture} from '../brand-refresh';
import {useFrame} from '../responsive';
import {IDLE_ISLAND_SURFACE,islandWidth,islandHeight,topIslandGap} from '../lib/island-layout';
import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Animated,{useSharedValue,useAnimatedStyle,useAnimatedScrollHandler,useReducedMotion,withSpring} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusIsland } from '../status-island';
import {usePaymentOverlay} from '../lib/payment-overlay';
import { useInteractionStatus } from '../lib/interaction-status';
import { C, T, type } from '../theme';
import { haptic } from '../motion';
import { Icon, Mark, type IconName } from '../brand';
import { Btn, Btn2, Card, Chips, Empty, Face, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up, useInk } from '../ui';
import { Check, Choice, Composer, ini, kz, MessageList, Person, shareText, Summary } from '../kit';
import { Sheet } from '../pay';
import { AtletaProcura as ProcurarAtletas } from './social';
import {CommentComposer,CommentRows} from './community-chat-design';
import { FeedCard, shareMuntu, useDemoReposts, RepostGlyph, feedImageSource } from './community-feed';
import { AthleteListRow, RunnerAction, RunnerAvatar, RunnerHero, RunnerCover, OwnRunnerIdentity, RunnerProfileCounts, RunnerMetrics, RunnerSocialMetrics, RunnerSearch, RunnerSection, RunnerSegment, RunnerTile, displayNumber, normalizedName } from './athlete-ui';
import { DEMO_WORLD } from '../lib/demo-config';
import { api, apiUrl, useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { pickMedia } from '../lib/access';
import {getShareDraft,removeShareDraft} from '../lib/share-draft';
import { dayMonth, dur, first, hhmm, km, pace, when } from '../lib/fmt';
import {NoticeAvatar,toneFor,relativeTime,destination,actionLabel,type Notice} from './home-notice-island';

/* ═════════════ Perfil e publicações, perfil de outro atleta, patrocínios e notificações ═════════════ */

const mil = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil` : String(n));
const media = (u: string) => (u.startsWith('/v1/') ? `${apiUrl().replace(/\/v1$/, '')}${u}` : u);

function StatsRow({ items }: { items: [string, string, string?][] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {items.map(([n, l, href]) => (
        <Press key={l} href={href} style={{ flex: 1, backgroundColor: C.sand, padding: 10 }}>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 22 }}>{n}</Txt>
          <Lab>{l}</Lab>
        </Press>
      ))}
    </View>
  );
}

/** Grelha de publicações (fotos, vídeos, corridas, desafios). */
function PostGrid({ atleta,selected,onSelect }: { atleta: string;selected?:number;onSelect?:(i:number)=>void }) {
 const [localTab,setLocalTab]=useState(0);const tab=selected??localTab,setTab=onSelect??setLocalTab;
 const me=useSession(s=>s.userId),mine=me===atleta,reposts=useDemoReposts();
 const q=useApi<any[]>(tab!==1?`/publicacoes?atleta=${atleta}`:null);
 const data=Array.isArray(q.data)?q.data:[];
 const labels=['Publicações','Republicações','Média','Corridas'];
 const items=data.filter(p=>tab===2?!!p.media?.length:tab===3?p.tipo==='corrida'||!!p.actividade:true);
 const row=tab===1?(DEMO_WORLD&&mine?reposts:[]):items;
 return <View style={{gap:12}}>
  <View style={{flexDirection:'row',borderBottomWidth:1,borderColor:C.line,gap:3,backgroundColor:C.paper,borderTopLeftRadius:19,borderTopRightRadius:19}}>
   {labels.map((label,i)=><Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:i===tab}} key={label} onPress={()=>{haptic('select');setTab(i);}} style={{flex:1,minHeight:58,paddingVertical:8,borderBottomWidth:2,borderBottomColor:i===tab?C.accent:'transparent',alignItems:'center',justifyContent:'center',gap:5}}>{i===1?<RepostGlyph color={i===tab?C.accent:C.muted}/>:<Icon name={i===0?'list':i===2?'grid':'run'} size={20} color={i===tab?C.accent:C.muted}/>}<Text adjustsFontSizeToFit numberOfLines={1} style={{...T.small,fontSize:10,color:i===tab?C.ink:C.muted}}>{label}</Text></Pressable>)}
  </View>
  {tab===1?<P>{DEMO_WORLD?'Republicações locais da demonstração.':'As republicações precisam de suporte do servidor e ainda não estão disponíveis.'}</P>:null}
  {tab!==1&&q.error?<Problem error={q.error} onRetry={q.reload}/>:tab!==1&&!q.data?<Loading/>:!row.length?<Empty title={tab===1?'Sem republicações':tab===2?'Sem fotografias ou vídeos':tab===3?'Sem corridas partilhadas':'Sem publicações'} sub={mine&&tab===0?'Partilha o teu primeiro momento da corrida.':'As próximas partilhas aparecem aqui.'}/>:tab===2?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{row.map(p=>{const m=p.media?.[0];return <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.legenda||'Ver publicação'} onPress={()=>router.push(`/publicacao?id=${p.id}`)} style={{width:'47%',flexGrow:1,aspectRatio:1,borderRadius:18,overflow:'hidden',backgroundColor:C.ink,justifyContent:'space-between',padding:12}}>{m?.tipo==='foto'&&m.url?<Image source={feedImageSource(m.url)} style={{position:'absolute',width:'100%',height:'100%'}}/>:null}<View style={{alignSelf:'flex-start',padding:8,borderRadius:18,backgroundColor:C.dk2}}><Icon name={m?.tipo==='video'?'video':'image'} color={C.paper} size={19}/></View><Text style={{...T.small,color:C.paper}} numberOfLines={2}>{p.legenda||p.texto||''}</Text></Pressable>;})}</View>:row.map(p=><View key={p.id} style={{gap:6}}>{tab===1?<View style={{flexDirection:'row',alignItems:'center',gap:6,paddingLeft:6}}><RepostGlyph size={16}/><Text style={{...T.small,color:C.muted}}>Republicaste · demonstração</Text></View>:null}<FeedCard entry={p} post/></View>)}
 </View>;
}
const total=(n:unknown)=>typeof n==='number'?mil(n):displayNumber(n);
const fmtTime=(n:unknown)=>typeof n==='number'&&n>0?dur(n):'—';
const go=(href:string)=>router.push(href as never);
const profileMetrics=(p:any,mine=false)=>[
 {value:total(p.seguidores),label:'Seguidores',icon:'community' as const,href:`/seguidores?id=${p.id}`},
 {value:total(p.aSeguir),label:'A seguir',icon:'addPerson' as const,href:`/seguidores?id=${p.id}&lista=seguindo`},
 {value:displayNumber(p.kmAno),label:`Km em ${new Date().getFullYear()}`,icon:'run' as const},
 {value:mine?fmtTime(p.melhor10k):displayNumber(p.vitorias),label:mine?'Melhor 10 km':'Vitórias',icon:'trophy' as const},
];

/* ═════════════ N5 · Perfil ═════════════ */
const PROFILE_TABS=['Publicações','Republicações','Média','Corridas'] as const;
const profileSpring={stiffness:270,damping:29,mass:.82,overshootClamping:true};
type ProfileOption={label:string;icon:IconName;href:string};
const accountOptions=(id:string):{title:string;items:ProfileOption[]}[]=>([
 {title:'Conta e segurança',items:[{label:'Editar perfil',icon:'edit',href:'/editar-perfil'},{label:'Verificação de identidade',icon:'shield',href:'/definicoes/bi'},{label:'Privacidade',icon:'eye',href:'/privacidade'},{label:'Contacto de emergência',icon:'warn',href:'/definicoes/emergencia'}]},
 {title:'Pagamentos',items:[{label:'Carteira',icon:'wallet',href:'/carteira'},{label:'Métodos de pagamento',icon:'bank',href:'/metodos'}]},
 {title:'Preferências da aplicação',items:[{label:'Notificações',icon:'bell',href:'/notificacoes'},{label:'Tipos de aviso',icon:'bell',href:'/avisos'},{label:'Dispositivos',icon:'device',href:'/dispositivos'},{label:'Idioma e unidades',icon:'globe',href:'/definicoes/idioma'},{label:'Acessos do telemóvel',icon:'settings',href:'/permissoes'},{label:'Sincronizar corridas',icon:'run',href:'/sincronizar'},{label:'Corridas em revisão',icon:'warn',href:'/revisao'},{label:'Servidor',icon:'link',href:'/servidor'}]},
 {title:'Treino e actividade',items:[{label:'Calendário',icon:'calendar',href:'/calendario'},{label:'Evolução e saúde',icon:'chart',href:'/evolucao'},{label:'Histórico',icon:'run',href:'/publicacoes'},{label:'Conquistas',icon:'trophy',href:'/conquistas'},{label:'Território',icon:'territory',href:'/territorio/meu'}]},
 {title:'Comunidade e negócios',items:[{label:'Grupos',icon:'community',href:'/grupos-de?id='+id},{label:'Mensagens',icon:'message',href:'/comunidade?section=messages'},{label:'Prémios',icon:'gift',href:'/recompensas'},{label:'Marcas',icon:'star',href:'/patrocina-me'},{label:'Contratos',icon:'doc',href:'/propostas'}]},
 {title:'Dados e sessão',items:[{label:'Termos e privacidade',icon:'book',href:'/termos'},{label:'Terminar sessão',icon:'close',href:'/definicoes/sair'},{label:'Apagar conta',icon:'warn',href:'/definicoes/apagar'}]},
]);
function ProfileIsland({top=false,expanded,onToggle,tab,onTab,id,onNavigate}:{top?:boolean;expanded:boolean;onToggle:()=>void;tab:number;onTab:(i:number)=>void;id:string;onNavigate:(href:string)=>void}){
 const {width,height}=useFrame(),reduce=useReducedMotion(),active=useInteractionStatus(s=>s.current);
 const [contentH,setContentH]=useState(0);
 const maxWidth=islandWidth(width,520,true),panelHeight=islandHeight(height,top?(contentH||360):186,230,top?.50:.40);
 const widthTarget=expanded?maxWidth:islandWidth(width,top?196:252);
 const progress=useSharedValue(expanded?1:0),w=useSharedValue(widthTarget);
 useEffect(()=>{progress.value=reduce?Number(expanded):withSpring(Number(expanded),profileSpring);w.value=reduce?widthTarget:withSpring(widthTarget,profileSpring);},[expanded,reduce,widthTarget]);
 const shell=useAnimatedStyle(()=>({width:w.value,borderRadius:26,backgroundColor:top?IDLE_ISLAND_SURFACE:C.ink}));
 const panel=useAnimatedStyle(()=>({height:panelHeight*progress.value,opacity:progress.value}));
 if(top&&active)return <StatusIsland onlyActive/>;
 const toggle=()=>{haptic('select');onToggle();};
 const item=(x:ProfileOption)=><Pressable accessibilityRole="button" accessibilityLabel={x.label} key={x.href} onPress={()=>onNavigate(x.href)} style={profileStyle.accountRow}><View style={profileStyle.optionGlyph}><Icon name={x.icon} size={20} color={C.accent}/></View><Text style={[profileStyle.tileText,{fontSize:14,flex:1}]}>{x.label}</Text><Icon name="chevron" color={C.dkMuted} size={16}/></Pressable>;
 return <Animated.View style={[profileStyle.island,shell]} testID={top?'profile-account-island':'profile-navigation-island'}>
  {!top?<Animated.View pointerEvents={expanded?'auto':'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} style={[{overflow:'hidden'},panel]}>
   <View style={{gap:10,paddingBottom:6}}><View style={profileStyle.optionGrid}>{PROFILE_TABS.map((label,i)=><Pressable accessibilityRole="button" accessibilityLabel={'Ver '+label} key={label} onPress={()=>onTab(i)} style={[profileStyle.tile,tab===i&&{backgroundColor:'#52361f'}]}>{i===1?<RepostGlyph color={C.accent}/>:<Icon name={i===0?'list':i===2?'grid':'run'} size={18} color={C.accent}/>}<Text style={profileStyle.tileText}>{label}</Text></Pressable>)}</View>
   <View style={{flexDirection:'row',gap:6}}>{[{label:'Início',icon:'home',href:'/inicio'},{label:'Competir',icon:'compete',href:'/competir'},{label:'Comunidade',icon:'community',href:'/comunidade'}].map(x=><Pressable accessibilityRole="button" accessibilityLabel={'Ir para '+x.label} key={x.href} onPress={()=>onNavigate(x.href)} style={[profileStyle.tile,{flexBasis:0,flex:1,justifyContent:'center',paddingHorizontal:4}]}><Icon name={x.icon as IconName} size={17} color={C.accent}/><Text style={profileStyle.tileText} numberOfLines={1} adjustsFontSizeToFit>{x.label}</Text></Pressable>)}</View></View>
  </Animated.View>:null}
  <View style={profileStyle.islandRow}>
   <Pressable accessibilityRole="button" accessibilityLabel={top?'Conta e opções':'Ir para Início'} onPress={top?toggle:()=>onNavigate('/inicio')} style={profileStyle.logo}>{top?<Icon name="settings" color={C.ink} size={20}/>:<Mark color={C.ink} size={24}/>}</Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={top?'Expandir conta e opções':'Expandir navegação do perfil'} accessibilityState={{expanded}} onPress={toggle} style={{flex:1,minWidth:0}}>{!top?<Text style={profileStyle.islandMeta}>PERFIL · {PROFILE_TABS[tab].toUpperCase()}</Text>:null}<Text style={profileStyle.islandTitle} numberOfLines={1}>{top?'Conta e opções':PROFILE_TABS[tab]}</Text></Pressable>
   {!top?<Pressable accessibilityRole="button" accessibilityLabel="Nova publicação" onPress={()=>onNavigate('/publicar')} style={profileStyle.smallCircle}><Icon name="plus" color={C.paper} size={21}/></Pressable>:null}
   <Pressable accessibilityRole="button" accessibilityLabel={top?'Mostrar opções da conta':'Mostrar opções do perfil'} accessibilityState={{expanded}} onPress={toggle} style={profileStyle.smallCircle}><Icon name={expanded?(top?'up':'down'):(top?'down':'up')} color={C.paper} size={18}/></Pressable>
  </View>
  {top?<Animated.View pointerEvents={expanded?'auto':'none'} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} style={[{overflow:'hidden'},panel]}>
   <ScrollView nestedScrollEnabled showsVerticalScrollIndicator onContentSizeChange={(_,h)=>setContentH(h)} contentContainerStyle={{gap:16,paddingBottom:12,paddingTop:12}}>
    {accountOptions(id).map(group=><View key={group.title} style={{gap:6}}><Text style={profileStyle.optionHeading}>{group.title.toUpperCase()}</Text><View style={profileStyle.accountGroup}>{group.items.map(item)}</View></View>)}
   </ScrollView>
  </Animated.View>:null}
 </Animated.View>;
}
function useProfileCoverMotion(){
 const {width}=useWindowDimensions(),height=Math.max(118,Math.min(154,width*.36)),y=useSharedValue(0);
 const scroll=useAnimatedScrollHandler({onScroll:e=>{y.value=e.contentOffset.y;}});
 const docked=topIslandGap(Platform.OS,4)===0;
 const island=useAnimatedStyle(()=>({top:docked?0:Math.max(4,(height-54)/2-y.value)}));
 return{height,scroll,island,y};
}
export function PerfilScreen(){
 const overlay=usePaymentOverlay(x=>x.active);
 const me=useSession(s=>s.userId),q=useApi<any>(me?`/atletas/${me}/perfil`:null),p=q.data;
 const [tab,setTab]=useState(0),[top,setTop]=useState(false),[bottom,setBottom]=useState(false),[toast,setToast]=useState<string|null>(null);
 const ins=useSafeAreaInsets(),cover=useProfileCoverMotion(),refresh=useBrandRefresh(undefined,cover.y,!top);
 const navigate=(href:string)=>{setTop(false);setBottom(false);router.navigate(href as never);};
 const select=(i:number)=>{setTab(i);setBottom(false);};
 const share=useAction(async()=>{const text=await shareMuntu('/atleta?id='+p.id,p.nome+' no MUNTU RUN');if(text)setToast(text);});
 return <Screen bare scroll={false} flush>
  <View style={{flex:1}}>
   <BrandRefreshGesture gesture={refresh.gesture} touchAction="pan-y"><Animated.ScrollView {...refresh.scrollProps} onScroll={cover.scroll} scrollEventThrottle={16} scrollEnabled={!top} style={{flex:1}} contentContainerStyle={{paddingBottom:14}} showsVerticalScrollIndicator={false}>
    <RunnerCover person={p} height={cover.height}/>
    {!p?<View style={{padding:14}}>{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading label="A carregar o perfil…"/>}</View>:<>
      <OwnRunnerIdentity person={p} onEdit={()=>navigate('/editar-perfil')} onShare={share.run}/>
      <View style={{paddingHorizontal:14,gap:4}}>
       {DEMO_WORLD?<Text style={{...type(9,600,.08),color:C.muted,marginTop:2}}>DEMONSTRAÇÃO · DADOS FICTÍCIOS</Text>:null}
       {toast?<Note tone="g">{toast}</Note>:null}{share.error?<Problem error={share.error}/>:null}
       <RunnerProfileCounts items={profileMetrics(p,true).slice(0,2).reverse()}/>
       <PostGrid atleta={p.id} selected={tab} onSelect={select}/>
      </View>
    </>}
   </Animated.ScrollView></BrandRefreshGesture>{refresh.indicator}
   <Animated.View testID="profile-cover-island-anchor" pointerEvents={overlay?'none':'box-none'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={[{position:'absolute',left:0,right:0,zIndex:20,opacity:overlay?0:1},cover.island]}><ProfileIsland top expanded={top} onToggle={()=>{setTop(v=>!v);setBottom(false);}} tab={tab} onTab={select} id={me??''} onNavigate={navigate}/></Animated.View>
   <View pointerEvents={overlay?'none':'auto'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={{paddingTop:3,paddingBottom:7,opacity:overlay?0:1}}><ProfileIsland expanded={bottom} onToggle={()=>{setBottom(v=>!v);setTop(false);}} tab={tab} onTab={select} id={me??''} onNavigate={navigate}/></View>
  </View>
 </Screen>;
}
const profileStyle=StyleSheet.create({
 island:{alignSelf:'center',padding:7,backgroundColor:C.ink,borderWidth:0,shadowColor:C.ink,shadowOpacity:.14,shadowRadius:8,shadowOffset:{width:0,height:3},elevation:4,overflow:'hidden'},
 islandRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:38},logo:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',backgroundColor:C.accent},smallCircle:{width:38,height:38,borderRadius:19,alignItems:'center',justifyContent:'center',backgroundColor:C.dk2},
 islandMeta:{...type(9,600,.06),color:C.dkMuted},islandTitle:{...type(13,600),color:C.paper},optionGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},tile:{flexBasis:'47%',flexGrow:1,minWidth:0,minHeight:42,flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:10,paddingVertical:8,borderRadius:14,backgroundColor:C.dk2},tileText:{...type(11,500),color:C.paper,flexShrink:1},optionHeading:{...type(10,600,.12),color:C.dkMuted,paddingHorizontal:9,paddingTop:5},accountGroup:{backgroundColor:C.dk2,borderRadius:19,padding:5,gap:3},accountRow:{flexDirection:'row',alignItems:'center',minHeight:54,gap:11,paddingHorizontal:8,borderRadius:14},optionGlyph:{width:35,height:35,borderRadius:18,backgroundColor:C.dk3,alignItems:'center',justifyContent:'center'},
});

/* ═════════════ AP1 · Perfil de outro atleta ═════════════ */
export function AtletaScreen(){
 const {id}=useLocalSearchParams<{id?:string}>(),me=useSession(s=>s.userId);
 if(!id)return <ProcurarAtletas/>;
 if(id===me)return <PerfilScreen/>;
 return <Atleta key={id} id={id}/>;
}
function Atleta({id}:{id:string}){
 const cover=useProfileCoverMotion(),overlay=usePaymentOverlay(s=>s.active),refresh=useBrandRefresh(undefined,cover.y);
 const q=useApi<any>(`/atletas/${id}/perfil`),[dare,setDare]=useState(false),[more,setMore]=useState(false),[toast,setToast]=useState<string|null>(null);
 const follow=useAction(async()=>{
  const previous=q.data;if(!previous)return;const on=!previous.relacao?.aSeguir;
  q.setData((x:any)=>x?{...x,relacao:{...x.relacao,aSeguir:on},seguidores:typeof x.seguidores==='number'?Math.max(0,x.seguidores+(on?1:-1)):x.seguidores}:x);
  try{await api(`/atletas/${id}/seguir`,{method:on?'POST':'DELETE'});haptic('select');setToast(on?`Segues ${first(previous.nome)}`:null);q.reload();}catch(e){q.setData(previous);throw e;}
 });
 const share=useAction(async()=>{const result=await shareMuntu('/atleta?id='+id,q.data.nome+' no MUNTU RUN'); if(result)setToast(result);});
 const p=q.data;
 if(!p)return <Screen back eyebrow="Comunidade" title="Atleta">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
 const r=p.relacao??{},name=first(p.nome),relation=[r.amigos?'Amigos MUNTU':r.segueTe?'Segue-te':null,r.emComum?`${r.emComum} amigos em comum`:null].filter(Boolean).join(' · ');
 return <Screen bare flush scroll={false} back title="Perfil de atleta"
  footer={<View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}><RunnerAction label="Mensagem" icon="message" onPress={()=>router.navigate(('/comunidade?com='+id)as never)}/><RunnerAction label="Desafiar" icon="flag" primary onPress={()=>setDare(true)}/></View>}>
  <View style={{flex:1}}>
   <BrandRefreshGesture gesture={refresh.gesture} touchAction="pan-y"><Animated.ScrollView {...refresh.scrollProps} onScroll={cover.scroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} style={{flex:1}} contentContainerStyle={{paddingBottom:14}}>
    <RunnerCover person={p} height={cover.height}/>
    <OwnRunnerIdentity person={p} relation={relation} actionLabel={follow.busy?'A atualizar…':r.aSeguir?'A seguir':'Seguir'} actionIcon={r.aSeguir?'check':'addPerson'} busy={follow.busy} onEdit={follow.run} onShare={share.run}/>
    <View style={{paddingHorizontal:14,gap:8}}>
      {toast?<Note tone="g">{toast}</Note>:null}{follow.error||share.error?<Problem error={follow.error||share.error}/>:null}
      <RunnerProfileCounts items={profileMetrics(p).slice(0,2).reverse()}/>
      <PostGrid atleta={id}/>
      <RunnerTile label="Grupos" icon="community" desc="Grupos deste atleta" href={`/grupos-de?id=${id}`}/>
        <RunnerSection title="Marcas pessoais" eyebrow="Competição">
   <View style={{backgroundColor:C.ink,borderRadius:23,padding:16,gap:10}}><Text style={{...T.lab,color:C.dkMuted}}>Tu vs {name}</Text><Text style={{fontFamily:'Outfit_500Medium',fontSize:36,color:C.paper}}>{r.frenteAFrente??'—'}</Text><Text style={{...T.small,color:C.dkMuted}}>Histórico de desafios entre vocês</Text><View style={{flexDirection:'row',gap:5}}>{(['5k','10k','21k'] as const).map(k=><View key={k} style={{flex:1,minWidth:0,borderRadius:15,padding:10,backgroundColor:C.dk2,gap:4}}><Text style={{...T.small,color:C.dkMuted}}>{k.replace('k',' km')}</Text><Text style={{fontFamily:'Outfit_500Medium',fontSize:15,color:C.paper}} adjustsFontSizeToFit numberOfLines={1}>{fmtTime(p.marcas?.[k])}</Text></View>)}</View></View>
   <RunnerTile label="Desafiar na sombra" icon="ghost" desc="Corre contra a marca do atleta" href={`/sombra/desafiar?atleta=${id}`}/>
   {(p.aceitaPatrocinios||DEMO_WORLD)?<RunnerTile label="Patrocinar" icon="star" desc="Consultar media kit" href={`/media-kit?id=${id}`}/>:null}
  </RunnerSection>
    </View>
   </Animated.ScrollView></BrandRefreshGesture>{refresh.indicator}
   <Animated.View testID="profile-cover-island-anchor" pointerEvents={overlay?'none':'box-none'} accessibilityElementsHidden={overlay} importantForAccessibility={overlay?'no-hide-descendants':'auto'} style={[{position:'absolute',left:0,right:0,zIndex:20,opacity:overlay?0:1},cover.island]}><StatusIsland label="Opções do atleta" icon="profile" detail={DEMO_WORLD?'MUNTU · SIMULAÇÃO':'MUNTU RUN'} onPress={()=>setMore(true)}/></Animated.View>
  </View>
  <Sheet open={dare} onClose={()=>setDare(false)}>
   <RunnerSection title={`Desafiar ${name}`} eyebrow="Escolhe o jogo">
    <RunnerTile label="Revanche" icon="flag" desc={r.frenteAFrente?`Histórico ${r.frenteAFrente} · nova corrida`:'Nova corrida contigo'} onPress={()=>{setDare(false);go(`/desafio?contra=${id}&jogo=corrida`);}}/>
    <RunnerTile label="Presencial" icon="pin" desc="Juntos no mesmo sítio" onPress={()=>{setDare(false);go(`/desafio?contra=${id}&onde=presencial`);}}/>
    <RunnerTile label="À distância" icon="globe" desc="Cada um onde está" onPress={()=>{setDare(false);go(`/desafio?contra=${id}&onde=distancia`);}}/>
    <RunnerTile label="Sombra" icon="ghost" desc="Bater uma marca pessoal" onPress={()=>{setDare(false);go(`/sombra/desafiar?atleta=${id}`);}}/>
   </RunnerSection><Btn2 label="Cancelar" onPress={()=>setDare(false)}/>
  </Sheet>
  <MaisOpcoes open={more} onClose={()=>setMore(false)} p={p} onDone={setToast}/>
 </Screen>;
}

/* ═════════════ RP0 · Mais opções ═════════════ */
function MaisOpcoes({open,onClose,p,onDone}:{open:boolean;onClose:()=>void;p:any;onDone:(t:string)=>void}){
 const action=useAction(async(tipo:'bloqueio'|'silencio'|'amigos')=>{
  if(tipo==='amigos')await api('/eu/mensagens',{method:'PATCH',body:{soAmigos:true}});
  else await api(`/bloqueios/${p.id}`,{method:'POST',body:{tipo}});
  onClose();onDone(tipo==='amigos'?'Só amigos te podem escrever.':tipo==='silencio'?`Já não vês as corridas de ${first(p.nome)} no feed.`:`${first(p.nome)} foi bloqueado.`);
 });
 return <Sheet open={open} onClose={onClose}>
  <View style={{flexDirection:'row',alignItems:'center',gap:11}}><RunnerAvatar person={p} size={48}/><View style={{flex:1}}><Txt style={T.h3}>{p.nome}</Txt><P>{p.utilizador?'@'+p.utilizador:'Atleta MUNTU'}</P></View></View>
  <RunnerTile label="Partilhar perfil" icon="share" desc="Enviar ligação directa ao perfil" onPress={()=>void shareMuntu('/atleta?id='+p.id,p.nome+' no MUNTU RUN')}/>
  <RunnerTile label="Silenciar" icon="eye" desc="Não mostrar as corridas no feed" onPress={()=>action.run('silencio')}/>
  <RunnerTile label="Só amigos me escrevem" icon="message" desc="Restringir mensagens" onPress={()=>action.run('amigos')}/>
  <RunnerTile label="Bloquear" icon="lock" desc="Impedir contacto" onPress={()=>action.run('bloqueio')}/>
  <RunnerTile label="Denunciar" icon="shield" desc="Assédio, batota, conta falsa…" onPress={()=>{onClose();go(`/denunciar?id=${p.id}`);}}/>
  {action.error?<Problem error={action.error}/>:null}{action.busy?<Loading label="A atualizar…" variant="work" startedAt={action.startedAt}/>:null}
  <Btn2 label="Cancelar" onPress={onClose}/>
 </Sheet>;
}

/* ═════════════ RP1 · Denunciar / RP2 · Denúncia enviada ═════════════ */
export function DenunciarScreen() {
  const p = useLocalSearchParams<{ id: string; alvo?: string; msg?: string }>();
  const who = useApi<any>(p.id ? `/atletas/${p.id}/perfil` : null);
  const [motivo, setMotivo] = useState(0);
  const [texto, setTexto] = useState('');
  const [anexar, setAnexar] = useState(true);
  const [bloq, setBloq] = useState(true);
  const [done, setDone] = useState<any>(null);
  const reasons: [string, string, string][] = [
    ['assedio', 'Assédio ou insultos', 'Mensagens ou comentários'],
    ['batota', 'Batota', 'GPS falso, veículo, atalho'],
    ['conta_falsa', 'Conta falsa', 'Faz-se passar por alguém'],
    ['fraude', 'Fraude', 'Pedidos de dinheiro, spam'],
    ['improprio', 'Conteúdo impróprio', 'Fotos ou vídeos'],
    ['outro', 'Outro', 'Explica no texto'],
  ];
  const send = useAction(async () => setDone(await api('/denuncias', { method: 'POST', body: { alvo: p.alvo ?? 'atleta', id: p.msg ?? p.id, motivo: reasons[motivo]![0], texto, anexarMensagens: anexar, bloquear: bloq } })));
  const name = first(who.data?.nome ?? '');
  const unblock=useAction(async()=>{await api(`/bloqueios/${p.id}`,{method:'DELETE'});router.canGoBack()?router.back():router.replace('/comunidade');});
  if (done)
    return (
      <Screen eyebrow="Em análise" title="Denúncia enviada" footer={<Two>{done.bloqueado?<Btn2 label={unblock.busy?'A desbloquear…':'Desbloquear'} onPress={()=>{if(!unblock.busy)void unblock.run();}}/>:<Btn2 label="Voltar" onPress={()=>router.canGoBack()?router.back():router.replace('/comunidade')}/>}<Btn label="Voltar à Comunidade" onPress={() => router.replace('/comunidade')} /></Two>}>
        {unblock.error?<Problem error={unblock.error}/>:null}
        {done.bloqueado ? <Note tone="g">{`${name} foi bloqueado.`}</Note> : null}
        <Summary rows={[['Referência', done.ref], ['Resposta', 'Até 24 h, por notificação'], ...(done.bloqueado ? [['Bloqueio', 'Ele deixa de te ver e de te escrever'] as [string, string]] : []), ...(done.desafiosSuspensos ? [['Desafios entre os dois', 'Suspensos · entradas devolvidas'] as [string, string]] : [])]} />
      </Screen>
    );
  return (
    <Screen back eyebrow={who.data?.nome ?? ''} title="Denunciar" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : 'Enviar denúncia'} disabled={send.busy||!(p.msg||p.id)||motivo===5&&!texto.trim()} onPress={send.run} /></View>}>
      <View style={{padding:14,borderRadius:22,backgroundColor:C.ink,gap:7}}><Icon name="shield" color={C.accent} size={28}/><Text style={{...T.h3,color:C.paper}}>Protege a comunidade</Text><Text style={{...T.small,color:C.dkMuted}}>Escolhe o motivo. A equipa de moderação analisa a denúncia; podes decidir se também queres bloquear o contacto.</Text></View>
      <RunnerSection title="Motivo da denúncia">{reasons.map(([k,t,desc],i)=><Press key={k} accessibilityRole="radio" accessibilityState={{checked:motivo===i}} onPress={()=>setMotivo(i)} style={{borderRadius:20,borderWidth:1,borderColor:motivo===i?C.accent:C.line,padding:13,flexDirection:'row',gap:10,alignItems:'center'}}><Check on={motivo===i}/><View style={{flex:1,minWidth:0}}><Text style={T.bodyStrong}>{t}</Text><P>{desc}</P></View></Press>)}</RunnerSection>
      <Input label="O que aconteceu" value={texto} onChangeText={setTexto} maxLength={1000} multiline placeholder="Mensagens ofensivas depois do desafio" />
      <Toggle title="Anexar as últimas mensagens" sub="Só as que ele te enviou" value={anexar} onChange={setAnexar} />
      <Toggle title="Bloquear também" sub="Podes desbloquear depois" value={bloq} onChange={setBloq} />
      <Note>{`A denúncia é anónima. ${name || 'A pessoa'} não sabe quem denunciou. Respondemos em 24 h.`}</Note>
    </Screen>
  );
}

/* ═════════════ SG1 · Seguidores ═════════════ */
export function SeguidoresScreen(){
 const p=useLocalSearchParams<{id:string;lista?:string}>(),me=useSession(x=>x.userId),id=p.id||me||'',mine=id===me;
 const lists=mine?['seguidores','seguindo','pedidos']:['seguidores','seguindo'];
 const [tab,setTab]=useState(Math.max(0,lists.indexOf(p.lista??'seguidores'))),[qq,setQq]=useState(''),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState<string|null>(null);
 const selected=Math.min(tab,lists.length-1);
 const q=useApi<any>(id?`/atletas/${id}/seguidores?lista=${lists[selected]}&q=${encodeURIComponent(qq)}`:null),who=useApi<any>(id?`/atletas/${id}/perfil`:null,{refocus:false});
 const d=q.data,raw=Array.isArray(d?.lista)?d.lista:[],items=raw.filter((a:any)=>!qq.trim()||normalizedName(a.nome+' '+(a.utilizador??'')).includes(normalizedName(qq.trim())));
 const toggle=async(a:any)=>{if(busy)return;setBusy(a.atletaId);setError(null);try{await api(`/atletas/${a.atletaId}/seguir`,{method:a.segues?'DELETE':'POST'});q.reload();}catch(e){setError((e as Error).message);}finally{setBusy(null);}};
 const row=(a:any)=><AthleteListRow key={a.atletaId} person={{...a,id:a.atletaId}} sub={a.sub||undefined} following={!!a.segues} busy={busy===a.atletaId} onFollow={a.eu||a.atletaId===me?undefined:()=>toggle(a)} onOpen={()=>go(`/atleta?id=${a.atletaId}`)}/>;
 const ct=d?.contagem,labels=[ct?.seguidores!=null?`Seguidores ${total(ct.seguidores)}`:'Seguidores',ct?.seguindo!=null?`A seguir ${total(ct.seguindo)}`:'A seguir',ct?.pedidos!=null?`Por retribuir ${ct.pedidos}`:'Por retribuir'].slice(0,lists.length);
 const following=items.filter((a:any)=>a.segues),others=items.filter((a:any)=>!a.segues);
 return <Screen back eyebrow={who.data?.nome??'Comunidade'} title="Conexões">
  <RunnerSearch value={qq} onChange={v=>setQq(v.slice(0,60))}/>
  <RunnerSegment items={labels} selected={selected} onChange={setTab}/>
  {error?<Problem error={error}/>:null}{q.error?<Problem error={q.error} onRetry={q.reload}/>:!d?<Loading/>:!items.length?<Empty title="Ninguém aqui ainda" sub={qq?'Não há resultados para essa pesquisa.':'Segue amigos para veres aqui as corridas deles.'}/>:selected===0?<>{following.length?<RunnerSection title="Segues de volta">{following.map(row)}</RunnerSection>:null}{others.length?<RunnerSection title="Outras conexões">{others.map(row)}</RunnerSection>:null}</>:<RunnerSection title={labels[selected]}>{items.map(row)}</RunnerSection>}
 </Screen>;
}

/* ═════════════ GL1 · Grupos ═════════════ */
export function GruposDeScreen(){
 const {id:pid}=useLocalSearchParams<{id:string}>(),me=useSession(s=>s.userId),id=pid||me||'',mine=id===me;
 const q=useApi<any>(id?`/atletas/${id}/grupos`:null),who=useApi<any>(id?`/atletas/${id}/perfil`:null,{refocus:false}),d=q.data;
 const groups=Array.isArray(d)?d:Array.isArray(d?.grupos)?d.grupos:[];
 return <Screen back eyebrow={who.data?.nome??'Comunidade'} title="Grupos" footer={<Btn2 label="Explorar grupos" href="/grupos-explorar"/>}>
  {q.error?<Problem error={q.error} onRetry={q.reload}/>:!d?<Loading/>:groups.length?<RunnerSection title={mine?'Os teus grupos':'Grupos visíveis'} eyebrow="Comunidade">{groups.map((g:any)=><RunnerTile key={g.id} label={g.nome} desc={`${g.papel==='dono'?'Admin · ':g.papel&&g.papel!=='membro'?g.papel+' · ':''}${displayNumber(g.membros)} membros`} icon="community" href={`/grupo?id=${g.id}`} badge={g.aoVivo?'Ao vivo':g.porLer?`${g.porLer} por ler`:undefined}/>)}</RunnerSection>:<Empty title="Sem grupos visíveis" sub="Encontra corredores e combina a próxima corrida."/>}
  {mine?<RunnerTile label="Criar grupo" icon="plus" desc="Reunir a tua equipa" href="/grupo-novo"/>:null}
  <P>{mine?'Os grupos privados só aparecem para ti.':'Apenas grupos visíveis do atleta.'}</P>
 </Screen>;
}

/* ═════════════ PF9 · Nova publicação ═════════════ */
export function PublicarScreen() {
  const params=useLocalSearchParams<{actividadeId?:string;tipo?:string;publico?:string;grupo?:string;shareDraft?:string}>();
  const draft=getShareDraft(params.shareDraft);
  const tipos=['foto','video','corrida','texto'] as const;
  const group=useApi<any>(params.grupo?'/grupos/'+encodeURIComponent(params.grupo)+'/pagina':null);
  const [tipo, setTipo] = useState(()=>Math.max(0,tipos.indexOf(params.tipo as typeof tipos[number])));
  const [file, setFile] = useState<{ dados: string; duracaoS?: number;poster?:boolean;width?:number;height?:number } | null>(()=>draft?{dados:draft.image,poster:true,width:draft.width,height:draft.height}:null);
  const [legenda, setLegenda] = useState(draft?.caption??'');
  const [act, setAct] = useState<string | null>(draft?.activityId??params.actividadeId??null);
  const [overlay, setOverlay] = useState(!draft);
  const [ends, setEnds] = useState(true);
  const [vis, setVis] = useState(1); // Explicitly opt into a public audience.
  const [showRuns,setShowRuns]=useState(tipo===2||!!act),[publishStage,setPublishStage]=useState(0),[runLimit,setRunLimit]=useState(5);
  const acts = useApi<any[]>('/actividades');
  const allRuns=(acts.data ?? []).filter(a=>a.desporto==='corrida');
  const runs=allRuns.filter((a,i)=>i<runLimit||a.id===act);
  const valid=(!params.grupo||group.data?.eu?.estado==='activo')&&(tipo<2?!!file:tipo===2?!!act:!!legenda.trim());
  const pick = useAction(async () => {const picked=await pickMedia(tipo===1?'video':'foto');if(picked){setFile(picked);setOverlay(true)}});
  const pub = useAction(async () => {
    setPublishStage(tipo<2?0:1);
    let m: any[] = [];
    if (tipo < 2 && file) {
      const up = await api<any>('/media', { method: 'POST', body: { dados: file.dados }, timeoutMs: UX.uploadMs });
      m = [{ url: up.url, tipo: up.tipo, duracaoS: file.duracaoS }];
    }
    setPublishStage(1);
    const r = await api<any>('/publicacoes', { method: 'POST', body: { tipo: tipos[tipo], legenda:legenda.trim(), media: m, actividadeId: act ?? undefined, sobreposicao: file?.poster?false:overlay, esconderPontas: file?.poster?true:ends, visibilidade: params.grupo?'todos':['todos', 'seguidores', 'amigos'][vis],grupoId:params.grupo??undefined } });
    setPublishStage(2);
    if(params.shareDraft)removeShareDraft(params.shareDraft);
    if(params.grupo){if(router.canGoBack())router.back();else router.replace(`/grupo?id=${params.grupo}`);}else router.replace(`/publicacao?id=${r.id}`);
  });
  return (
    <Screen back eyebrow={params.grupo?(group.data?.nome??"Comunidade do grupo"):"Comunidade"} title="Nova publicação" footer={<View style={{ gap: 6 }}>{pub.error || pick.error ? <Note tone="r">{pub.error ?? pick.error}</Note> : null}<Btn label={pub.busy ? 'A publicar…' : 'Publicar'} disabled={pub.busy || !valid} onPress={pub.run} /></View>}>
      <RunnerSegment items={['Foto', 'Vídeo', 'Corrida','Texto']} selected={tipo} onChange={(i) => {setTipo(i);setShowRuns(i===2||!!act);setFile(i===0&&draft?{dados:draft.image,poster:true,width:draft.width,height:draft.height}:null);setOverlay(!(i===0&&draft))}} />
      <P>{params.grupo?"Partilha um momento com os membros desta comunidade.":"Partilha um momento, uma marca ou a tua última corrida com a comunidade."}</P>{params.grupo&&group.error?<Problem error={group.error} onRetry={group.reload}/>:null}
      {params.shareDraft&&!draft&&!file?<Note tone="a">A imagem de partilha já não está disponível. Volta ao resultado para a recriar.</Note>:null}
      {tipo===0&&file?.poster?<View style={{gap:8}}><Image testID="composer-exact-share-image" accessibilityLabel="Imagem que será publicada" source={{uri:file.dados}} style={{width:'100%',aspectRatio:(file.width??1080)/(file.height??1350),borderRadius:20,backgroundColor:C.ink}} resizeMode="contain"/><Note tone="g">Esta é a imagem final. A publicação não vai cortar ou voltar a desenhar o cartaz.</Note><Btn2 label="Substituir por outra fotografia" onPress={pick.run}/></View>:tipo < 2 ? (
        <Press onPress={pick.run} style={{ height: 200, borderRadius:24, overflow:'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          {file && tipo === 0 ? <Image source={{ uri: file.dados }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null}
          <Icon name={file ? 'check' : tipo ? 'camera' : 'image'} color={C.accent} size={30} />
          <Text style={[T.mini, { color: C.paper, marginTop: 6 }]}>{pick.busy ? 'A abrir…' : file ? (tipo ? `Vídeo · ${file.duracaoS ? dur(file.duracaoS) : ''}` : 'Mudar foto') : tipo ? 'Escolher vídeo' : 'Escolher foto'}</Text>
        </Press>
      ) : null}
      <Input label={tipo===3?'O que queres partilhar?':'Legenda'} value={legenda} onChangeText={t=>setLegenda(t.slice(0,500))} placeholder={tipo===3?'Partilha uma ideia ou um momento da corrida…':'Marginal ao nascer. Recorde dos 10 km.'} validate={v=>tipo===3?lengthError(v,1,500):v.length>500?'Máximo de 500 caracteres.':null} hint={legenda.length+'/500 caracteres'} multiline />
      {!file?.poster?<><Pressable accessibilityRole="button" accessibilityState={{expanded:showRuns||tipo===2}} onPress={()=>setShowRuns(v=>!v)} style={{gap:5,padding:14,borderRadius:20,backgroundColor:C.sand}}><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={T.bodyStrong}>Ligar a uma corrida</Text><Icon name={showRuns?'up':'down'} size={20}/></View><P>{tipo===2?'Escolhe a corrida que queres partilhar.':'Opcional · acrescentar os dados da corrida'}</P></Pressable>
      {(showRuns||tipo===2)?<>{acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : !acts.data ? <Loading /> : !runs.length ? <Empty title="Ainda sem corridas" sub="Grava uma corrida para a poderes partilhar." action={<Mini label="Nova corrida" href="/nova-corrida" />} /> : null}
      {runs.map((a, i) => (
        <Pressable accessibilityRole="radio" accessibilityState={{checked:act===a.id}} key={a.id} onPress={()=>setAct(act===a.id?null:a.id)} style={{padding:13,backgroundColor:C.paper,borderRadius:19,borderColor:act===a.id?C.accent:C.line,borderWidth:1,flexDirection:'row',alignItems:'center',gap:10}}><View style={{width:42,height:42,borderRadius:21,backgroundColor:C.sand,alignItems:'center',justifyContent:'center'}}><Icon name="run" size={22}/></View><View style={{flex:1}}><Text style={T.bodyStrong}>{km(a.distanciaM,1)} km · {dur(a.tempoMovimentoS)}</Text><Text style={[T.small,{color:C.muted}]}>{when(a.inicio)} · {pace(a.distanciaM>0?a.tempoMovimentoS*1000/a.distanciaM:null)} /km</Text></View><Check on={act===a.id}/></Pressable>
      ))}
      {allRuns.length>runLimit?<Btn2 label="Ver mais corridas" onPress={()=>setRunLimit(n=>n+5)}/>:null}
      {act && tipo < 2 ? <Toggle title="Mapa e ritmo por cima" sub={tipo === 1 ? 'Por cima do vídeo' : 'Por cima da foto'} value={overlay} onChange={setOverlay} /> : null}
      {act ? <Toggle title="Esconder início e fim" sub="Os primeiros e últimos 200 m" value={ends} onChange={setEnds} /> : null}</>:null}</>:<P>{act?'Corrida ligada aos dados do cartaz · início e fim ocultos.':'Resultado partilhado como imagem.'}</P>}
      {pub.busy?<><WorkSteps steps={['Preparar os ficheiros','Registar publicação']} active={publishStage}/><WorkFeedback label={publishStage===0?'A enviar ficheiro':'A guardar publicação'} variant="work" startedAt={pub.startedAt} deadlineMs={publishStage===0?UX.uploadMs:undefined}/></>:null}
      {params.grupo?<View style={{gap:6,backgroundColor:C.sand,padding:15,borderRadius:20}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Icon name="community" color={C.earth} size={21}/><Text style={T.bodyStrong}>Só membros da comunidade</Text></View><P>A publicação aparece no mural de {group.data?.nome??'este grupo'}, não no teu perfil público.</P></View>:<View style={{gap:8,backgroundColor:C.paper,padding:16,borderRadius:24,borderWidth:1,borderColor:C.line}}><Text style={T.h3}>Quem pode ver?</Text><RunnerSegment items={['Público', 'Seguidores', 'Amigos']} selected={vis} onChange={setVis}/><P>{['Aparece no feed público de todos os atletas.','Só quem te segue pode ver.','Só os teus amigos MUNTU podem ver.'][vis]}</P></View>}
    </Screen>
  );
}

/* ═════════════ PF10 · Publicação ═════════════ */
export function PublicacaoScreen() {
 const {id}=useLocalSearchParams<{id:string}>();
 const q=useApi<any>(id?'/publicacoes/'+id:null);
 const c=useApi<any[]>(q.data?'/conversas/pub:'+id+'/mensagens':null);
 const remove=useAction(async()=>{await api('/publicacoes/'+id,{method:'DELETE'});router.canGoBack()?router.back():router.replace('/comunidade?section=feed');});
 const [confirm,setConfirm]=useState(false);
 const p=q.data;
 if(!p)return <Screen back eyebrow="Comunidade" title="Publicação">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
 return <Screen back eyebrow="Comunidade" title="Publicação" footer={<CommentComposer onSend={async t=>{await api('/conversas/pub:'+id+'/mensagens',{method:'POST',body:{texto:t}});c.reload();}}/>}>
   <FeedCard entry={p} post detail onClap={aplausos=>q.setData({...p,aplausos})}/>
   {p.actividade&&!p.eu?<RunnerTile icon="flag" label="Desafiar no percurso" desc="Cria um novo desafio" href={'/desafio?contra='+p.atletaId+'&jogo=percurso'}/>:null}
   <RunnerSection title="Comentários" eyebrow={String((c.data??[]).length)+' comentários'}>
     {c.error?<Problem error={c.error} onRetry={c.reload}/>:!c.data?<Loading/>:c.data.length?<CommentRows items={c.data}/>:<P>Sê o primeiro a comentar.</P>}

   </RunnerSection>
   {!p.eu?<RunnerTile icon="shield" label="Denunciar publicação" href={'/denunciar?id='+p.atletaId+'&alvo=publicacao&msg='+p.id}/>:<RunnerTile icon="close" label="Apagar publicação" onPress={()=>setConfirm(true)}/>}
   <Sheet open={confirm} onClose={()=>setConfirm(false)}><Txt style={T.h3}>Apagar publicação?</Txt><P>Esta ação remove a publicação do teu perfil.</P>{remove.error?<Problem error={remove.error}/>:null}<Btn label="Apagar" disabled={remove.busy} onPress={remove.run}/><Btn2 label="Cancelar" onPress={()=>setConfirm(false)}/></Sheet>
 </Screen>;
}

/* ═════════════ PB0 · Media kit (pré-visualização) / PB1 · Media kit (marca) ═════════════ */
export function MediaKitScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useSession((s) => s.userId);
  const mine = !id || id === me;
  const q = useApi<any>(id||me?`/atletas/${id ?? me}/media-kit`:null);
  const k = q.data;
  if (!k) return <Screen back eyebrow="Media kit" title="Media kit">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={mine ? 'Assim te vêem as marcas' : 'Patrocínio'} title={k.nome} footer={mine ? <Btn2 label="Voltar ao meu kit" href="/patrocina-me" /> : <Btn label="Propor patrocínio" disabled={!k.aceita||!(k.pacotes??[]).length} href={`/proposta-patrocinio?id=${k.atletaId}`} />}>
      {mine ? <Note tone="a">Pré-visualização. Só tu vês esta faixa.</Note> : null}
      <RunnerHero person={{...k,id:k.atletaId}} mine={mine} relation={k.aceita?'Disponível para patrocínio':'Não disponível para patrocínio'}><Text style={{...T.small,color:C.dkMuted}}>Media kit · Corrida e comunidade</Text></RunnerHero>
      <StatsRow items={[[mil(k.seguidores), 'Seguidores'], [String(k.corridasMes), 'Corridas/mês'], [mine ? String(k.eventosAno) : String(k.vitorias), mine ? 'Eventos' : 'Vitórias']]} />
      <RunnerSection title="Pacotes de colaboração" eyebrow="Patrocínio">
      {(k.pacotes??[]).map((p: any, i: number) => (
        <View key={i} style={{backgroundColor:C.sand,borderRadius:20,padding:15,gap:7}}><Text style={T.h3}>{p.t}</Text><P>{p.s}</P><Text style={{...type(21,600),color:C.ink}}>{kz(p.valorKz)}</Text></View>
      ))}
      {!(k.pacotes??[]).length ? <Empty title="Sem pacotes disponíveis" sub="Este atleta ainda não disponibilizou uma oferta."/> : null}
      </RunnerSection>
      <Summary rows={[...(k.publicoLuandaPct != null ? [['Público em Luanda', `${k.publicoLuandaPct}%`] as [string, string]] : []), ['Entregas', k.entregas]]} />
      <Note>A marca paga directamente ao atleta. O MUNTU verifica as entregas e não recebe comissão.</Note>
    </Screen>
  );
}

/* ═════════════ PB2 · Proposta de patrocínio ═════════════ */
export function PropostaPatrocinioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const info=useApi<any>(id?`/atletas/${id}/media-kit`:null),k=info.data;
  const [pick, setPick] = useState<number[]>([]);
  const [meses, setMeses] = useState(1);
  const [gps, setGps] = useState(true);
  const [two, setTwo] = useState(true);
  const [marca, setMarca] = useState('');
  const [demoDone,setDemoDone]=useState(false);
  const total = (k?.pacotes ?? []).filter((_: any, i: number) => pick.includes(i)).reduce((s: number, p: any) => s + p.valorKz, 0) * meses;
  const send = useAction(async () => {
    if(DEMO_WORLD){setDemoDone(true);haptic('success');return;}
    const r = await api<any>('/salas', { method: 'POST', body: { tipo: 'proposta', titulo: `${marca || 'Marca'} → ${k.nome}`.slice(0, 80), convidados: [id], dados: { marca, pacotes: (k.pacotes ?? []).filter((_: any, i: number) => pick.includes(i)), valorKz: total, meses, verificarGps: gps, duasPartes: two, comissao: 0 } } });
    router.replace(`/acordo?id=${r.id}`);
  });
  if (!k) return <Screen back eyebrow="Proposta" title="Proposta de patrocínio">{info.error?<Problem error={info.error} onRetry={info.reload}/>:<Loading/>}</Screen>;
  if(demoDone)return <Screen back eyebrow="Patrocínio · simulação" title="Proposta preparada" footer={<Btn label="Voltar ao atleta" href={'/atleta?id='+id}/>}>
    <Note tone="g">Proposta de demonstração preparada. Nenhuma mensagem, contrato ou cobrança foi enviado.</Note><Summary rows={[["Marca",marca],["Atleta",k.nome],["Valor simulado",kz(total)]]}/></Screen>;
  if(!k.aceita||!(k.pacotes??[]).length)return <Screen back eyebrow="Patrocínio" title="Proposta indisponível"><Empty title="O atleta não recebe propostas agora" sub="Volta ao seu perfil para outras opções." action={<Mini href={'/atleta?id='+id} label="Perfil do atleta"/>}/></Screen>;
  return (
    <Screen back eyebrow={`${marca || 'A tua marca'} → ${k.nome}`} title="Proposta" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : 'Enviar proposta'} disabled={send.busy||!pick.length || !marca.trim()} onPress={send.run} /></View>}>
      <RunnerHero person={{...k,id:k.atletaId}} relation="Proposta comercial · sem cobrança nesta etapa"/>
      <Input label="Marca" value={marca} onChangeText={setMarca} maxLength={60} placeholder="Nome da marca" />
      <Lab>Pacotes</Lab>
      {k.pacotes.map((p:any,i:number)=><Press key={i} accessibilityRole="checkbox" accessibilityState={{checked:pick.includes(i)}} onPress={()=>setPick(old=>old.includes(i)?old.filter(x=>x!==i):[...old,i])} style={{flexDirection:'row',gap:12,borderRadius:20,borderWidth:1,borderColor:pick.includes(i)?C.accent:C.line,padding:14,alignItems:'center'}}><Check on={pick.includes(i)}/><View style={{flex:1,minWidth:0}}><Text style={T.bodyStrong}>{p.t}</Text><P>{p.s}</P><Txt style={T.bodyStrong}>{kz(p.valorKz)}/mês</Txt></View></Press>)}
      <Lab>Duração</Lab>
      <RunnerSegment items={['1 mês','3 meses','6 meses']} selected={[1,3,6].indexOf(meses)} onChange={i=>setMeses([1,3,6][i]!)}/>
      <Toggle title="Verificar por GPS" sub="Cada corrida conta como entrega" value={gps} onChange={setGps} />
      <Toggle title="Pagar em 2 partes" sub="50% ao aceitar, 50% no fim" value={two} onChange={setTwo} />
      <View style={{padding:16,borderRadius:23,backgroundColor:C.ink,gap:7}}><Text style={{...T.small,color:C.dkMuted}}>TOTAL PROPOSTO · {meses} {meses===1?'MÊS':'MESES'}</Text><Text style={{...type(30,600),color:C.paper}}>{kz(total)}</Text><Text style={{...T.small,color:C.dkMuted}}>A marca paga directamente ao atleta. Comissão MUNTU: 0 Kz. Nenhuma cobrança é feita ao enviar a proposta.</Text></View>
    </Screen>
  );
}

/* ═════════════ NT1 · Notificações ═════════════ */
export function NotificacoesScreen() {
 const [tab,setTab]=useState(0),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
 const q=useApi<Notice[]>('/avisos'),all=q.data??[],unread=all.filter(n=>!n.lido).length;
 const list=all.filter(n=>tab===0||tab===1&&!n.lido||tab===2&&n.categoria==='desafios'||tab===3&&n.categoria==='grupo'||tab===4&&n.categoria==='dinheiro');
 const mark=async(n?:Notice,open=false)=>{
  if(busy)return;setBusy(n?.id??'all');setError('');
  try{if(!n||!n.lido){await api(n?'/avisos/'+encodeURIComponent(n.id)+'/lido':'/avisos/lidos',{method:'POST'});q.setData(old=>old?.map(x=>!n||x.id===n.id?{...x,lido:true}:x)??null);}
   const link=n&&destination(n);if(open&&link){const match=link.match(/^\/desafio\/convites?\?id=([0-9a-f-]{36})$/i);if(match)router.navigate(('/competir?convite='+match[1]) as never);else router.push(link as never);}
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível atualizar.');}
  finally{setBusy(null);}
 };
 const follow=async(n:Notice)=>{if(busy||!n.quem)return;setBusy(n.id);setError('');try{await api('/atletas/'+encodeURIComponent(n.quem.atletaId)+'/seguir',{method:'POST'});if(!n.lido)await api('/avisos/'+encodeURIComponent(n.id)+'/lido',{method:'POST'});q.reload();}catch(e){setError(e instanceof Error?e.message:'Não foi possível seguir.');}finally{setBusy(null);}};
 const today=new Date().toDateString(),week=Date.now()-7*86400000;
 const blocks=[['Hoje',list.filter(n=>new Date(n.quando).toDateString()===today)],['Esta semana',list.filter(n=>new Date(n.quando).toDateString()!==today&&Date.parse(n.quando)>=week)],['Antes',list.filter(n=>Date.parse(n.quando)<week)]] as const;
 return <Screen back eyebrow={unread?unread+' por ler':'Estás em dia'} title="Notificações" right={<Mini label="Preferências" href="/avisos"/>}>
 <RunnerSegment items={['Tudo','Por ler','Desafios','Grupo','Dinheiro']} selected={tab} onChange={setTab}/>
 {unread>0?<Mini label="Marcar tudo como lido" onPress={()=>void mark()}/>:null}
 {q.error?<Problem error={q.error} onRetry={q.reload}/>:null}
 {error?<Note tone="r">{error}</Note>:null}
 {blocks.map(([label,rows])=>rows.length?<View key={label} style={{gap:10}}><Lab>{label} · {rows.length}</Lab>{rows.map(n=>{
 const tone=toneFor(n);
 return <View key={n.id} style={{borderWidth:1,borderColor:n.lido?C.line:tone.line,backgroundColor:n.lido?C.paper:tone.bg,borderRadius:20,padding:13,gap:12}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:10}}><NoticeAvatar n={n} size={44}/><View style={{flex:1,minWidth:0,gap:4}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={{...T.tab,flex:1,color:n.lido?C.muted:tone.accent}}>{tone.label}</Text><Text style={{...T.small,color:n.lido?C.muted:tone.muted}}>{relativeTime(n.quando)}</Text></View><Text style={{...T.bodyStrong,color:n.lido?C.ink:C.paper}}>{n.titulo}</Text>{n.texto?<Text style={{...T.small,color:n.lido?C.muted:tone.muted}}>{n.texto}</Text>:null}</View></View>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{n.tipo==='seguidor'&&n.quem&&!n.quem.segues?<Press accessibilityRole="button" onPress={()=>void follow(n)} style={{flexGrow:1,minHeight:42,borderRadius:22,backgroundColor:C.accent,alignItems:"center",justifyContent:"center",paddingHorizontal:12}}><Text style={{...T.small,color:C.ink}}>Seguir</Text></Press>:null}{destination(n)?<Press accessibilityRole="button" onPress={()=>void mark(n,true)} style={{flexGrow:1,minHeight:42,borderRadius:22,backgroundColor:n.lido?C.sand:tone.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:12}}><Text style={{...T.small,color:C.ink}}>{actionLabel(n)}</Text></Press>:null}{!n.lido?<Press accessibilityRole="button" onPress={()=>void mark(n)} style={{minHeight:42,flexGrow:1,borderRadius:22,borderWidth:1,borderColor:tone.line,alignItems:'center',justifyContent:'center',paddingHorizontal:12}}><Text style={{...T.small,color:tone.muted}}>Marcar como lido</Text></Press>:null}</View>
 </View>})}</View>:null)}
 {q.data&&!list.length?<Empty title="Sem notificações" sub="Os teus convites e novidades aparecem aqui."/>:null}
 {!q.data&&!q.error?<Loading/>:null}
 </Screen>;
}
