import { Body, Controller, Get, Inject, Injectable, Param, Post, HttpCode } from '@nestjs/common';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { Ctx, type AuthCtx } from '../auth/context.js';
import { parse, uuid } from '../common/zod.js';
import { Clock } from '../common/clock.js';
import { forbidden, notFound, conflict } from '../common/errors.js';
import { DATABASE, one, rows, type Database, type Exec } from '../db/database.js';
import { NotifyService } from '../core/notify.service.js';
import { getUser, privacyOf, relation, type Privacy } from '../profile/people.js';
import { blockedBetween } from '../moderation/moderation.service.js';

type Membership = {user_id:string; status:string; sharing:boolean; name:string; color:string; photo:string|null; privacy:Partial<Privacy>};
type Session = {id:string; owner_id:string; expires_at:string; closed_at:string|null};
@Injectable()
export class MapRunService {
 constructor(@Inject(DATABASE) private readonly database:Database, private readonly clock:Clock, private readonly notify:NotifyService){}
 private get db(){return this.database.db;}
 // No GPS coordinates are persisted in PostgreSQL. The preview uses only the last fresh position in memory.
 private readonly points=new Map<string,{latitude:number;longitude:number;at:number}>();
 private pointKey(id:string,user:string){return id+":"+user;}
 private prune(){const now=this.clock.now().getTime();for(const [k,p] of this.points)if(now-p.at>20000)this.points.delete(k);}
 private now(){return this.clock.now().toISOString();}
 private async allowed(ex:Exec,a:string,b:string){return a===b||((await relation(ex,a,b)).friends && !await blockedBetween(ex,a,b));}
 private async access(ex:Exec,userId:string,id:string){
   const r=await one<Session>(ex,sql`SELECT r.* FROM map_runs r JOIN map_run_members m ON m.run_id=r.id WHERE r.id=${id} AND m.user_id=${userId} AND m.status IN ('convidado','aceite') AND r.closed_at IS NULL AND r.expires_at > ${this.now()}`);
   if(!r || !await this.allowed(ex,userId,r.owner_id)) throw notFound('Sessão de corrida');
   return r;
 }
 async friends(userId:string){
   const people=await rows<{id:string;nome:string;cor:string;foto:string|null}>(this.db,sql`SELECT u.id,u.name AS nome,u.color AS cor,u.photo AS foto FROM users u JOIN follows a ON a.followee_id=u.id AND a.follower_id=${userId} JOIN follows b ON b.follower_id=u.id AND b.followee_id=${userId} WHERE u.deleted_at IS NULL AND u.id<>${userId} ORDER BY u.name LIMIT 100`);
   const out=[];for(const p of people)if(!await blockedBetween(this.db,userId,p.id))out.push(p);return out;
 }
 async list(userId:string){
   const data=await rows<{id:string;owner_id:string;status:string;nome:string;foto:string|null;cor:string}>(this.db,sql`SELECT r.id,r.owner_id,m.status,u.name AS nome,u.photo AS foto,u.color AS cor FROM map_runs r JOIN map_run_members m ON m.run_id=r.id JOIN users u ON u.id=r.owner_id WHERE m.user_id=${userId} AND m.status IN ('convidado','aceite') AND r.closed_at IS NULL AND r.expires_at>${this.now()} AND u.deleted_at IS NULL ORDER BY r.created_at DESC LIMIT 20`);
   const out=[];for(const r of data)if(await this.allowed(this.db,userId,r.owner_id))out.push({id:r.id,estado:r.status,dono:r.owner_id,nome:r.nome,foto:r.foto,cor:r.cor});return out;
 }
 async create(userId:string,b:{id:string;atletas:string[];partilhar:boolean}){
   const existing=await one<Session>(this.db,sql`SELECT * FROM map_runs WHERE id=${b.id}`);
   if(existing){if(existing.owner_id!==userId)throw forbidden();return this.get(userId,b.id);}
   const friends=[...new Set(b.atletas)].filter(id=>id!==userId);
   if(!friends.length)throw conflict('SEM_AMIGOS','Escolhe pelo menos um amigo.');
   for(const f of friends){const u=await getUser(this.db,f);if(u.deleted_at||!await this.allowed(this.db,userId,f))throw forbidden('Só amigos mútuos, não bloqueados, podem ser convidados.');}
   const me=await getUser(this.db,userId);
   if(b.partilhar&&!privacyOf(me).localizacaoAoVivo)throw forbidden('A partilha ao vivo está desligada na tua privacidade.');
   const now=this.now(),expires=new Date(this.clock.now().getTime()+6*3600000).toISOString();
   await this.database.tx(async tx=>{
     await tx.execute(sql`INSERT INTO map_runs(id,owner_id,created_at,expires_at) VALUES(${b.id},${userId},${now},${expires})`);
     await tx.execute(sql`INSERT INTO map_run_members(run_id,user_id,status,sharing) VALUES(${b.id},${userId},'aceite',${b.partilhar})`);
     for(const f of friends){
       await tx.execute(sql`INSERT INTO map_run_members(run_id,user_id,status) VALUES(${b.id},${f},'convidado')`);
       await this.notify.send(tx,f,{kind:'corrida_mapa',inAppOnly:true,actorId:userId,title:me.name+' convidou-te para correr',body:'Aceita para entrar no mesmo mapa. A localização só é partilhada com autorização.',link:'/inicio?grupo='+b.id});
     }
   });
   return this.get(userId,b.id);
 }
 async get(userId:string,id:string){
   const r=await this.access(this.db,userId,id);
   const all=await rows<Membership>(this.db,sql`SELECT m.*,u.name,u.color,u.photo,u.privacy FROM map_run_members m JOIN users u ON u.id=m.user_id WHERE m.run_id=${id} AND m.status IN ('aceite','convidado') AND u.deleted_at IS NULL ORDER BY (m.user_id=${r.owner_id}) DESC,u.name`);
   const me=all.find(m=>m.user_id===userId)!;
   const maySee=me.status==='aceite'&&me.sharing&&privacyOf(me).localizacaoAoVivo;
   this.prune();const people=[];
   for(const m of all){
     if(m.user_id!==userId && (!await this.allowed(this.db,userId,m.user_id)))continue;
     const sharing=m.status==='aceite'&&m.sharing&&privacyOf(m).localizacaoAoVivo;
     const position=this.points.get(this.pointKey(id,m.user_id));
     const fresh=sharing&&!!position;
     people.push({id:m.user_id,nome:m.name,cor:m.color,foto:m.photo,estado:m.status,partilha:m.user_id===userId?sharing:undefined,ligado:maySee&&fresh,eu:m.user_id===userId,posicao:maySee&&fresh&&position?{latitude:position.latitude,longitude:position.longitude}:null});
   }
   return {id,estado:me.status,dono:r.owner_id,partilha:maySee,expira:new Date(r.expires_at).toISOString(),membros:people};
 }
 async respond(userId:string,id:string,b:{aceitar:boolean;partilhar:boolean}){
   const r=await this.access(this.db,userId,id);
   if(r.owner_id===userId)throw forbidden();
   const me=await getUser(this.db,userId);
   if(b.aceitar&&b.partilhar&&!privacyOf(me).localizacaoAoVivo)throw forbidden('A partilha ao vivo está desligada na tua privacidade.');
   const updated=await one(this.db,sql`UPDATE map_run_members SET status=${b.aceitar?'aceite':'recusado'},sharing=${b.aceitar&&b.partilhar} WHERE run_id=${id} AND user_id=${userId} AND status='convidado' RETURNING user_id`);
   if(!updated)throw conflict('JA_RESPONDIDO','Este convite já foi respondido.');
   return b.aceitar?this.get(userId,id):{ok:true};
 }
 async share(userId:string,id:string,share:boolean){
   await this.access(this.db,userId,id);
   if(share&&!privacyOf(await getUser(this.db,userId)).localizacaoAoVivo)throw forbidden('A localização ao vivo está desligada na tua privacidade.');
   const updated=await one(this.db,sql`UPDATE map_run_members SET sharing=${share} WHERE run_id=${id} AND user_id=${userId} AND status='aceite' RETURNING user_id`);
   if(!updated)throw forbidden();
   this.points.delete(this.pointKey(id,userId));
   return this.get(userId,id);
 }
 async ping(userId:string,id:string,p:{latitude:number;longitude:number}){
   await this.access(this.db,userId,id);
   if(!privacyOf(await getUser(this.db,userId)).localizacaoAoVivo)throw forbidden('A localização ao vivo está desligada.');
   const updated=await one(this.db,sql`SELECT user_id FROM map_run_members WHERE run_id=${id} AND user_id=${userId} AND status='aceite' AND sharing`);
   if(!updated)throw forbidden('Autoriza a partilha nesta sessão.');
   this.prune();this.points.set(this.pointKey(id,userId),{...p,at:this.clock.now().getTime()});
   return this.get(userId,id);
 }
 async leave(userId:string,id:string){
   const r=await this.access(this.db,userId,id);
   await this.database.tx(async tx=>{
     if(r.owner_id===userId){
       await tx.execute(sql`UPDATE map_runs SET closed_at=${this.now()} WHERE id=${id}`);
       await tx.execute(sql`UPDATE map_run_members SET sharing=false WHERE run_id=${id}`);
     }else await tx.execute(sql`UPDATE map_run_members SET status='saiu',sharing=false WHERE run_id=${id} AND user_id=${userId}`);
   });
   if(r.owner_id===userId){for(const k of this.points.keys())if(k.startsWith(id+":"))this.points.delete(k);}
   else this.points.delete(this.pointKey(id,userId));
   return {ok:true};
 }
}
@Controller('corridas-mapa')
export class MapRunController {
 constructor(private readonly service:MapRunService){}
 @Get('amigos') friends(@Ctx() c:AuthCtx){return this.service.friends(c.userId);}
 @Get() list(@Ctx() c:AuthCtx){return this.service.list(c.userId);}
 @Post() create(@Ctx() c:AuthCtx,@Body() b:unknown){return this.service.create(c.userId,parse(z.object({id:uuid,atletas:z.array(uuid).min(1).max(5),partilhar:z.boolean()}),b));}
 @Get(':id') get(@Ctx() c:AuthCtx,@Param('id') id:string){return this.service.get(c.userId,parse(uuid,id));}
 @Post(':id/resposta') @HttpCode(200) respond(@Ctx() c:AuthCtx,@Param('id') id:string,@Body() b:unknown){return this.service.respond(c.userId,parse(uuid,id),parse(z.object({aceitar:z.boolean(),partilhar:z.boolean()}),b));}
 @Post(':id/partilha') @HttpCode(200) share(@Ctx() c:AuthCtx,@Param('id') id:string,@Body() b:unknown){return this.service.share(c.userId,parse(uuid,id),parse(z.object({partilhar:z.boolean()}),b).partilhar);}
 @Post(':id/posicao') @HttpCode(200) ping(@Ctx() c:AuthCtx,@Param('id') id:string,@Body() b:unknown){return this.service.ping(c.userId,parse(uuid,id),parse(z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}),b));}
 @Post(':id/sair') @HttpCode(200) leave(@Ctx() c:AuthCtx,@Param('id') id:string){return this.service.leave(c.userId,parse(uuid,id));}
}
