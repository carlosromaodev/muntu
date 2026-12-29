/** Local-only payment simulator. No bank calls, no real references, no money. */
import {DEMO_GROUPS,demoId,DEMO_ME,DEMO_PEOPLE,appendDemoCharge} from './demo-community';
const groupId=DEMO_GROUPS[0]!.id;
export const DEMO_CHARGE=demoId(950),DEMO_QUOTA_GROUP=groupId;
const today=new Date(),date=(days:number)=>new Date(today.getTime()+days*86400000).toISOString();
let quotaValue=2500;
let wallet=50000,ledgerSerial=4000;
const demoLedger=[
 {id:demoId(3901),titulo:'Carregamento de demonstração',sub:'Simulação · Express',montante:60000,em:date(-10),estado:'confirmado',ref:'SIMULAÇÃO',taxa:0,saldoDepois:60000,recibo:null},
 {id:demoId(3902),titulo:'Inscrição corrida 10 km',sub:'Simulação · Carteira',montante:-7500,em:date(-7),estado:'confirmado',ref:'SIMULAÇÃO',taxa:0,saldoDepois:52500,recibo:null},
 {id:demoId(3903),titulo:'Contribuição do grupo',sub:'Simulação · Carteira',montante:-2500,em:date(-4),estado:'confirmado',ref:'SIMULAÇÃO',taxa:0,saldoDepois:50000,recibo:null},
];
const walletView=(filter:string|null)=>({disponivel:wallet,cativo:0,cativos:[],movimentos:demoLedger.filter(m=>filter==='entradas'?m.montante>0:filter==='saidas'?m.montante<0:true).slice().reverse(),limiteSemBi:200000,simulacao:true});

let paid=false,history:any[]=[],nextId=970,expressAttempts=0;
const charges=new Map<string,any>();let chargeSerial=1600;
const register=(b:any,seed=false)=>{const cid=demoId(chargeSerial++),title=String(b.prova??b.artigo??b.objectivo);const people=[DEMO_ME,...DEMO_PEOPLE.slice(0,8)];const c={id:cid,grupoId:groupId,grupo:DEMO_GROUPS[0]!.nome,tipo:b.tipo,titulo:title,estado:'aberta',dados:b,recebido:0,podeGerir:true,taxaPct:0,taxaKz:0,alvo:b.tipo==='meta'?b.metaKz:(b.valorKz??b.precoKz)*people.length,pagaram:0,falta:people.length,lista:people.map(p=>({atletaId:p.id,nome:p.nome,cor:p.cor,estado:'falta',pago:0,metodo:null,em:null})),contribuiram:0,ultimas:[],pecas:0,porTamanho:{},cativo:0,enviadas:0};if(b.tipo==='meta')c.falta=b.metaKz;charges.set(cid,c);appendDemoCharge(groupId,title,cid,b.tipo,b.valorKz??b.precoKz??b.metaKz,seed);return c;};
register({tipo:'inscricao',prova:'Inscrição · corrida da Marginal',valorKz:3500,prazo:date(14),para:'todos',aceitar:['carteira','express','referencia']},true);
register({tipo:'meta',objectivo:'Água e apoio aos longões',descricao:'Contribuição voluntária para a equipa',metaKz:50000,ate:date(30),contribuicao:'livre',sugeridaKz:2500,mostrarNomes:true},true);
export function demoCharges(){return [...charges.values()].map(c=>({...c,valorKz:c.dados.valorKz??c.dados.precoKz??c.dados.metaKz,pago:c.recebido,pessoas:c.lista.length}));}

