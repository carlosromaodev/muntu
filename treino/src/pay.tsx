import {PaymentIslandContext} from './payment-island';
import {topIslandGap} from './lib/island-layout';
import {useFrame} from './responsive';
import {paymentGeometry} from './lib/payment-layout';
import React, { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {Platform, BackHandler, Modal, Pressable, ScrollView, Text, View, StyleSheet, useWindowDimensions } from 'react-native';
import Animated,{useSharedValue,useAnimatedStyle,withSpring,withTiming,useReducedMotion} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { C, T, type } from './theme';
import { haptic } from './motion';
import { Icon, Mark, type IconName } from './brand';
import { Btn, Btn2, Dark, Lab, Note, P, Press, St, Txt, useInk } from './ui';
import { kz, shareText, Summary } from './kit';
import { api, ApiError } from './lib/api';
import { hhmm } from './lib/fmt';
import {StatusIsland} from './status-island';
import {beginStatus,updateStatus,clearStatus,useInteractionStatus,feedbackTone} from './lib/interaction-status';
import {DEMO_WORLD} from './lib/demo-config';
import {acquirePaymentOverlay} from './lib/payment-overlay';

/* ═════════════ Pagamentos: carteira, Multicaixa Express, referência e caixa do grupo ═════════════ */

export type PayMethod = 'carteira' | 'express' | 'referencia' | 'caixa';
export type PayTarget = { para: 'sala' | 'cobranca' | 'carregamento'; alvo?: string; extra?: Record<string, unknown> };
export type Quote = { montante: number; descricao: string; carteira: number; caixa: { grupoId: string; disponivel: number } | null; express: { telefone: string; disponivel: boolean }; referencia: { disponivel: boolean }; metodos: PayMethod[] };
export type Payment = { id: string; estado: 'pendente' | 'confirmado' | 'recusado' | 'expirado' | 'cancelado'; montante: number; metodo: PayMethod; telefone: string | null; entidade: string | null; referencia: string | null; expira: string | null; motivo: string | null; recibo: string | null; movimento: string | null; confirmadoEm: string | null; descricao: string; tentativasHoje: number; maxTentativas: number };

/** Orçamento do pagamento (montante e métodos com saldo). */
export function useQuote(t: PayTarget | null) {
 const key=t?JSON.stringify(t):null;
 const [state,setState]=useState<{key:string|null;q:Quote|null;error:string|null}>({key:null,q:null,error:null});
 const epoch=useRef(0);
 const load=useCallback(()=>{
   const n=++epoch.current;
   setState({key,q:null,error:null});
   if(!key)return;
   const target=JSON.parse(key) as PayTarget;
   api<Quote>('/pagamentos/orcamento',{method:'POST',body:{para:target.para,alvo:target.alvo,...(target.extra??{})}})
   .then(q=>{if(n===epoch.current)setState({key,q,error:null});})
   .catch(e=>{if(n===epoch.current)setState({key,q:null,error:e instanceof Error?e.message:String(e)});});
 },[key]);
 useEffect(()=>{load();return()=>{epoch.current++;};},[load]);
 return {q:state.key===key?state.q:null,error:state.key===key?state.error:null,reload:load};
}

const METHOD: Record<PayMethod, { t: string; icon: IconName }> = {
  carteira: { t: 'Carteira MUNTU', icon: 'wallet' },
  express: { t: 'Multicaixa Express', icon: 'phone' },
  referencia: { t: 'Referência', icon: 'bank' },
  caixa: { t: 'Caixa do grupo', icon: 'community' },
};
const methodSub = (m: PayMethod, q: Quote | null) =>
  m === 'carteira' ? (q ? `${kz(q.carteira)} disponível` : '…') : m === 'express' ? (q?.express.telefone ?? '…') : m === 'referencia' ? 'ATM ou banco online' : q?.caixa ? kz(q.caixa.disponivel) : '…';
/** Etiqueta do método escolhido para o botão: "Express 923 ••• 789". */
export const methodLabel = (m: PayMethod, q: Quote | null) => (m === 'carteira' ? 'Carteira' : m === 'express' ? `Express ${q?.express.telefone ?? ''}` : m === 'referencia' ? 'Referência' : 'Caixa do grupo');

/** "Como pagar" dentro da tela (CG8, GR5N, GR5B, CT5, GV14A): uma linha por método. */
const payText=(n:number,w:300|400|500|600=400,c:string=C.ink)=>({...type(n,w),color:c});
const islandText=(n:number,w:300|400|500|600=400,c:string=C.paper)=>({...type(n,w),color:c});
const shortBalance=(m:PayMethod,q:Quote|null)=>!!q&&(m==='carteira'?q.carteira:m==='caixa'?q.caixa?.disponivel??0:Infinity)<q.montante;
export function PayMethods({ q, value, onChange, only, compact=false }: { q: Quote | null; value: PayMethod; onChange: (m: PayMethod) => void; only?: PayMethod[];compact?:boolean }) {
 const {dk}=useInk(),list=(only??q?.metodos??['carteira','express','referencia']).filter(m=>!q||q.metodos.includes(m));
 return <View style={{gap:compact?5:8}}>{list.map(m=>{
  const on=value===m,short=shortBalance(m,q),fg=on||dk?C.paper:C.ink,sub=on||dk?C.dkMuted:C.muted;
  return <Press key={m} feedback="select" accessibilityRole="radio" accessibilityLabel={METHOD[m].t} accessibilityState={{selected:on}} onPress={()=>onChange(m)} style={{flexDirection:'row',alignItems:'center',gap:compact?8:11,borderRadius:compact?14:19,minHeight:compact?48:70,borderWidth:compact?(on?1:0):1.5,borderColor:on?C.accent:dk?C.dkLine:C.line,backgroundColor:on?(dk?'#49371f':C.ink):dk?(compact?'#ffffff0a':C.dk2):C.paper,padding:compact?7:11}}>
    <View style={{width:compact?31:43,height:compact?31:43,borderRadius:22,backgroundColor:on?C.accent:dk?C.dk3:C.sand,alignItems:'center',justifyContent:'center'}}><Icon name={METHOD[m].icon} size={compact?19:23} color={on?C.paper:fg}/></View>
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={payText(compact?13:15,500,fg)}>{METHOD[m].t}</Text><Text style={payText(compact?11:12,400,short?(dk||on?C.badDk:C.bad):sub)}>{short?`${methodSub(m,q)} · saldo insuficiente`:methodSub(m,q)}</Text></View>
    <View style={{width:compact?20:24,height:compact?20:24,borderRadius:13,borderWidth:1.5,borderColor:on?C.accent:dk?C.dkMuted:C.lineStrong,backgroundColor:on?C.accent:'transparent',alignItems:'center',justifyContent:'center'}}>{on?<Icon name="check" size={15} color={C.paper}/>:null}</View>
  </Press>;
 })}</View>;
}

/** Folha que sobe de baixo (modais do desenho: CG8·X, CP6·P…). */
export function Sheet({ open, onClose, children, dark,feedback=false,paymentTone }: { open: boolean; onClose?: () => void; children: React.ReactNode; dark?: boolean;feedback?:boolean;paymentTone?:'success'|'declined' }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Fechar" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(29,28,26,.55)' }} />
        {feedback?<View pointerEvents="box-none" style={{position:'absolute',top:ins.top+topIslandGap(Platform.OS,14),left:0,right:0,zIndex:3}}><StatusIsland onlyActive/></View>:null}
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: paymentTone==='success'?'#eaf4ed':paymentTone==='declined'?'#fce9e5':dark ? C.ink : C.paper,borderTopLeftRadius:28,borderTopRightRadius:28, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 18 + ins.bottom, gap: 12, maxHeight: '88%' }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, backgroundColor: dark ? C.dkLine : C.lineStrong }} />
          <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Contagem decrescente até `iso` (04:32, 29:12). */
