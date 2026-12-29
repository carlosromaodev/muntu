/** Central geometry contract: actual tab-wrapped routes already reserve the system inset.
 * Keep canonical names in sync with the generated route wrappers (checked by tests). */
export function canonicalRoute(path:string){
 return path.split('?')[0]!.split('/').filter(s=>s&&!s.startsWith('(')).join('/').replace(/[/]index$/,'');
}
const WRAPPED=new Set<string>(["actividade", "atleta", "avisos", "calendario", "cartao", "carteira", "comentarios", "competir", "comunidade", "conquistas", "convidar", "corrida-grupo-chegada", "definicoes", "desafios/abertos", "dispositivos", "eventos", "evolucao", "feed", "foge/rankings", "grupo", "grupos-de", "grupos-explorar", "gvg", "gvg/admin", "gvg/conversas", "gvg/liga", "gvg/resultados", "inicio", "marca", "mensagens", "metodos", "meu-lugar", "notificacoes", "nova-corrida", "parceiro", "parceiros", "patrocinado", "percursos", "perfil", "pontos-historico", "privacidade", "publicacoes", "rankings", "recompensas", "recompensas/catalogo", "recuperacao", "revisao", "segmento", "seguidores", "shadow", "shadow/resultado", "sincronizar", "temporizadores", "territorio", "territorio/classificacao", "territorio/conquistado", "territorio/cor", "territorio/disputa", "territorio/historico", "territorio/meu", "territorio/regras", "treinar"]);
export const isWrappedTabRoute=(path:string)=>WRAPPED.has(canonicalRoute(path));
export const isStandaloneRoute=(path:string)=>{
 const route=canonicalRoute(path);
 return route===''||route==='index'||route==='boas-vindas'||route==='termos'||route==='+not-found'||route==='_layout'||route==='inicio'||route==='competir'||route==='comunidade'||route==='treinar'||route.startsWith('conta/');
};
