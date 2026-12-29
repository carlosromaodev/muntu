import {integerKz} from '../lib/ux-rules';
import React,{useState,useContext,createContext} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,ScrollView} from 'react-native';
import {router} from 'expo-router';
import {C,type} from '../theme';
import {Icon,Mark,type IconName} from '../brand';
import {api,useSession} from '../lib/api';
import {useApi} from '../lib/query';
import {PayFlow,type PayTarget,type Payment} from '../pay';
export type InlineChargeRequest={target:PayTarget;title:string;onPaid:(p:Payment)=>void};
export const ChargeIslandContext=createContext<((request:InlineChargeRequest)=>void)|null>(null);
import {kz} from '../kit';
import type {Msg} from '../kit';
type Kind='inscricao'|'meta'|'compra'|'quota';
const kinds:{id:Kind;label:string;note:string}[]=[
 {id:'inscricao',label:'Inscrição',note:'Corrida ou evento'},
 {id:'meta',label:'Contribuição',note:'Objetivo coletivo'},
 {id:'compra',label:'Encomenda',note:'Equipamento do grupo'},
 {id:'quota',label:'Quota',note:'Mensalidade recorrente'}
];
const label=(id:Kind)=>kinds.find(k=>k.id===id)?.label??'Cobrança';
const money=(s:string)=>integerKz(s)??0;
const text=(n:number,w:400|500|600=400,c:string=C.paper)=>({...type(n,w),color:c});
export function GroupChargeComposer({id,onCreated,onCancel}:{id:string;onCreated:()=>void;onCancel:()=>void}){
 const [kind,setKind]=useState<Kind>('inscricao'),[title,setTitle]=useState(''),[amount,setAmount]=useState(''),[days,setDays]=useState(7),[supplier,setSupplier]=useState(''),[sizes,setSizes]=useState('S, M, L, XL'),[day,setDay]=useState('5'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const value=money(amount),min=kind==='meta'?1000:100,max=kind==='meta'?50000000:kind==='quota'?500000:1000000;
 const valid=value>=min&&value<=max&&(kind==='quota'?money(day)>=1&&money(day)<=28:title.trim().length>=3&&title.trim().length<=80)&&(kind!=='compra'||supplier.trim().length>=2&&sizes.trim().length>0&&supplier.trim().length<=80&&sizes.split(',').map(s=>s.trim()).filter(Boolean).length<=10&&sizes.split(',').every(s=>s.trim().length<=6));
 const create=async()=>{
  if(!valid||busy)return;setBusy(true);setError('');
  const deadline=new Date(Date.now()+days*86400000).toISOString();
  const body=kind==='inscricao'?{tipo:kind,prova:title.trim(),valorKz:value,prazo:deadline,para:'todos',aceitar:['carteira','express','referencia'],inscreverAoPagar:false,lembretes:false}:kind==='meta'?{tipo:kind,objectivo:title.trim(),descricao:'',metaKz:value,ate:deadline,contribuicao:'livre',sugeridaKz:Math.min(value,2500),mostrarNomes:true,comprovativo:true,seFalhar:'devolver',orcamento:[]}:kind==='compra'?{tipo:kind,artigo:title.trim(),fornecedor:supplier.trim(),precoKz:value,fecha:deadline,tamanhos:sizes.split(',').map(s=>s.trim()).filter(Boolean).slice(0,10),minimo:1,pagarNaEntrega:true}:{tipo:kind,valorKz:value,dia:money(day),ciclo:'mensal',multaKz:0,suspenderDias:0,isencoes:{},semanasGratis:0};
  try{await api('/grupos/'+id+'/cobrancas',{method:'POST',body});onCreated();}catch(e){setError(e instanceof Error?e.message:'Não foi possível criar a cobrança.');}finally{setBusy(false);}
 };
 return <View style={{flex:1,minHeight:0,gap:7,padding:2}} testID="group-charge-composer">
  <View style={s.row}><View style={{flex:1}}><Text style={text(17,600)}>Nova cobrança</Text><Text style={text(11,400,C.dkMuted)}>Define a finalidade antes de publicar.</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Voltar às ações" onPress={onCancel}><Icon name="close" size={22} color={C.paper}/></Pressable></View>
  <ScrollView style={{flex:1,minHeight:0}} contentContainerStyle={{gap:9,paddingBottom:4}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{kinds.map(k=><Pressable key={k.id} accessibilityRole="button" accessibilityState={{selected:kind===k.id}} onPress={()=>{setKind(k.id);setError('');}} style={[s.kind,{borderColor:kind===k.id?C.accent:C.dk3,backgroundColor:kind===k.id?C.dk3:C.dk2}]}><Text style={text(13,600,kind===k.id?C.accent:C.paper)}>{k.label}</Text><Text numberOfLines={1} style={text(10,400,C.dkMuted)}>{k.note}</Text></Pressable>)}</View>
  {kind!=='quota'&&<TextInput accessibilityLabel="Finalidade da cobrança" placeholder={kind==='inscricao'?'Nome da corrida':kind==='meta'?'Objetivo da contribuição':'Nome do artigo'} placeholderTextColor={C.dkMuted} value={title} onChangeText={setTitle} maxLength={80} style={s.input}/>}
  <TextInput accessibilityLabel="Valor em Kz" placeholder={kind==='meta'?'Meta total (Kz)':'Valor por pessoa (Kz)'} placeholderTextColor={C.dkMuted} value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={14} style={[s.input,amount&&(!value||value<min||value>max)?{borderWidth:1,borderColor:C.badDk}:null]}/>
  {amount&&(!value||value<min||value>max)?<Text accessibilityLiveRegion="polite" style={text(11,500,C.badDk)}>Indica um valor inteiro entre {kz(min)} e {kz(max)}.</Text>:null}
  {kind==='compra'&&<><TextInput accessibilityLabel="Fornecedor" placeholder="Fornecedor" placeholderTextColor={C.dkMuted} value={supplier} onChangeText={setSupplier} style={s.input}/><TextInput accessibilityLabel="Tamanhos" value={sizes} onChangeText={setSizes} style={s.input}/></>}
  {kind==='quota'?<TextInput accessibilityLabel="Dia de vencimento mensal" placeholder="Dia (1 a 28)" placeholderTextColor={C.dkMuted} value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} style={s.input}/>:<View style={[s.row,{gap:6}]}><Text style={text(11,600,C.dkMuted)}>Prazo</Text>{[7,14,30].map(d=><Pressable key={d} accessibilityRole="button" accessibilityState={{selected:days===d}} onPress={()=>setDays(d)} style={[s.pill,{backgroundColor:days===d?C.accent:C.dk3}]}><Text style={text(11,600,days===d?C.ink:C.paper)}>{d} dias</Text></Pressable>)}</View>}
  <Text style={text(11,400,C.dkMuted)}>{kind==='quota'?'Atualiza a quota mensal do grupo. Não será enviada uma cobrança duplicada.':kind==='meta'?'O grupo verá a meta e poderá escolher quanto contribuir.':'A cobrança será publicada no chat do grupo.'}</Text>
  {!!error&&<Text accessibilityRole="alert" style={text(12,500,'#FCA5A5')}>{error}</Text>}
  </ScrollView><Pressable testID="publish-group-charge" accessibilityRole="button" disabled={!valid||busy} onPress={()=>void create()} style={[s.primary,{opacity:valid&&!busy?1:.45}]}><Text style={text(14,600,C.ink)}>{busy?'A publicar…':kind==='quota'?'Configurar quota':'Publicar · '+(value?kz(value):'Kz')}</Text></Pressable>
 </View>;
}
const chargeIcons:Record<Kind,IconName>={inscricao:'race',meta:'target',compra:'gift',quota:'calendar'};
export function ChatChargeCard({m}:{m:Msg}){
 const id=typeof m.dados?.cobrancaId==='string'?m.dados.cobrancaId:null,me=useSession(s=>s.userId);
 const detail=useApi<any>(id?'/cobrancas/'+id:null),c=detail.data,d=c?.dados??{},candidate=c?.tipo??m.dados?.tipo??'inscricao',kind=kinds.some(k=>k.id===candidate)?candidate as Kind:'inscricao';
 const launch=useContext(ChargeIslandContext);
 const [open,setOpen]=useState(false),[value,setValue]=useState(''),[paid,setPaid]=useState(false);
 const entry=c?.lista?.find((p:any)=>p.atletaId===me),refunded=entry?.estado==='devolvido';
 const settled=!refunded&&(paid||(kind==='inscricao'&&['pago','inscrito'].includes(entry?.estado))),eligible=c?.estado==='aberta'&&!settled&&(kind==='inscricao'?!!entry&&['falta','parcial'].includes(entry.estado):kind==='meta');
 const amount=kind==='meta'?Number(d.metaKz??m.dados?.valorKz??0):Number(d.valorKz??d.precoKz??m.dados?.valorKz??0);
 const payable=kind==='inscricao'&&entry?.estado==='parcial'?Math.max(0,amount-Number(entry.pago??0)):amount;
 const contribution=value.trim()?money(value):Number(d.sugeridaKz??2500),progress=kind==='meta'&&amount>0?Math.max(0,Math.min(1,Number(c?.recebido??0)/amount)):0;
 const status=refunded?'Devolvido':settled?'Pago':detail.error?'Indisponível':!c?'A consultar':c.estado==='aberta'?'Em aberto':'Encerrado';
 const deadline=d.prazo??d.ate??d.fecha, date=deadline&&Number.isFinite(Date.parse(deadline))?new Date(deadline).toLocaleDateString('pt-PT',{day:'numeric',month:'short'}):null;
 return <View testID="chat-charge-card" style={{width:'100%',maxWidth:286,alignSelf:'flex-start',borderRadius:19,overflow:'hidden',backgroundColor:'#fffdf7',borderWidth:1,borderColor:'#e4dbcb',marginVertical:4}}>
  <View style={{height:5,backgroundColor:C.accent}}/>
  <View style={{paddingHorizontal:12,paddingTop:10,paddingBottom:9,gap:9}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
    <View style={{width:31,height:31,borderRadius:16,backgroundColor:'#f7ebd9',alignItems:'center',justifyContent:'center'}}><Icon name={chargeIcons[kind]} size={18} color={C.earth}/></View>
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={text(10,600,C.earth)}>{label(kind).toUpperCase()}</Text><Text numberOfLines={2} style={text(14,600,C.ink)}>{c?.titulo??m.texto}</Text></View>
    <Mark size={20} color={C.ink}/>
   </View>
   <View style={{flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between',gap:8}}>
    <View style={{flex:1,minWidth:0,gap:2}}><Text style={text(10,400,C.muted)}>{kind==='meta'?'Meta coletiva':kind==='quota'?'Mensalidade':kind==='compra'?'Por artigo':entry?.estado==='parcial'?'Valor restante':'Valor a pagar'}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={text(22,500,C.ink)}>{(kind==='inscricao'?payable:amount)>0?kz(kind==='inscricao'?payable:amount):'Consultar valor'}</Text></View>
    <View style={{alignItems:'flex-end',gap:4}}><View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:6,height:6,borderRadius:3,backgroundColor:settled?C.ok:refunded?C.grey:c?.estado==='aberta'?C.accent:C.faint}}/><Text style={text(10,500,settled?C.ok:C.muted)}>{status}</Text></View>{date?<Text style={text(10,400,C.muted)}>Até {date}</Text>:null}</View>
   </View>
   {kind==='meta'&&<View style={{gap:5}}><View style={{height:4,borderRadius:3,backgroundColor:'#e9e0d3',overflow:'hidden'}}><View style={{height:4,width:(progress*100)+'%',backgroundColor:C.accent,borderRadius:3}}/></View><View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}><Text style={text(10,400,C.muted)}>{kz(Number(c?.recebido??0))} angariados</Text><Text style={text(10,600,C.earth)}>{Math.round(progress*100)}%</Text></View></View>}
  </View>
  <View style={{height:10,justifyContent:'center',position:'relative'}}><View style={{marginHorizontal:9,borderTopWidth:1,borderColor:'#ddcfba',borderStyle:'dashed'}}/><View style={{position:'absolute',left:-5,width:10,height:10,borderRadius:5,backgroundColor:'#f4f1ea'}}/><View style={{position:'absolute',right:-5,width:10,height:10,borderRadius:5,backgroundColor:'#f4f1ea'}}/></View>
  <View style={{paddingHorizontal:10,paddingBottom:8,gap:5}}>
   {kind==='meta'&&eligible&&<View style={{gap:4}}><Text style={text(11,500,C.muted)}>A tua contribuição (Kz)</Text><TextInput accessibilityLabel="Montante da contribuição" value={value} onChangeText={setValue} keyboardType="number-pad" maxLength={14} placeholder={String(d.sugeridaKz??2500)} placeholderTextColor={C.muted} style={[s.input,{backgroundColor:C.sand,color:C.ink,paddingVertical:6,borderRadius:12,minHeight:40}]}/>{value.trim()&&contribution<100?<Text accessibilityLiveRegion="polite" style={text(11,500,C.bad)}>Indica pelo menos 100 Kz, sem cêntimos.</Text>:null}</View>}
   <View style={{flexDirection:'row',alignItems:'center',gap:5}}>
   {eligible?<Pressable accessibilityRole="button" disabled={kind==='meta'&&contribution<100} style={{flex:1,minWidth:0,minHeight:44,borderRadius:22,backgroundColor:C.accent,paddingHorizontal:8,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,opacity:kind==='meta'&&contribution<100?.4:1}} onPress={()=>{if(!id)return;const target:PayTarget={para:'cobranca',alvo:id,extra:kind==='meta'?{valor:contribution,mostrarNome:true}:{}};if(launch)launch({target,title:c?.titulo??m.texto,onPaid:()=>{if(kind==='inscricao')setPaid(true);detail.reload();}});else setOpen(true);}}><Icon name="wallet" size={15} color={C.ink}/><Text style={text(12,600,C.ink)}>{kind==='meta'?'Pagar '+kz(contribution):'Pagar agora'}</Text></Pressable>:null}
   {c?.estado==='aberta'&&kind==='compra'&&id?<Pressable accessibilityRole="button" style={{minHeight:45,borderRadius:24,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'}} onPress={()=>router.push(('/grupo-contribuir?id='+id) as never)}><Text style={text(13,600,C.paper)}>Encomendar</Text></Pressable>:null}
   {id?<Pressable accessibilityRole="button" style={{minHeight:44,paddingHorizontal:8,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5}} onPress={()=>router.push(('/grupo-cobranca?id='+id) as never)}><Text style={text(12,500,C.ink)}>Detalhes</Text><Icon name="chevron" size={16}/></Pressable>:null}
   </View>
  </View>
  {open&&id&&<PayFlow open target={{para:'cobranca',alvo:id,extra:kind==='meta'?{valor:contribution,mostrarNome:true}:{}}} titulo={c?.titulo??m.texto} onClose={()=>setOpen(false)} onPaid={()=>{setOpen(false);if(kind==='inscricao')setPaid(true);detail.reload();}}/>}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:10},kind:{flexBasis:'47%',flexGrow:1,borderRadius:17,borderWidth:1,padding:12,gap:5},input:{borderRadius:17,paddingHorizontal:13,paddingVertical:12,backgroundColor:C.dk2,color:C.paper,...type(14,400)},pill:{borderRadius:12,paddingHorizontal:12,paddingVertical:9},primary:{borderRadius:25,backgroundColor:C.accent,padding:13,alignItems:'center',justifyContent:'center'},secondary:{borderRadius:14,backgroundColor:C.sand,padding:13,alignItems:'center'},card:{padding:15,gap:10,borderWidth:1,borderColor:C.line,backgroundColor:C.paper,borderRadius:20,marginVertical:4},icon:{height:43,width:43,borderRadius:15,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},track:{height:5,borderRadius:5,backgroundColor:C.sand,overflow:'hidden'}});