export function useLeft(iso: string | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!iso) return null;
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  // Mais de 1 h: "3 h 05"; mais de 1 dia: "2 d 04 h"; senão mm:ss.
  if (s >= 86_400) return `${Math.floor(s / 86_400)} d ${String(Math.floor((s % 86_400) / 3600)).padStart(2, '0')} h`;
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Dedicated payment surface: opaque native modal replaces underlying UI, one status island. */
function PayWorkspace({open,onClose,step,title,amount,sub,children,actions,busy,inline=false,revision}:{
 open:boolean;onClose:()=>void;step:string;title:string;amount:number;sub:string;children:React.ReactNode;actions:React.ReactNode;busy:boolean;inline?:boolean;revision:string;
}){
 const ins=useSafeAreaInsets(),reduce=useReducedMotion(),{width}=useFrame(),{height}=useWindowDimensions(),host=useContext(PaymentIslandContext),owner=useId();
 const [bodyH,setBodyH]=useState(0),[actionH,setActionH]=useState(48);
 const target=paymentGeometry(width-4,height,ins.top,ins.bottom,bodyH||160,actionH);
 const panelH=useSharedValue(target.height),panelW=useSharedValue(target.width);
 useEffect(()=>{const move=(v:number)=>reduce?v:withSpring(v,{stiffness:260,damping:28,mass:.85,overshootClamping:true});panelH.value=move(target.height);panelW.value=move(target.width);},[target.height,target.width,reduce]);
 const geometry=useAnimatedStyle(()=>({height:panelH.value,width:panelW.value}));
 const y=useSharedValue(0),opacity=useSharedValue(1),accent=useSharedValue<string>(C.ink);
 const status=useInteractionStatus(s=>s.current);
 const tone=step==='pago'?'#24523b':step==='recusado'?'#752b23':status?.kind==='payment'?feedbackTone[status.phase].bg:C.ink;
 useEffect(()=>{y.value=reduce?0:5;opacity.value=reduce?1:.82;y.value=reduce?0:withSpring(0,{stiffness:230,damping:27,mass:.75});opacity.value=reduce?1:withTiming(1,{duration:180});accent.value=reduce?tone:withTiming(tone,{duration:220});},[step,reduce,tone]);
 const movement=useAnimatedStyle(()=>({opacity:opacity.value,transform:[{translateY:y.value}]}));
 const dock=useAnimatedStyle(()=>({backgroundColor:accent.value}));
 const inner=<Dark><View testID="payment-upper-island" style={{flex:1,minHeight:0,padding:11,gap:5}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8,minHeight:44,flexShrink:0}}>
   <View style={{width:34,height:34,borderRadius:17,backgroundColor:step==='pago'?'#cdebd8':step==='recusado'?'#ffd5cd':C.accent,alignItems:'center',justifyContent:'center'}}><Mark size={21} color={C.ink}/></View>
   <View style={{flex:1,minWidth:0,gap:2}}><Text style={payText(9,600,C.dkMuted)} numberOfLines={1}>{DEMO_WORLD?'PAGAMENTO · SIMULAÇÃO':'PAGAMENTO · MUNTU'}</Text><Text style={payText(14,500,C.paper)} numberOfLines={1}>{title}</Text></View>
   <Press accessibilityRole="button" accessibilityLabel="Fechar pagamento" disabled={busy} onPress={onClose} style={{width:44,height:44,borderRadius:22,justifyContent:'center',alignItems:'center',opacity:busy?.4:1}}><Icon name="close" size={19} color={C.paper}/></Press>
  </View>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:4,minHeight:24,flexShrink:0}}><Text numberOfLines={1} style={[payText(11,500,C.dkMuted),{flex:1}]}>{sub}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={payText(19,500,C.paper)}>{amount>0?kz(amount):'—'}</Text></View>
  <View style={{flex:1,minHeight:0,borderRadius:17,overflow:'hidden',backgroundColor:'transparent'}}>
    <ScrollView testID="payment-options-scroll" style={{flex:1,minHeight:0}} onContentSizeChange={(_,h)=>setBodyH(h)} nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator contentContainerStyle={{paddingHorizontal:2,paddingVertical:3,gap:6}}><Animated.View style={[{gap:7},movement]}>{children}</Animated.View></ScrollView>
  </View>
  <View testID="payment-fixed-actions" onLayout={e=>setActionH(Math.ceil(e.nativeEvent.layout.height))} style={{flexDirection:'row',alignItems:'stretch',gap:7,flexShrink:0}}>{actions}</View>
 </View></Dark>;
 const outline=step==='pago'?'#3d7958':step==='recusado'?'#a64e42':status?.kind==='payment'?feedbackTone[status.phase].line:C.dkLine;
 useLayoutEffect(()=>{if(host&&open)host(owner,{width:target.width,height:target.height,bg:tone,line:outline,content:inner});else if(host)host(owner,null);},[host,owner,open,revision,target.width,target.height,tone,outline]);
 useEffect(()=>()=>{host?.(owner,null)},[host,owner]);
 if(host)return null;
 const panel=<Animated.View style={[{alignSelf:'center',flexShrink:0,borderRadius:25,overflow:'hidden',borderWidth:1,borderColor:'#ffffff20'},dock,geometry]}>{inner}</Animated.View>;
 if(inline)return panel;
 return <Modal visible={open} animationType="fade" transparent presentationStyle="overFullScreen" onRequestClose={busy?undefined:onClose}>
  <View style={{flex:1,backgroundColor:'rgba(29,28,26,.42)',paddingTop:ins.top+topIslandGap(Platform.OS,8),alignItems:'center'}}>{panel}</View>
 </Modal>;
}
function PaymentBtn({label,onPress,disabled,secondary=false,tone}:{label:string;onPress:()=>void;disabled?:boolean;secondary?:boolean;tone?:string}){
 return <Press accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{flex:secondary?.75:1.25,minWidth:0,minHeight:44,borderRadius:22,paddingHorizontal:9,paddingVertical:8,justifyContent:'center',alignItems:'center',backgroundColor:secondary?'transparent':tone??C.accent,borderWidth:secondary?1:0,borderColor:'#ffffff35',opacity:disabled?.45:1}}><Text style={{...payText(13,500,secondary?C.paper:tone===C.paper?C.ink:C.paper),textAlign:'center'}}>{label}</Text></Press>;
}
function PayInfo({rows}:{rows:[string,string][]}){
 const {dk}=useInk();return <View style={{padding:9,gap:6,borderWidth:1,borderColor:dk?C.dkLine:C.line,borderRadius:15,backgroundColor:dk?C.dk2:C.paper}}>{rows.map(([k,v],i)=><View key={i} style={{flexDirection:'row',alignItems:'flex-start',gap:10,paddingTop:i?6:0,borderTopWidth:i?1:0,borderColor:dk?C.dkLine:C.line}}><Text style={{...payText(12,400,dk?C.dkMuted:C.muted),flex:1}}>{k}</Text><Text style={{...payText(13,500,dk?C.paper:C.ink),flex:1,textAlign:'right'}}>{v}</Text></View>)}</View>
}
function CopyRow({k,v,copy}:{k:string;v:string;copy?:string}){
 const [done,setDone]=useState(false),{dk}=useInk();
 return <View style={{flexDirection:'row',alignItems:'center',padding:10,borderRadius:16,backgroundColor:dk?C.dk2:C.sand,gap:10}}><View style={{flex:1,minWidth:0,gap:3}}><Text style={payText(11,500,dk?C.dkMuted:C.muted)}>{k}</Text><Text selectable style={payText(17,500,dk?C.paper:C.ink)}>{v}</Text></View><Press accessibilityRole="button" accessibilityLabel={'Copiar '+k} onPress={async()=>{await Clipboard.setStringAsync(copy??v.replace(/\s/g,''));haptic('select');setDone(true);setTimeout(()=>setDone(false),1500)}} style={{minHeight:42,paddingHorizontal:11,borderRadius:22,backgroundColor:C.paper,alignItems:'center',justifyContent:'center'}}><Text style={payText(12,500)}>{done?'Copiado':'Copiar'}</Text></Press></View>;
}
function Stage({t,s,state}:{t:string;s:string;state:'ok'|'wait'|'next'}){
 const {dk}=useInk();return <View style={{flexDirection:'row',gap:10,alignItems:'center',minHeight:57}}><View style={{width:35,height:35,borderRadius:18,backgroundColor:state==='ok'?C.okBg:state==='wait'?C.warnBg:C.sand,alignItems:'center',justifyContent:'center'}}><Icon name={state==='ok'?'check':state==='wait'?'clock':'shield'} size={18} color={state==='ok'?C.ok:state==='wait'?C.warn:C.muted}/></View><View style={{flex:1,minWidth:0,gap:2}}><Text style={payText(14,500,dk?C.paper:C.ink)}>{t}</Text><Text style={payText(12,400,dk?C.dkMuted:C.muted)}>{s}</Text></View><Text style={payText(10,600,state==='ok'?C.ok:state==='wait'?C.warn:C.muted)}>{state==='ok'?'OK':state==='wait'?'À ESPERA':'DEPOIS'}</Text></View>;
}
/** Payment state only advances from verified server responses. Explicit confirm before POST. */
export function PayFlow({open,target,titulo,method,onClose,onPaid,note,inline=false}:{open:boolean;target:PayTarget|null;titulo:string;method?:PayMethod;onClose:()=>void;onPaid?:(p:Payment)=>void;note?:string;inline?:boolean}){
 const host=useContext(PaymentIslandContext);
 const {q,error:qErr,reload}=useQuote(open?target:null);
 const [step,setStep]=useState<'escolher'|'confirmar'|'express'|'referencia'|'pago'|'recusado'>('escolher');
 const [m,setM]=useState<PayMethod>(method??'carteira'),[p,setP]=useState<Payment|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState<string|null>(null);
 const left=useLeft(p?.expira),poll=useRef<ReturnType<typeof setInterval>|null>(null),statusId=useRef<number|null>(null),currentPayment=useRef<Payment|null>(null),requestEpoch=useRef(0),starting=useRef(false);
 const clearPoll=()=>{if(poll.current){clearInterval(poll.current);poll.current=null}};
 useEffect(()=>{
   if(!open)return;const releaseOverlay=inline||host?()=>{}:acquirePaymentOverlay();requestEpoch.current++;currentPayment.current=null;starting.current=false;setBusy(false);setErr(null);setP(null);setM(method??'carteira');setStep(method?'confirmar':'escolher');
   if(statusId.current!==null)clearStatus(statusId.current);statusId.current=null;
   return()=>{releaseOverlay();clearPoll();requestEpoch.current++;if(statusId.current!==null&&currentPayment.current?.estado==='pendente')clearStatus(statusId.current);};
 },[open]);
 useEffect(()=>{if(q&&q.metodos.length&&!q.metodos.includes(m)){setM(q.metodos[0]!);setStep('escolher');}},[q,m]);
 function finish(x:Payment){
  clearPoll();currentPayment.current=x;setP(x);setErr(null);
  if(x.estado==='confirmado'){if(statusId.current!==null)updateStatus(statusId.current,'success',DEMO_WORLD?'Pagamento simulado':'Pagamento confirmado',titulo,true);haptic('success');setStep('pago');}
  else if(['cancelado','recusado','expirado'].includes(x.estado)){if(statusId.current!==null)updateStatus(statusId.current,x.estado==='cancelado'?'cancelled':'declined',x.estado==='recusado'?'Pagamento recusado':x.estado==='expirado'?'Pagamento expirado':'Pagamento cancelado',x.motivo??undefined,true);setStep('recusado');}
 }
 async function check(id:string){const epoch=requestEpoch.current;try{const x=await api<Payment>(`/pagamentos/${id}`);if(epoch!==requestEpoch.current||currentPayment.current?.id!==id)return;if(x.estado!=='pendente')finish(x);else{currentPayment.current=x;setP(x);setErr(null);if(statusId.current!==null)updateStatus(statusId.current,'waiting','A aguardar confirmação',titulo,true);}}catch(e){if(epoch!==requestEpoch.current)return;setErr(e instanceof Error?e.message:String(e));if(statusId.current!==null)updateStatus(statusId.current,'error','Confirmação indisponível','O estado ainda não foi confirmado.',true);}}
 async function start(){
  if(!target||starting.current||!q||!q.metodos.includes(m)||q.montante<=0||shortBalance(m,q))return;
  starting.current=true;setBusy(true);setErr(null);
  const epoch=++requestEpoch.current,sid=beginStatus('payment','A preparar pagamento…',titulo);statusId.current=sid;
  if(m==='express'||m==='referencia')setStep(m);
  try{const x=await api<Payment>('/pagamentos',{method:'POST',body:{para:target.para,alvo:target.alvo,metodo:m,...(target.extra??{})}});if(epoch!==requestEpoch.current)return;currentPayment.current=x;setP(x);if(x.estado!=='pendente')finish(x);else{updateStatus(sid,'waiting','A aguardar confirmação',titulo,true);clearPoll();poll.current=setInterval(()=>check(x.id),3000);}}
  catch(e){if(epoch===requestEpoch.current){const msg=e instanceof Error?e.message:String(e);setErr(msg);updateStatus(sid,'error','Pagamento não concluído',msg,true);setStep('confirmar');}}
  finally{if(epoch===requestEpoch.current){starting.current=false;setBusy(false)}}
 }
 // Cancel only after the server confirms the old pending request is no longer payable.
 async function other(close=false){
  if(starting.current)return;
  const active=currentPayment.current;
  if(active?.estado==='pendente'){
   setBusy(true);setErr(null);
   try{await api(`/pagamentos/${active.id}/cancelar`,{method:'POST'}).catch(()=>undefined);const fresh=await api<Payment>(`/pagamentos/${active.id}`);if(fresh.estado==='confirmado'){finish(fresh);return;}if(fresh.estado==='pendente'){setErr('O pedido ainda está pendente. Aguarda a confirmação do cancelamento.');return;}}
   catch(e){setErr(e instanceof Error?e.message:String(e));return;}finally{setBusy(false);}
  }
  requestEpoch.current++;clearPoll();if(statusId.current!==null)clearStatus(statusId.current);statusId.current=null;currentPayment.current=null;setP(null);setErr(null);
  if(close)onClose();else{setStep('escolher');reload()}
 }
 const close=()=>{if(step==='pago'&&p){done();return;}void other(true)};
 const done=()=>{if(!p||p.estado!=='confirmado')return;if(statusId.current!==null)updateStatus(statusId.current,'success',DEMO_WORLD?'Pagamento simulado':'Pagamento confirmado',titulo);onClose();onPaid?.(p)};
 useEffect(()=>{if(!host||!open)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!busy)close();return true;});return()=>sub.remove();},[host,open,busy,step,p]);
 const amount=p?.montante??q?.montante??0,balance=m==='caixa'?(q?.caixa?.disponivel??0):q?.carteira??0;
 const sub=step==='pago'?(DEMO_WORLD?'Confirmado · simulação':'Pagamento confirmado'):step==='recusado'?'Pagamento não confirmado':step==='escolher'?'Total a pagar':step==='confirmar'?'Revê antes de confirmar':m==='express'?'Aprovação no Multicaixa Express':'Pagamento por referência';
 const canConfirm=!!q&&q.metodos.includes(m)&&q.montante>0&&!shortBalance(m,q)&&!busy&&!p;
 const action=step==='escolher'?<><PaymentBtn label="Rever e pagar" disabled={!q||!q.metodos.includes(m)||shortBalance(m,q)} onPress={()=>setStep('confirmar')}/><PaymentBtn secondary label="Cancelar" onPress={close}/></>:step==='confirmar'?<><PaymentBtn label={busy?'A processar…':`Pagar ${amount?kz(amount):'agora'}`} disabled={!canConfirm} onPress={()=>void start()}/><PaymentBtn secondary label="Outro método" disabled={busy} onPress={()=>void other()}/></>:step==='express'||step==='referencia'?<><PaymentBtn label={step==='express'?'Já aprovei':'Já paguei'} disabled={!p||busy} onPress={()=>p&&void check(p.id)}/><PaymentBtn secondary label="Outro método" disabled={busy} onPress={()=>void other()}/></>:step==='pago'?<PaymentBtn label="Continuar" tone={C.paper} onPress={done}/>:<><PaymentBtn label="Pagar de outra forma" tone={C.paper} onPress={()=>void other()}/><PaymentBtn secondary label="Fechar" onPress={close}/></>;
 const revision=JSON.stringify({step,m,q,qErr,err,p,busy,left,note,amount,sub,canConfirm});
 return <PayWorkspace revision={revision} inline={inline} open={open} onClose={close} step={step} title={titulo} sub={sub} amount={amount} actions={action} busy={busy}>
  {qErr?<Note tone="r">{qErr}</Note>:null}
  {err?<Note tone="r">{err}</Note>:null}
  {step==='escolher'?<><Text style={islandText(13,500,C.dkMuted)}>Método de pagamento</Text>{!q?<P>A consultar os métodos de pagamento…</P>:q.metodos.length?<PayMethods compact q={q} value={m} onChange={setM}/>:<Note tone="a">Não há métodos disponíveis para esta operação.</Note>}</>:null}
  {step==='confirmar'?<><Text style={islandText(15,500)}>Rever pagamento</Text><PayInfo rows={[[ 'Método',METHOD[m].t],['Montante',amount?kz(amount):'—'],...(m==='carteira'||m==='caixa'?[['Saldo disponível',kz(balance)],['Saldo após pagamento',kz(balance-amount)]] as [string,string][]:m==='express'?[['Telefone',q?.express.telefone??'—']] as [string,string][]:[])]}/>{note?<P>{note}</P>:null}{shortBalance(m,q)?<Note tone="r">Saldo insuficiente. Escolhe outro método.</Note>:null}</>:null}
  {step==='express'?<><Text style={islandText(15,500)}>Aprova no Express</Text><PayInfo rows={[[ 'Telefone',p?.telefone??q?.express.telefone??'—'],['Tempo disponível',left??'—']]}/><P>{DEMO_WORLD?'Pedido simulado. Nenhuma aplicação bancária será aberta.':'Confirma o pedido na aplicação Multicaixa Express.'}</P><View style={{borderRadius:21,borderWidth:1,borderColor:C.dkLine,padding:8}}><Stage t="Pedido enviado" s={p?'Pedido registado':'A preparar'} state={p?'ok':'wait'}/><Stage t="Aprovação no Express" s="Na aplicação do banco" state={p?'wait':'next'}/><Stage t="Confirmação do servidor" s="Só então fica pago" state="next"/></View></>:null}
  {step==='referencia'?<><Text style={islandText(15,500)}>Pagar por referência</Text>{p?<>{DEMO_WORLD?<PayInfo rows={[['Entidade','Fictícia'],['Referência','Não utilizar']]}/>:<><CopyRow k="Entidade" v={p.entidade??'—'}/><CopyRow k="Referência" v={p.referencia??'—'}/></>}<CopyRow k="Montante" v={kz(p.montante)} copy={String(p.montante)}/><P>{left?`Válida por ${left}`:''}</P>{!DEMO_WORLD?<Press onPress={()=>shareText(`Pagar ${kz(p.montante)} · ${titulo}\nEntidade ${p.entidade}\nReferência ${p.referencia}`)}><Text style={islandText(13,500,C.accent)}>Partilhar referência</Text></Press>:<Note tone="a">Referência fictícia. Não utilizar num banco ou multicaixa.</Note>}</>:<P>A gerar a referência…</P>}</>:null}
  {step==='recusado'&&p?<><Text style={islandText(16,500,'#ffd5cd')}>{p.estado==='recusado'?'Pagamento recusado':p.estado==='expirado'?'Pedido expirado':'Pedido cancelado'}</Text><Note tone="r">{p.motivo??'O pedido não foi concluído.'}</Note><PayInfo rows={[[ 'Estado','Não confirmado pelo servidor'],['Tentativas',`${p.tentativasHoje} de ${p.maxTentativas} hoje`]]}/></>:null}
  {step==='pago'&&p?<><Text style={islandText(16,500,'#d1f3de')}>Pagamento registado</Text><P>{DEMO_WORLD?'Confirmação fictícia. Nenhum valor real saiu.':p.confirmadoEm?`Confirmado pelo servidor às ${hhmm(p.confirmadoEm)}.`:'Confirmado pelo servidor.'}</P><PayInfo rows={[[ 'Para',p.descricao],['Método',METHOD[p.metodo].t],['Referência',DEMO_WORLD?'Fictícia':p.movimento??'—'],['Factura',DEMO_WORLD?'Fictícia · sem SMS':p.recibo??'—']]}/></>:null}
 </PayWorkspace>;
}
