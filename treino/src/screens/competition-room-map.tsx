import React from 'react';
import {GameCreationMap,zoneRing} from './game-creation-map';
import {C} from '../theme';
import {LUANDA,toLL,type LL} from '../lib/geo';
import type {Room} from '../lib/rooms';
import type {RealMapProps} from '../realmap.types';
/** Preserve the same map and island family for invitations, readiness and
 * details. Only declared race start/course/zone appears: never private runners. */
export function roomMap(room?:Room|null):RealMapProps{
 const d=room?.dados??{},valid=(p:unknown):p is number[]=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
 const route=Array.isArray(d.percurso)?d.percurso.filter(valid).map(toLL):Array.isArray(d.rota?.pontos)?d.rota.pontos.filter(valid).map(toLL):[];
 const loc=d.local,c:LL=valid(d.centro)?toLL(d.centro):valid(d.partida)?toLL(d.partida):route[0]??(loc&&Number.isFinite(loc.lat)&&Number.isFinite(loc.lng)?{latitude:loc.lat,longitude:loc.lng}:LUANDA);
 const radius=Number(d.raioM??d.raio??0);
 const foge=room?.tipo==='foge'||d.jogo==='foge';
 return {center:c,start:route[0]??(valid(d.partida)||valid(d.centro)||loc&&Number.isFinite(loc.lat)?c:null),route:route.length?route:undefined,fit:route.length>1?route:undefined,routes:foge&&radius>0&&radius<100000?[{coords:zoneRing(c,radius),color:C.accent}]:undefined};
}
export function CompetitionRoomMap({room,map,title,eyebrow,back=true,footer,children}:{room?:Room|null;map?:RealMapProps;title?:string;eyebrow?:string;back?:boolean|(()=>void);footer?:React.ReactNode;children:React.ReactNode}){
 return <GameCreationMap title={title} eyebrow={eyebrow} back={back} footer={footer} map={{...roomMap(room),...map}}>{children}</GameCreationMap>;
}
