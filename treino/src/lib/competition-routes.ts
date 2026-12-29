import {canonicalRoute,isWrappedTabRoute} from './route-presentation';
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
 'corrida-grupo':{label:'Corrida de grupo',accent:'#9ce5b9'},'corrida-grupo-ao-vivo':{label:'Corrida de grupo',accent:'#9ce5b9'},'corrida-grupo-chegada':{label:'Corrida de grupo',accent:'#9ce5b9'},
 'nova-corrida':{label:'Corridas',accent:'#ec9a55'},correr:{label:'Corrida ao vivo',accent:'#ec9a55'},
 percurso:{label:'Percursos',accent:'#ec9a55'},percursos:{label:'Percursos',accent:'#ec9a55'},perto:{label:'Percursos',accent:'#ec9a55'},segmento:{label:'Percursos',accent:'#ec9a55'},
 'desenhar-corrida':{label:'Organizar',accent:'#edaa69'},temporizador:{label:'Temporizador',accent:'#8fc5dc'},
 parceiro:{label:'Marcas',accent:'#f7dfa1'},parceiros:{label:'Marcas',accent:'#f7dfa1'},
 'sala-chat':{label:'Sala de competição',accent:'#ec9a55'},

};
const LIVE=new Set(['correr','temporizador','corrida-grupo-ao-vivo','desafio/ao-vivo','desafio/espectador','despique-vivo/corredor','despique-vivo/proximo','despique-vivo/espectador','foge/ao-vivo','foge/captura','gvg/piloto','gvg/copiloto','gvg/fiscal','gvg/monitor','gvg/espectador','race/ao-vivo','shadow/ao-vivo','territorio/fechar','organizar/ao-vivo']);
const CHAT=new Set(['sala-chat','foge/canal','gvg/conversas']);
export function competitionRoute(path:string){
 const route=canonicalRoute(path);
 const info=FAMILIES[route.split('/')[0]??''];
 return info?{...info,route,live:LIVE.has(route),chat:CHAT.has(route),tabbed:isWrappedTabRoute(path)}:null;
}
