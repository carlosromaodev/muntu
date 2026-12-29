const GROUPS=new Set(['grupo','grupo-alerta','grupo-caixa','grupo-cobranca','grupo-cobrar','grupo-contribuir','grupo-convidar','grupo-criar','grupo-denuncias','grupo-funcoes','grupo-membros','grupo-modulos','grupo-novo','grupo-pessoa','grupo-quota','grupo-regulamento','grupos-de','grupos-explorar','partilhar-grupo']);
const PEOPLE=new Set(['atleta','seguidores','perfil','publicacoes','publicacao','publicar','editar-perfil','convidar','comentarios','feed','eventos']);
export function socialRoute(path:string){
 const route=path.split('/').filter(Boolean).join('/').replace(/[/]index$/,'');
 const root=route.split('/')[0]??'',group=GROUPS.has(root),person=PEOPLE.has(root);
 if(!group&&!person)return null;
 return {route,label:group?'Grupo':root==='perfil'?'Perfil':'Comunidade',accent:group?'#9ce5b9':'#8fc5dc',chat:false,live:false,tabbed:route==='perfil',social:true};
}