const payments=new Map<string,{data:any;readyAt:number;refused:boolean}>();
const amountFor=(body:any)=>body?.para==='cobranca'&&body?.alvo===DEMO_CHARGE?Math.max(1,Math.min(12,Number(body.meses)||1))*quotaValue:body?.para==='cobranca'&&charges.has(body?.alvo)?chargeAmount(body):body?.para==='sala'&&typeof body.alvo==='string'?2500:body?.para==='carregamento'?Math.max(100,Math.min(100000,Number(body.valor??body.valorKz??body.montante)||5000)):null;
function chargeAmount(b:any){const c=charges.get(b.alvo);if(!c||c.estado!=='aberta')return null;if(c.tipo==='meta'){const v=Number(b.valor);return Number.isInteger(v)&&v>=100&&v<=1000000?v:null;}if(c.tipo==='compra'){if(!c.dados.tamanhos?.includes(b.tamanho))return null;return Number(c.dados.precoKz)*Math.max(1,Math.min(10,Number(b.quantidade)||1));}const me=c.lista.find((x:any)=>x.atletaId===DEMO_ME.id);return me&&me.estado==='falta'?c.dados.valorKz:null;}
export const demoQuota=(id:string)=>id===groupId?{cobrancaId:DEMO_CHARGE,valorKz:quotaValue,emDia:paid,isento:false,pagaAte:paid?date(30):date(-3),proxima:date(2),opcoes:[1,3,6,12].map(meses=>({meses,bruto:meses*quotaValue,total:meses*quotaValue,desconto:0,descontoPct:0,ficaPagaAte:date(meses*30)})),historico:history}: {cobrancaId:null};
export function demoPaymentRequest(path:string,method:string,body:unknown):{handled:boolean;data?:unknown}{
 const b=body as any;
 const [p,qs='']=path.split('?');path=p??'';const params=new URLSearchParams(qs);
 if(method==='GET'&&path==='/carteira')return{handled:true,data:walletView(params.get('filtro'))};
 const movement=path.match(/^[/]carteira[/]movimentos[/]([^/]+)$/);
 if(method==='GET'&&movement){const m=demoLedger.find(x=>x.id===movement[1]);if(m)return{handled:true,data:m};}
 if(method==='GET'&&path==='/eu/metodos')return{handled:true,data:{carteira:wallet,express:[{id:'demo-express',telefone:'923 ••• 001',principal:true,daConta:true}],iban:[],bi:{estado:'por_validar'},simulacao:true}};
 if(method==='GET'&&path==='/eu/pagamentos')return{handled:true,data:{iban:'',titular:'Carlos Demo',banco:'',simulacao:true}};

 const chargeGet=path.match(/^[/]cobrancas[/]([^/]+)$/);if(method==='GET'&&chargeGet&&charges.has(chargeGet[1]!))return{handled:true,data:charges.get(chargeGet[1]!)};
 if(method==='POST'&&path==='/grupos/'+groupId+'/cobrancas'){const kind=b?.tipo,amount=Number(b?.valorKz??b?.precoKz??b?.metaKz);if(!['inscricao','meta','compra','quota'].includes(kind)||!Number.isInteger(amount)||amount<(kind==='meta'?1000:100)||amount>(kind==='meta'?50000000:kind==='quota'?500000:1000000))return{handled:false};if(kind==='quota'){quotaValue=amount;return{handled:true,data:demoQuota(groupId)}}if(!String(b.prova??b.artigo??b.objectivo??'').trim())return{handled:false};return{handled:true,data:register(b)};}

 if(path==='/pagamentos/orcamento'&&method==='POST'){
  const montante=amountFor(b);if(montante===null)return{handled:false};
  return{handled:true,data:{montante,descricao:'Pagamento fictício · MUNTU Run',carteira:wallet,caixa:null,express:{telefone:'SIMULAÇÃO',disponivel:true},referencia:{disponivel:true},metodos:b.para==='carregamento'?['express','referencia']:['carteira','express','referencia']}};
 }
 if(path==='/pagamentos'&&method==='POST'){
  const montante=amountFor(b);if(montante===null||!['carteira','express','referencia'].includes(b?.metodo)||b.para==='carregamento'&&b.metodo==='carteira'||b.metodo==='carteira'&&montante>wallet)return{handled:false};
  const id=demoId(nextId++),inst=b.metodo==='carteira',refused=b.metodo==='express'&&++expressAttempts%2===1;
  const data={id,estado:inst?'confirmado':'pendente',montante,metodo:b.metodo,descricao:'Pagamento de demonstração',telefone:'SIMULAÇÃO',entidade:'DEMO',referencia:'NÃO UTILIZAR',expira:date(1),motivo:null,recibo:null,movimento:'DEMO · '+id.slice(-4),confirmadoEm:inst?new Date().toISOString():null,tentativasHoje:expressAttempts,maxTentativas:99,para:b.para,alvo:b.alvo,meses:b.meses??1,extra:{tamanho:b.tamanho,quantidade:b.quantidade}};
  payments.set(id,{data,readyAt:Date.now()+2800,refused});if(inst)settle(data);
  return{handled:true,data:{...data}};
 }
 const match=path.match(/^[/]pagamentos[/]([^/]+)(?:[/](cancelar))?$/);
 const entry=match&&payments.get(match[1]!);if(!entry)return{handled:false};
 if(method==='POST'&&match?.[2]==='cancelar'){if(entry.data.estado==='pendente')entry.data.estado='cancelado';return{handled:true,data:{...entry.data}};}
 if(method==='GET'){
  if(entry.data.estado==='pendente'&&Date.now()>=entry.readyAt){entry.data.estado=entry.refused?'recusado':'confirmado';entry.data.motivo=entry.refused?'Recusa fictícia do Express · nenhum dinheiro saiu.':null;entry.data.confirmadoEm=entry.refused?null:new Date().toISOString();if(!entry.refused)settle(entry.data);}
  return{handled:true,data:{...entry.data}};
 }
 return{handled:false};
}
function settle(p:any){
 const change=p.para==='carregamento'?p.montante:p.metodo==='carteira'?-p.montante:0;
 if(change){wallet+=change;demoLedger.push({id:demoId(ledgerSerial++),titulo:change>0?'Carregamento de demonstração':'Pagamento de demonstração',sub:'Simulação · '+p.metodo,montante:change,em:new Date().toISOString(),estado:'confirmado',ref:'SIMULAÇÃO',taxa:0,saldoDepois:wallet,recibo:null});}
 if(p.alvo===DEMO_CHARGE){paid=true;history=[{em:new Date().toISOString(),meses:p.meses,metodo:p.metodo,valor:p.montante},...history];return;}const c=charges.get(p.alvo);if(!c)return;c.recebido+=p.montante;if(c.tipo==='meta'){c.contribuiram++;c.falta=Math.max(0,c.alvo-c.recebido);c.ultimas.unshift({nome:DEMO_ME.nome,cor:DEMO_ME.cor,valor:p.montante,em:new Date().toISOString()});}else if(c.tipo==='inscricao'){const me=c.lista.find((x:any)=>x.atletaId===DEMO_ME.id);if(me){me.estado='pago';me.pago=p.montante;me.metodo=p.metodo;me.em=new Date().toISOString();c.pagaram++;c.falta--;}}else if(c.tipo==='compra'){c.pecas+=Number(p.extra.quantidade)||1;c.porTamanho[p.extra.tamanho]=(c.porTamanho[p.extra.tamanho]??0)+(Number(p.extra.quantidade)||1);}}
