import { GRAFITE, LARANJA, MAP_ATTRIBUTION, PAPEL, mapStyle } from './style';

/** Versão do MapLibre GL JS carregada pela página do mapa (CDN, com reserva). */
const MAPLIBRE = '4.7.1';
const CDNS = [`https://unpkg.com/maplibre-gl@${MAPLIBRE}/dist`, `https://cdn.jsdelivr.net/npm/maplibre-gl@${MAPLIBRE}/dist`];

export type LngLat = [number, number];
export type MapState = {
  dark: boolean;
  bottomPadding?: number;
  territory: unknown | null;
  routes: { coords: LngLat[]; cor: string }[];
  route: LngLat[];
  start: LngLat | null;
  me: LngLat | null;
};
export type MapInit = { center: LngLat; zoom: number; interactive: boolean; dark: boolean; territoryLabels?: boolean; positionDot?: boolean; fit: LngLat[] | null };
export type MapMsg = { t: 'state'; s: MapState } | { t: 'follow'; p: LngLat } | { t: 'fit'; pts: LngLat[] };
export type MapOut = { t: 'ready' } | { t: 'region'; lat: number; lng: number } | { t: 'erro'; m: string };

/**
 * Página HTML com o mapa (MapLibre + OpenFreeMap, sem chave). O telemóvel abre-a numa WebView
 * e o navegador num iframe; a app fala com ela por mensagens (window.muntu(msg)).
 */
export function mapPage(init: MapInit): string {
  const styles = { claro: mapStyle(false, init.territoryLabels), escuro: mapStyle(true, init.territoryLabels) };
  const cfg = JSON.stringify({ init, styles, cores: { laranja: LARANJA, papel: PAPEL, grafite: GRAFITE } });
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="${CDNS[0]}/maplibre-gl.css" onerror="this.href='${CDNS[1]}/maplibre-gl.css'">
<style>
html,body,#m{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${init.dark ? '#2a2926' : '#ebe6d6'};-webkit-tap-highlight-color:transparent}
.q{box-sizing:border-box;transition:background-color .38s,border-color .38s}
body.dark,body.dark #m{background:#2a2926}
@media(prefers-reduced-motion:reduce){.q{transition:none}}
.attr{position:absolute;right:4px;bottom:2px;font:9px -apple-system,Roboto,sans-serif;padding:0 4px;color:#6b675f;background:#fbfaf7cc;pointer-events:none}
.dark .attr{color:#b5b0a5;background:#1d1c1acc}
.maplibregl-ctrl-attrib{display:none}
</style></head><body><div id="m"></div><div class="attr">${MAP_ATTRIBUTION}</div>
<script>
var CFG=${cfg};
function out(m){var s=JSON.stringify(m);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else if(window.parent!==window)window.parent.postMessage({muntuMapa:1,m:m},'*');}
window.onerror=function(e){out({t:'erro',m:String(e)})};
function load(i){var s=document.createElement('script');s.src=${JSON.stringify(CDNS)}[i]+'/maplibre-gl.js';s.onload=start;s.onerror=function(){if(i<1)load(i+1);else out({t:'erro',m:'Sem ligação para carregar o mapa'})};document.head.appendChild(s);}
var map,ready=false,state=null,dark=CFG.init.dark,marks={},bottomPad=0;
function fc(f){return{type:'FeatureCollection',features:f}}
function line(c,p){return{type:'Feature',properties:p||{},geometry:{type:'LineString',coordinates:c}}}
function sq(k,p,fill,border,size){if(!p){if(marks[k]){marks[k].remove();delete marks[k]}return}
 if(!marks[k]){var e=document.createElement('div');e.className='q';marks[k]=new maplibregl.Marker({element:e}).setLngLat(p).addTo(map)}
 var el=marks[k].getElement();el.style.cssText='width:'+size+'px;height:'+size+'px;background:'+fill+';border:3px solid '+border+';box-sizing:border-box';if(k==='eu'&&CFG.init.positionDot){el.style.borderRadius='50%';el.style.boxShadow='0 0 0 8px rgba(200,100,12,.22),0 2px 5px rgba(29,28,26,.20)';}marks[k].setLngLat(p)}
function apply(){if(!ready||!state)return;var s=state;
 if(s.dark!==dark){dark=s.dark;document.body.className=dark?'dark':'';var target=CFG.styles[dark?'escuro':'claro'];var duration=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:420;
  target.layers.forEach(function(layer){Object.keys(layer.paint||{}).forEach(function(key){var value=layer.paint[key];if(/-color$/.test(key)&&typeof value==='string'&&map.getPaintProperty(layer.id,key)!==value){map.setPaintProperty(layer.id,key+'-transition',{duration:duration,delay:0});map.setPaintProperty(layer.id,key,value)}})});}

 var pad=Math.max(0,Math.min(s.bottomPadding||0,map.getContainer().clientHeight*.65));if(pad!==bottomPad){bottomPad=pad;map.easeTo({center:map.getCenter(),padding:{top:0,right:0,bottom:pad,left:0},duration:420})}
 map.getSource('territorio').setData(s.territory||fc([]));
 map.getSource('rotas').setData(fc((s.routes||[]).filter(function(r){return r.coords.length>1}).map(function(r){return line(r.coords,{cor:r.cor})})));
 map.getSource('percurso').setData(fc(s.route&&s.route.length>1?[line(s.route)]:[]));
 var C=CFG.cores;sq('inicio',s.start,dark?C.grafite:C.papel,dark?C.papel:C.grafite,14);sq('eu',s.me,C.laranja,C.papel,18);}
function fit(pts){if(!pts||pts.length<2)return;var b=new maplibregl.LngLatBounds(pts[0],pts[0]);pts.forEach(function(p){b.extend(p)});map.fitBounds(b,{padding:30,duration:0,maxZoom:17})}
window.muntu=function(m){if(typeof m==='string')m=JSON.parse(m);
 if(m.t==='state'){state=m.s;apply()}
 else if(!ready){return}
 else if(m.t==='follow'){map.easeTo({center:m.p,zoom:Math.max(map.getZoom(),16),padding:{top:0,right:0,bottom:bottomPad,left:0},duration:600})}
 else if(m.t==='fit'){fit(m.pts)}};
window.addEventListener('message',function(e){if(e.data&&e.data.muntuMapa===2)window.muntu(e.data.m)});
document.addEventListener('message',function(e){window.muntu(e.data)});
function start(){var I=CFG.init;document.body.className=dark?'dark':'';
 map=new maplibregl.Map({container:'m',style:CFG.styles[dark?'escuro':'claro'],center:I.center,zoom:I.zoom,interactive:I.interactive,attributionControl:false,dragRotate:false,pitchWithRotate:false,touchPitch:false,fadeDuration:0});
 if(map.touchZoomRotate)map.touchZoomRotate.disableRotation();
 var go=function(){if(ready)return;ready=true;if(I.fit)fit(I.fit);apply();out({t:'ready'})};
 map.once('style.load',go);map.once('load',go);
 map.on('moveend',function(e){if(e.originalEvent){var c=map.getCenter();out({t:'region',lat:c.lat,lng:c.lng})}});}
load(0);
</script></body></html>`;
}
