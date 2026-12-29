/** Fictitious in-memory group settings for offline preview, never real API/people/funds. */
import {DEMO_GROUPS,DEMO_ME,DEMO_PEOPLE,demoId,demoSocialRequest} from './demo-community';

const PERMS=['gerir','aprovar','moderar','treinos','cobrar','caixa','isentar','pagarFornecedores'];
const ROLE_NAMES:Record<string,string>={dono:'Fundador',admin:'Administrador',tesoureiro:'Tesoureiro',capitao:'Capitão',treinador:'Treinador',membro:'Membro'};
const baseModules={quotas:false,horarios:true,ritmos:true,regulamento:true,caixaAberta:true,sos:true,desafios:true,ranking:true,loja:false,patrocinios:false,seguro:false};
const initialRules=[{t:'Pontualidade',s:'Chega dez minutos antes do início.'},{t:'Segurança',s:'Segue pelo passeio, sinaliza travessias e usa água.'},{t:'Ritmos',s:'Respeita cada pessoa; ninguém fica para trás.'},{t:'Respeito',s:'O chat é um espaço de ajuda e boa convivência.'}];
const stamp=()=>new Date().toISOString();
const wrap=(data:unknown)=>({handled:true,data});
const miss={handled:false};
const groupState=new Map<string,any>();
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function state(id:string){
 if(groupState.has(id))return groupState.get(id);
 const g=DEMO_GROUPS.find(x=>x.id===id);if(!g)return null;
 const admin=id===DEMO_GROUPS[0]?.id;
 const people=(demoSocialRequest('/grupos/'+id+'/membros','GET').data as any[]??[]).map(p=>({...p,papel:admin&&p.atletaId===DEMO_ME.id?'admin':p.papel}));
 const s={g,admin,modules:{...baseModules,quotas:admin},rules:initialRules.map(r=>({...r})),version:1,accepted:g.estado==='activo'?1:0,changed:[],timestamp:stamp(),roles:{admin:[...PERMS],tesoureiro:['caixa','cobrar','pagarFornecedores'],capitao:['treinos'],treinador:['treinos'],membro:[]},people,pending:admin?[{atletaId:DEMO_PEOPLE[12]!.id,nome:DEMO_PEOPLE[12]!.nome,cor:DEMO_PEOPLE[12]!.cor,pedidoEm:stamp()}]:[],reports:admin?[{id:demoId(1601),tipo:'mensagem',em:stamp(),motivo:'Mensagem fora de contexto',atleta:{nome:'Atleta Demo',cor:'#6b6b6b'},texto:'Conteúdo fictício para testar moderação.',denuncias:1,ocorrencia:1}]:[],resolved:[],invited:new Set<string>()};
 groupState.set(id,s);return s;
}
/** Override preview profile metadata after existing adapter adds quota. */
export function demoGroupPage(id:string,page:any){
 const s=state(id);if(!s)return page;
 const active=s.g.estado==='activo';return {...page,modulos:s.modules,quota:s.modules.quotas?page.quota:null,horarios:s.modules.horarios?page.horarios:[],gruposRitmo:s.modules.ritmos?page.gruposRitmo:[],regulamento:s.modules.regulamento?{regras:s.rules.length,versao:s.version,actualizado:s.timestamp,aceite:s.accepted,mudou:s.changed}:null,membros:s.people.length,pedidosPendentes:s.pending.length,eu:active?{...page.eu,estado:'activo',papel:s.admin?'admin':page.eu?.papel??'membro',permissoes:s.admin?PERMS:[],funcao:s.admin?'Administrador':'Membro'}:page.eu};
}
const functions=(s:any)=>({podeEditar:s.admin,limiteFornecedoresKz:50000,permissoes:PERMS,funcoes:Object.entries(s.roles).map(([papel,permissoes])=>{const people=s.people.filter((p:any)=>papel==='admin'?['dono','admin'].includes(p.papel):p.papel===papel);return {papel,nome:ROLE_NAMES[papel],pessoas:people.length,nomes:people.map((p:any)=>p.nome.split(' ')[0]),permissoes,base:permissoes};})});
const rules=(s:any)=>({versao:s.version,actualizado:s.timestamp,regras:s.rules,aceite:s.accepted,mudaram:s.changed,podeEditar:s.admin});
const modules=(s:any)=>({podeEditar:s.admin,modulos:s.modules,quotaKz:s.modules.quotas?2500:0,horarios:s.g.horarios.length,ritmos:s.g.gruposRitmo.map((p:any)=>p.nome)});
const reports=(s:any)=>({abertas:s.reports,resolvidas:s.resolved});
const person=(s:any,p:any)=>({...p,treinos:p.actividadesSemana*4,gruposRitmo:s.g.gruposRitmo,quotas:null,podeGerir:s.admin,podeCobrar:s.admin,podeIsentar:s.admin,funcoes:Object.entries(ROLE_NAMES).filter(([k])=>k!=='dono').map(([papel,nome])=>({papel,nome}))});
export function demoGroupSettingsRequest(path:string,method:string,body:unknown):{handled:boolean;data?:unknown}{
 const [endpoint,qs='']=path.split('?'), params=new URLSearchParams(qs),b=body as any;
 const report=endpoint?.match(/^\/denuncias\/([^/]+)\/decisao$/);
 if(report&&method==='POST'){
  for(const g of DEMO_GROUPS){const s=state(g.id);const r=s?.reports.find((x:any)=>x.id===report[1]);if(r&&s.admin){s.reports=s.reports.filter((x:any)=>x.id!==r.id);s.resolved.push({...r,accao:b?.accao});return wrap(reports(s));}}
  return miss;
 }
 const m=endpoint?.match(/^\/grupos\/([^/]+)\/(funcoes|modulos|regulamento|denuncias|pessoas|pedidos|convidar|pedir)(?:\/([^/]+))?(?:\/([^/]+))?$/);
 if(!m)return miss;
 const s=state(m[1]!);if(!s)return miss;
 const [,id,part,x,y]=m;
 if(part==='modulos'){
  if(method==='PUT'&&s.admin){for(const key of Object.keys(baseModules))if(typeof b?.[key]==='boolean')s.modules[key]=b[key];}
  return wrap(modules(s));
 }
 if(part==='funcoes'){
  if(method==='PUT'&&s.admin&&x&&x!=='admin'&&x!=='dono'&&Array.isArray(b?.permissoes))s.roles[x]=b.permissoes.filter((v:string)=>PERMS.includes(v));
  return wrap(functions(s));
 }
 if(part==='regulamento'){
  if(method==='POST'&&x==='aceitar')s.accepted=s.version;
  if(method==='PUT'&&s.admin&&Array.isArray(b?.regras)){s.rules=b.regras.map((r:any)=>({t:String(r.t),s:String(r.s)}));s.version++;s.changed=s.rules.map((_:any,i:number)=>i+1);s.timestamp=stamp();}
  return wrap(rules(s));
 }
 if(part==='denuncias'&&method==='GET')return wrap(reports(s));
 if(part==='pessoas'){
  if(x){const p=s.people.find((p:any)=>p.atletaId===x);if(!p)return miss;
   if(method==='PATCH'&&s.admin&&p.papel!=='dono'){
    if(b?.remover){s.people=s.people.filter((v:any)=>v.atletaId!==x);return wrap({removido:true});}
    if(b?.papel&&ROLE_NAMES[b.papel])p.papel=b.papel;
    if('grupoRitmo' in b)p.grupoRitmo=b.grupoRitmo;
    if('isentar' in b)p.isento=b.isentar;
    if(b?.suspenderDias)p.suspensoAte=new Date(Date.now()+b.suspenderDias*86400000).toISOString();
   }return wrap(person(s,p));}
  const f=params.get('filtro')??'todos',q=normalize(params.get('q')??'');
  const lista=s.people.filter((p:any)=>(!q||normalize(p.nome).includes(q))&&(f==='todos'||f==='capitaes'&&p.papel==='capitao'||f==='novos'&&p.actividadesSemana<=2||f==='inactivos'&&p.actividadesSemana===0)).map((p:any)=>({...p,sub:`Grupo ${p.grupoRitmo??'B'} · ${p.actividadesSemana} corridas esta semana`,etiqueta:ROLE_NAMES[p.papel]}));
  return wrap({lista,contagem:{todos:s.people.length,atraso:0,capitaes:s.people.filter((p:any)=>p.papel==='capitao').length,novos:s.people.filter((p:any)=>p.actividadesSemana<=2).length,inactivos:0,pedidos:s.pending.length},podeGerir:s.admin,podeCobrar:s.admin});
 }
 if(part==='pedidos'){
  if(method==='POST'&&s.admin&&x&&y==='decisao'){const p=s.pending.find((r:any)=>r.atletaId===x);if(p&&b?.aprovar)s.people.push({...p,papel:'membro',estado:'activo',desde:stamp(),actividadesSemana:0,grupoRitmo:'B',eu:false});s.pending=s.pending.filter((r:any)=>r.atletaId!==x);return wrap({estado:b?.aprovar?'activo':'recusado'});}
  if(method==='GET')return wrap(s.pending);
 }
 if(part==='convidar'&&method==='POST'&&s.g.estado==='activo'&&Array.isArray(b?.atletas)){
  const valid=b.atletas.filter((id:string)=>DEMO_PEOPLE.some(p=>p.id===id)&&!s.people.some((p:any)=>p.atletaId===id)&&!s.invited.has(id));
  valid.forEach((id:string)=>s.invited.add(id));return wrap({convidados:valid.length});
 }
 return miss;
}
