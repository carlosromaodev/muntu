import React,{useState} from 'react';
import {View,Text,TextInput,Pressable,StyleSheet,ScrollView} from 'react-native';
import {router} from 'expo-router';
import {C,type} from '../theme';
import {Icon} from '../brand';
import {api,useSession} from '../lib/api';
import {useApi} from '../lib/query';
import {PayFlow} from '../pay';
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
const money=(s:string)=>Number(s.replace(/[^0-9]/g,''));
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
  <TextInput accessibilityLabel="Valor em Kz" placeholder={kind==='meta'?'Meta total (Kz)':'Valor por pessoa (Kz)'} placeholderTextColor={C.dkMuted} value={amount} onChangeText={setAmount} keyboardType="number-pad" maxLength={10} style={s.input}/>
  {kind==='compra'&&<><TextInput accessibilityLabel="Fornecedor" placeholder="Fornecedor" placeholderTextColor={C.dkMuted} value={supplier} onChangeText={setSupplier} style={s.input}/><TextInput accessibilityLabel="Tamanhos" value={sizes} onChangeText={setSizes} style={s.input}/></>}
  {kind==='quota'?<TextInput accessibilityLabel="Dia de vencimento mensal" placeholder="Dia (1 a 28)" placeholderTextColor={C.dkMuted} value={day} onChangeText={setDay} keyboardType="number-pad" maxLength={2} style={s.input}/>:<View style={[s.row,{gap:6}]}><Text style={text(11,600,C.dkMuted)}>Prazo</Text>{[7,14,30].map(d=><Pressable key={d} accessibilityRole="button" accessibilityState={{selected:days===d}} onPress={()=>setDays(d)} style={[s.pill,{backgroundColor:days===d?C.accent:C.dk3}]}><Text style={text(11,600,days===d?C.ink:C.paper)}>{d} dias</Text></Pressable>)}</View>}
  <Text style={text(11,400,C.dkMuted)}>{kind==='quota'?'Atualiza a quota mensal do grupo. Não será enviada uma cobrança duplicada.':kind==='meta'?'O grupo verá a meta e poderá escolher quanto contribuir.':'A cobrança será publicada no chat do grupo.'}</Text>
  {!!error&&<Text accessibilityRole="alert" style={text(12,500,'#FCA5A5')}>{error}</Text>}
  </ScrollView><Pressable testID="publish-group-charge" accessibilityRole="button" disabled={!valid||busy} onPress={()=>void create()} style={[s.primary,{opacity:valid&&!busy?1:.45}]}><Text style={text(14,600,C.ink)}>{busy?'A publicar…':kind==='quota'?'Configurar quota':'Publicar · '+(value?kz(value):'Kz')}</Text></Pressable>
 </View>;
}
export function ChatChargeCard({m}:{m:Msg}){
 const id=typeof m.dados?.cobrancaId==='string'?m.dados.cobrancaId:null,me=useSession(s=>s.userId);
 const detail=useApi<any>(id?'/cobrancas/'+id:null),c=detail.data,d=c?.dados??{},kind=(c?.tipo??m.dados?.tipo??'inscricao') as Kind;
 const [open,setOpen]=useState(false),[value,setValue]=useState(''),[paid,setPaid]=useState(false);
 const entry=c?.lista?.find((p:any)=>p.atletaId===me);
 const settled=paid||(kind==='inscricao'&&['pago','inscrito','devolvido'].includes(entry?.estado)),eligible=c?.estado==='aberta'&&!settled&&(kind==='inscricao'?!!entry&&['falta','parcial'].includes(entry.estado):kind==='meta');
 const amount=kind==='meta'?Number(d.metaKz??m.dados?.valorKz??0):Number(d.valorKz??d.precoKz??m.dados?.valorKz??0);
 const contribution=money(value)||Number(d.sugeridaKz??2500);
 const progress=kind==='meta'&&amount>0?Math.max(0,Math.min(1,Number(c?.recebido??0)/amount)):0;
 return <View testID="chat-charge-card" style={s.card}>
  <View style={s.row}><View style={s.icon}><Icon name="wallet" size={23} color={C.ink}/></View><View style={{flex:1,minWidth:0}}><Text style={text(10,600,C.earth)}>{label(kind).toUpperCase()} · GRUPO</Text><Text style={text(15,600,C.ink)}>{c?.titulo??m.texto}</Text></View></View>
  <Text style={text(27,600,C.ink)}>{amount>0?kz(amount):'Consultar valor'}</Text>
  {kind==='meta'&&<><View style={s.track}><View style={{height:5,width:(progress*100)+'%',borderRadius:8,backgroundColor:C.earth}}/></View><Text style={text(11,400,C.muted)}>{kz(Number(c?.recebido??0))} angariados</Text></>}
  <Text style={text(11,500,settled?'#18784D':C.muted)}>{settled?'Pagamento registado':detail.error?'Não foi possível consultar o estado':!c?'A consultar estado…':c.estado==='aberta'?'Cobrança aberta':'Cobrança encerrada'}</Text>
  {kind==='meta'&&eligible&&<TextInput accessibilityLabel="Montante da contribuição" value={value} onChangeText={setValue} keyboardType="number-pad" placeholder={String(contribution)+' Kz'} placeholderTextColor={C.muted} style={[s.input,{backgroundColor:C.sand,color:C.ink}]}/>}
  <View style={s.row}>
   {!!id&&<Pressable accessibilityRole="button" style={[s.secondary,{flex:1}]} onPress={()=>router.push(('/grupo-cobranca?id='+id) as never)}><Text style={text(12,600,C.ink)}>Detalhes</Text></Pressable>}
   {eligible&&<Pressable accessibilityRole="button" disabled={kind==='meta'&&contribution<100} style={[s.primary,{flex:1}]} onPress={()=>setOpen(true)}><Text style={text(12,600,C.ink)}>{kind==='meta'?'Contribuir':'Pagar'}</Text></Pressable>}
   {c?.estado==='aberta'&&kind==='compra'&&!!id&&<Pressable accessibilityRole="button" style={[s.primary,{flex:1}]} onPress={()=>router.push(('/grupo-contribuir?id='+id) as never)}><Text style={text(12,600,C.ink)}>Encomendar</Text></Pressable>}
  </View>
  {open&&id&&<PayFlow open target={{para:'cobranca',alvo:id,extra:kind==='meta'?{valor:contribution,mostrarNome:true}:{}}} titulo={c?.titulo??m.texto} onClose={()=>setOpen(false)} onPaid={()=>{setOpen(false);if(kind==='inscricao')setPaid(true);detail.reload();}}/>}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:10},kind:{flexBasis:'47%',flexGrow:1,borderRadius:13,borderWidth:1,padding:10,gap:3},input:{borderRadius:12,paddingHorizontal:12,paddingVertical:11,backgroundColor:C.dk2,color:C.paper,...type(14,400)},pill:{borderRadius:12,paddingHorizontal:12,paddingVertical:9},primary:{borderRadius:14,backgroundColor:C.accent,padding:13,alignItems:'center',justifyContent:'center'},secondary:{borderRadius:14,backgroundColor:C.sand,padding:13,alignItems:'center'},card:{padding:15,gap:10,borderWidth:1,borderColor:C.line,backgroundColor:C.paper,borderRadius:20,marginVertical:4},icon:{height:43,width:43,borderRadius:15,backgroundColor:C.accent,alignItems:'center',justifyContent:'center'},track:{height:5,borderRadius:5,backgroundColor:C.sand,overflow:'hidden'}});
