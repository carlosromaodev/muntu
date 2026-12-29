import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { run } from '../db/running.js';
import { Clock } from '../common/clock.js';
import { DomainError, forbidden, notFound } from '../common/errors.js';
import { uuidv7 } from '../common/ids.js';
import { ENV, type Env } from '../config/env.js';
import { NotifyService } from '../core/notify.service.js';
import { DATABASE, one, rows, type Database } from '../db/database.js';
import { blockedBetween } from '../moderation/moderation.service.js';
import { canSee, relation } from '../profile/people.js';

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
const MIME: Record<string, string> = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v, k]));
const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

type PostRow = { group_id: string | null; id: string; user_id: string; name: string; color: string; photo: string | null; kind: string; caption: string; media: { url: string; tipo: string; duracaoS?: number }[]; activity_id: string | null; overlay: boolean; hide_ends: boolean; visibility: string; created_at: string; claps: number; clapped: boolean; comments: number; distance_m: number | null; moving_s: number | null; act_start: string | null; pr: boolean };

/**
 * Publicações do perfil (PF2, PF9, PF10): fotos, vídeos (com o mapa e o ritmo da corrida por cima)
 * ou só a corrida. Os ficheiros ficam em MEDIA_DIR e servem-se por /v1/media/<ficheiro>.
 */
