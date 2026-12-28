/** Route families sharing the competition command surface. Active timers,
 * monitoring and chat retain their specialized controls, never get exit shortcuts. */
const FAMILIES:Record<string,{label:string;accent:string}> = {
 desafio:{label:'Desafios',accent:'#ec9a55'},desafios:{label:'Desafios',accent:'#ec9a55'},
 'despique-vivo':{label:'Revezamento',accent:'#8fc5dc'},foge:{label:'Foge!',accent:'#f4a879'},
 gvg:{label:'Grupo vs Grupo',accent:'#9ce5b9'},race:{label:'Race',accent:'#8fc5dc'},
 shadow:{label:'Sombra',accent:'#c8a9df'},sombra:{label:'Sombra',accent:'#c8a9df'},
 territorio:{label:'Território',accent:'#edaa69'},marca:{label:'Marcas',accent:'#f7dfa1'},
 patrocinado:{label:'Marcas',accent:'#f7dfa1'},rankings:{label:'Rankings',accent:'#f7dfa1'},
 'meu-lugar':{label:'Rankings',accent:'#f7dfa1'},organizar:{label:'Organizar',accent:'#edaa69'},
 sala:{label:'Sala de competição',accent:'#ec9a55'},'sala-convidar':{label:'Convites',accent:'#ec9a55'},
 convite:{label:'Convites',accent:'#ec9a55'},chase:{label:'Perseguição',accent:'#f4a879'},
 estafeta:{label:'Revezamento',accent:'#8fc5dc'},
};
const LIVE=new Set(['desafio/ao-vivo','desafio/espectador','despique-vivo/corredor','despique-vivo/proximo','despique-vivo/espectador','foge/ao-vivo','foge/captura','gvg/piloto','gvg/copiloto','gvg/fiscal','gvg/monitor','gvg/espectador','race/ao-vivo','shadow/ao-vivo','territorio/fechar','organizar/ao-vivo']);
const CHAT=new Set(['foge/canal','gvg/conversas']);
const TABBED=new Set(['desafios/abertos','shadow','shadow/resultado','foge/rankings','territorio','territorio/regras','territorio/conquistado','territorio/disputa','territorio/classificacao','territorio/meu','territorio/cor','territorio/historico','gvg','gvg/admin','gvg/resultados','gvg/liga','gvg/conversas','patrocinado','marca','rankings','meu-lugar']);
export function competitionRoute(path:string){
 const route=path.split('/').filter(Boolean).join('/').replace(/[/]index$/,'');
 const info=FAMILIES[route.split('/')[0]??''];
 return info?{...info,route,live:LIVE.has(route),chat:CHAT.has(route),tabbed:TABBED.has(route)}:null;
}
