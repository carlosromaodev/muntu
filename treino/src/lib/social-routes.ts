const GROUPS=new Set(['grupo','grupo-alerta','grupo-caixa','grupo-cobranca','grupo-cobrar','grupo-contribuir','grupo-convidar','grupo-criar','grupo-denuncias','grupo-funcoes','grupo-membros','grupo-modulos','grupo-novo','grupo-pessoa','grupo-quota','grupo-regulamento','grupos-de','grupos-explorar','partilhar-grupo']);
const PEOPLE=new Set(['atleta','seguidores','perfil','publicacoes','publicacao','publicar','editar-perfil','convidar','comentarios','feed','eventos','mensagens']);
const FINANCE=new Set(['carteira','metodos','pagamento','pagamentos','pagamento-recebido']);
const ACCOUNT=new Set(['definicoes','calendario','evolucao','notificacoes','avisos','conquistas','recompensas','patrocina-me','propostas']);
const TABBED=new Set(['perfil','carteira','metodos','definicoes','calendario','evolucao','notificacoes','conquistas','recompensas','publicacoes']);
export function socialRoute(path:string){
 const route=path.split('/').filter(Boolean).join('/').replace(/[/]index$/,'');
 const root=route.split('/')[0]??'',group=GROUPS.has(root),person=PEOPLE.has(root),finance=FINANCE.has(root),account=ACCOUNT.has(root);
 if(!group&&!person&&!finance&&!account)return null;
 const label=finance?'Pagamentos':account||root==='perfil'?'Perfil':group?'Grupo':'Comunidade';
 return {route,label,accent:finance?'#f7dfa1':group?'#9ce5b9':'#8fc5dc',chat:false,live:false,tabbed:TABBED.has(route),social:true};
}