@Injectable()
export class PostsService {
  private readonly dir: string;
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) env: Env,
    private readonly clock: Clock,
    private readonly notify: NotifyService,
  ) {
    this.dir = resolve(env.MEDIA_DIR);
    mkdirSync(this.dir, { recursive: true });
  }

  private get db() {
    return this.database.db;
  }

  /** Recebe a foto ou o vídeo em data URL (a app reduz antes de enviar) e devolve o endereço. */
  async upload(userId: string, dataUrl: string) {
    const m = dataUrl.match(/^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i);
    const ext = m ? TYPES[m[1]!.toLowerCase()] : undefined;
    if (!m || !ext) throw new DomainError('FICHEIRO_INVALIDO', 'Envia uma foto (JPEG, PNG, WebP) ou um vídeo (MP4, MOV).');
    const buf = Buffer.from(m[2]!, 'base64');
    if (buf.length > 12 * 1_048_576) throw new DomainError('FICHEIRO_GRANDE', 'O ficheiro tem mais de 12 MB.');
    const name = `${createHash('sha256').update(buf).digest('hex').slice(0, 32)}.${ext}`;
    await writeFile(join(this.dir, name), buf);
    return { url: `/v1/media/${name}`, tipo: ext === 'mp4' || ext === 'mov' ? 'video' : 'foto', bytes: buf.length, por: userId };
  }

  async file(name: string) {
    if (!/^[0-9a-f]{32}\.(jpg|png|webp|mp4|mov)$/.test(name)) throw notFound('Ficheiro');
    try {
      return { body: await readFile(join(this.dir, name)), type: MIME[name.split('.')[1]!]! };
    } catch {
      throw notFound('Ficheiro');
    }
  }

  async create(userId: string, b: { tipo: 'foto' | 'video' | 'corrida' | 'texto'; legenda: string; media: { url: string; tipo: 'foto' | 'video'; duracaoS?: number }[]; actividadeId?: string; grupoId?:string; sobreposicao: boolean; esconderPontas: boolean; visibilidade: 'todos' | 'seguidores' | 'amigos' }) {
    if(b.grupoId)await this.requireGroup(userId,b.grupoId);
    if ((b.tipo === 'foto' || b.tipo === 'video') && !b.media.some(m=>m.tipo===b.tipo)) throw new DomainError('PEDIDO_INVALIDO', 'Escolhe uma foto ou um vídeo compatível.');
    if (b.tipo === 'texto' && (!b.legenda.trim() || b.media.length)) throw new DomainError('PEDIDO_INVALIDO', 'Escreve o texto da publicação, sem anexos.');
    if (b.tipo === 'corrida' && !b.actividadeId) throw new DomainError('PEDIDO_INVALIDO', 'Escolhe a corrida.');
    if (b.media.some((x) => !/^\/v1\/media\/[0-9a-f]{32}\.(jpg|png|webp|mp4|mov)$/.test(x.url))) throw new DomainError('PEDIDO_INVALIDO', 'Ficheiro inválido.');
    if (b.actividadeId) {
      const a = await one<{ user_id: string }>(this.db, sql`SELECT user_id FROM ${run.activities} activities WHERE id = ${b.actividadeId}`);
      if (!a || a.user_id !== userId) throw notFound('Actividade');
    }
    const id = uuidv7(this.clock.now().getTime());
    await this.db.execute(sql`
      INSERT INTO posts (id, user_id, kind, caption, media, activity_id, overlay, hide_ends, visibility, created_at, group_id)
      VALUES (${id}, ${userId}, ${b.tipo}, ${b.legenda}, ${JSON.stringify(b.media)}::jsonb, ${b.actividadeId ?? null}, ${b.sobreposicao}, ${b.esconderPontas}, ${b.grupoId?'todos':b.visibilidade}, ${this.clock.now().toISOString()}, ${b.grupoId??null})`);
    return this.get(userId, id);
  }

  private query(viewerId: string, where: ReturnType<typeof sql>) {
    return rows<PostRow>(this.db, sql`
      SELECT p.*, u.name, u.color, u.photo,
        (SELECT count(*)::int FROM post_claps c WHERE c.post_id = p.id) AS claps,
        EXISTS (SELECT 1 FROM post_claps c WHERE c.post_id = p.id AND c.user_id = ${viewerId}) AS clapped,
        (SELECT count(*)::int FROM messages m WHERE m.conv = 'pub:' || p.id AND NOT m.hidden) AS comments,
        a.distance_m, a.moving_s, a.started_at AS act_start,
        EXISTS (SELECT 1 FROM ${run.records} r WHERE r.activity_id = p.activity_id AND r.official) AS pr
      FROM ${run.posts} p JOIN users u ON u.id = p.user_id LEFT JOIN ${run.activities} a ON a.id = p.activity_id
      WHERE ${where} ORDER BY p.created_at DESC LIMIT 60`);
  }

  private view(p: PostRow, viewerId: string) {
    return {
      id: p.id,
      atletaId: p.user_id,
      nome: p.name,
      cor: p.color,
      foto: p.photo,
      tipo: p.kind,
      legenda: p.caption,
      media: p.media,
      actividade: p.activity_id ? { id: p.activity_id, distanciaM: p.distance_m, tempoS: p.moving_s, ritmoSKm: p.distance_m ? Math.round((p.moving_s ?? 0) / (p.distance_m / 1000)) : null, inicio: iso(p.act_start), recorde: p.pr } : null,
      sobreposicao: p.overlay,
      esconderPontas: p.hide_ends,
      grupoId:p.group_id,
      visibilidade: p.group_id?'grupo':p.visibility,
      em: iso(p.created_at),
      aplausos: { total: p.claps, meu: p.clapped },
      comentarios: p.comments,
      eu: p.user_id === viewerId,
    };
  }

  /** PF2 · Publicações de um atleta (só as que a pessoa deixa ver). */
  async list(viewerId: string, athleteId: string, tipo?: string) {
    if (viewerId !== athleteId && (await blockedBetween(this.db, viewerId, athleteId))) return [];
    const rel = await relation(this.db, viewerId, athleteId);
    const list = await this.query(viewerId, sql`p.user_id = ${athleteId} AND p.group_id IS NULL AND (${tipo ?? null}::text IS NULL OR p.kind = ${tipo ?? null})`);
    return list.filter((p) => canSee(rel, p.visibility)).map((p) => this.view(p, viewerId));
  }

  private async requireGroup(userId:string,groupId:string){
    if(!await one(this.db,sql`SELECT 1 FROM ${run.members} members WHERE group_id=${groupId} AND user_id=${userId} AND status='activo'`))throw forbidden('Só os membros activos desta comunidade podem ver e publicar.');
  }

  async groupList(viewerId:string, groupId:string){
    await this.requireGroup(viewerId,groupId);
    const list=await this.query(viewerId,sql`p.group_id=${groupId} AND u.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id=${viewerId} AND b.other_id=p.user_id) OR (b.other_id=${viewerId} AND b.user_id=p.user_id AND b.kind='bloqueio'))`);
    return list.map(p=>this.view(p,viewerId));
  }

  async get(viewerId: string, id: string) {
    const p = (await this.query(viewerId, sql`p.id = ${id}`))[0];
    if (!p) throw notFound('Publicação');
    if(p.group_id)await this.requireGroup(viewerId,p.group_id);
    if (p.user_id !== viewerId && ((await blockedBetween(this.db, viewerId, p.user_id)) || !canSee(await relation(this.db, viewerId, p.user_id), p.visibility))) throw forbidden('Esta publicação não é pública.');
    return this.view(p, viewerId);
  }

  async remove(userId: string, id: string) {
    const p = await one<{ user_id: string }>(this.db, sql`SELECT user_id FROM ${run.posts} posts WHERE id = ${id}`);
    if (!p) throw notFound('Publicação');
    if (p.user_id !== userId) throw forbidden();
    await this.db.execute(sql`DELETE FROM posts WHERE id = ${id}`);
    return { ok: true };
  }

  async clap(userId: string, id: string, on: boolean) {
    const p = await this.get(userId, id);
    if (on) {
      const r = await this.db.execute(sql`INSERT INTO post_claps (post_id, user_id) VALUES (${id}, ${userId}) ON CONFLICT DO NOTHING RETURNING post_id`);
      if ((Array.isArray(r) ? r.length : (r as { rows: unknown[] }).rows.length) && p.atletaId !== userId) {
        const me = await one<{ name: string }>(this.db, sql`SELECT name FROM users WHERE id = ${userId}`);
        await this.notify.send(this.db, p.atletaId, { kind: 'aplauso', actorId: userId, title: `${me?.name} aplaudiu a tua publicação`, link: `/publicacao?id=${id}` });
      }
    } else await this.db.execute(sql`DELETE FROM post_claps WHERE post_id = ${id} AND user_id = ${userId}`);
    return (await this.get(userId, id)).aplausos;
  }
}
