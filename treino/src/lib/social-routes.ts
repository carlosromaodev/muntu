import {canonicalRoute,isWrappedTabRoute} from './route-presentation';
const GROUPS=new Set(['grupo','grupo-alerta','grupo-chat','grupo-caixa','grupo-cobranca','grupo-cobrar','grupo-contribuir','grupo-convidar','grupo-criar','grupo-denuncias','grupo-funcoes','grupo-membros','grupo-modulos','grupo-novo','grupo-pessoa','grupo-quota','grupo-regulamento','grupos-de','grupos-explorar','partilhar-grupo']);
const PEOPLE=new Set(['atleta','seguidores','perfil','publicacoes','publicacao','publicar','editar-perfil','convidar','comentarios','feed','eventos','mensagens','denunciar']);
const FINANCE=new Set(['carteira','metodos','pagamento','pagamentos','pagamento-recebido','pagar']);
const ACCOUNT=new Set(['definicoes','editar-perfil','privacidade','permissoes','servidor','calendario','evolucao','notificacoes','avisos','conquistas','recompensas','patrocina-me','propostas','acordo','propor','media-kit','proposta-patrocinio','cupao','pontos-historico']);
const RUN_SUPPORT=new Set(['actividade','cartao','partilhar-corrida','recuperacao','revisao','saude','temporizadores','sincronizar','dispositivos']);
export function socialRoute(path:string){
 const route=canonicalRoute(path),root=route.split('/')[0]??'';
 const group=GROUPS.has(root),person=PEOPLE.has(root),finance=FINANCE.has(root),account=ACCOUNT.has(root),run=RUN_SUPPORT.has(root);
 if(!group&&!person&&!finance&&!account&&!run)return null;
 const label=finance?'Pagamentos':run?'Corridas':account||root==='perfil'?'Perfil':group?'Grupo':'Comunidade';
 return {route,label,accent:finance?'#f7dfa1':group?'#9ce5b9':run?'#ec9a55':'#8fc5dc',chat:root==='grupo-chat',live:false,tabbed:isWrappedTabRoute(path),social:true};
}
