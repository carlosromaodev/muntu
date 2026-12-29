import {create} from 'zustand';
export type Phase='waiting'|'success'|'declined'|'error'|'cancelled';
export type Status={id:number;phase:Phase;title:string;detail?:string;kind:'payment'|'action'};
export const useInteractionStatus=create<{current:Status|null}>(()=>({current:null}));
let sequence=0,expiry:ReturnType<typeof setTimeout>|undefined;
export function beginStatus(kind:Status['kind'],title:string,detail?:string){
 const id=++sequence;if(kind==='action'&&useInteractionStatus.getState().current?.kind==='payment'&&useInteractionStatus.getState().current?.phase==='waiting')return id;
 if(expiry)clearTimeout(expiry);useInteractionStatus.setState({current:{id,kind,phase:'waiting',title,detail}});return id;
}
export function updateStatus(id:number,phase:Phase,title:string,detail?:string,hold=false){
 const current=useInteractionStatus.getState().current;if(!current||current.id!==id)return;
 if(expiry)clearTimeout(expiry);
 useInteractionStatus.setState({current:{...current,phase,title,detail}});
 if(phase!=='waiting'&&!hold)expiry=setTimeout(()=>clearStatus(id),5800);
}
export function clearStatus(id?:number){
 const cur=useInteractionStatus.getState().current;if(id!==undefined&&cur?.id!==id)return;
 if(expiry)clearTimeout(expiry);expiry=undefined;useInteractionStatus.setState({current:null});
}
export function feedbackSpec(path:string,method:string){
 if(!['POST','PATCH','PUT','DELETE'].includes(method))return null;
 const p=path.split('?')[0]!;
 if(/^[/]conversas[/].+[/]mensagens$/.test(p)&&method==='POST')return {pending:'A enviar mensagem…',done:'Mensagem enviada'};
 if(/^[/]atletas[/][^/]+[/]seguir$/.test(p))return {pending:'A atualizar ligação…',done:method==='DELETE'?'Deixaste de seguir':'A seguir corredor'};
 if(/^[/]grupos[/][^/]+[/]cobrancas$/.test(p)&&method==='POST')return {pending:'A criar cobrança…',done:'Cobrança registada'};
 if(/^[/]grupos[/][^/]+[/]pedir$/.test(p))return {pending:'A enviar pedido…',done:'Pedido enviado'};
 if(/^[/](grupos|salas)[/][^/]+[/]convidar(-grupos)?$/.test(p)||/^[/]salas[/][^/]+[/]enviar$/.test(p))return {pending:'A enviar convites…',done:'Convites enviados'};
 if(/^[/]salas[/][^/]+[/]entrar$/.test(p))return {pending:'A confirmar participação…',done:'Participação registada'};
 if(/^[/]salas[/][^/]+[/]sair$/.test(p))return {pending:'A atualizar convite…',done:'Resposta registada'};
 if(/^[/]corridas[/][^/]+[/]inscricao$/.test(p))return {pending:'A inscrever…',done:'Inscrição registada'};
 if(/^[/]grupos[/][^/]+[/]regulamento[/]aceitar$/.test(p))return {pending:'A guardar aceitação…',done:'Regulamento aceite'};
 return null;
}
export const feedbackTone={
 waiting:{bg:'#574316',line:'#8f702e',accent:'#ffe3a6',label:'EM PROCESSAMENTO',icon:'clock'},
 success:{bg:'#24523b',line:'#3d7958',accent:'#d1f3de',label:'CONFIRMADO',icon:'check'},
 declined:{bg:'#752b23',line:'#a64e42',accent:'#ffd5cd',label:'RECUSADO',icon:'close'},
 error:{bg:'#752b23',line:'#a64e42',accent:'#ffd5cd',label:'NÃO CONCLUÍDO',icon:'warn'},
 cancelled:{bg:'#494135',line:'#776754',accent:'#f0ddc2',label:'CANCELADO',icon:'close'},
} as const;
