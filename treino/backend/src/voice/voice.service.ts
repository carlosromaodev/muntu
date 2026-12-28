import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Clock, luandaDate } from '../common/clock.js';
import { DomainError } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { DATABASE, one, rows, type Database } from '../db/database.js';
import { CATALOG, RANGE, type Vars } from './catalog.js';
import { asLang, LANGS, VOICE_PROVIDERS, type Lang, type VoiceProvider } from './providers.js';
import { CLIP_STORE, type ClipStore } from './store.js';

/** O que a app pede: a chave da frase, a variante (opcional) e os valores. */
export type Fala = { chave: string; v?: number; vars?: Record<string, number | string> };
/** O que recebe: o texto (para a voz do telemóvel, se não houver áudio) e o endereço do áudio. */
export type Falado = { chave: string; v: number; texto: string; audio: string | null; id: string | null };

type Person = { name: string; voice_name: string | null; sex: 'f' | 'm' | null };

const firstName = (p: Person | undefined) => ((p?.voice_name || p?.name || '').trim().split(/\s+/)[0] ?? '').slice(0, 30);
/** Sem nome, "Terminaste, !" fica "Terminaste!". */
const tidy = (t: string) => t.replace(/\s*,\s*(?=[!.?])/g, '').replace(/\s{2,}/g, ' ').trim();

/**
 * Voz do MUNTU RUN. Monta o texto a partir do catálogo, procura o áudio na cache e só chama
 * um provedor quando esse texto (nessa voz, língua e expressão) nunca foi gerado.
 */
@Injectable()
export class VoiceService {
  private readonly inflight = new Map<string, Promise<boolean>>();
  private ready: Promise<unknown> | null = null;
  /** Prepara os provedores (ex.: escolher a voz de Angola) uma vez, antes do primeiro áudio. */
  private init() {
    return (this.ready ??= Promise.all(
      this.providers.map((p) =>
        p.init?.().then(
          (m) => m && console.log(`[voz] ${p.id}: ${m}`),
          (e) => console.warn(`[voz] ${p.id}: ${(e as Error).message}`),
        ),
      ),
    ));
  }
  onApplicationBootstrap() {
    void this.init();
  }

  constructor(
    @Inject(DATABASE) private readonly database: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(VOICE_PROVIDERS) private readonly providers: VoiceProvider[],
    @Inject(CLIP_STORE) private readonly store: ClipStore,
    private readonly clock: Clock,
  ) {}

  status() {
    return { provedores: this.providers.map((p) => p.id), reserva: this.env.VOICE_PROVIDERS.includes('device') ? 'device' : null, linguas: LANGS, frases: Object.keys(CATALOG) };
  }

  /** Monta o texto de uma frase (sem gerar nada). */
  render(lang: Lang, f: Fala, me: Person | undefined, other?: Person) {
    const e = CATALOG[f.chave];
    if (!e) throw new DomainError('VOZ_DESCONHECIDA', `Não há frase "${f.chave}".`, 400);
    const v: Vars = { nome: firstName(me), sexo: me?.sex ?? null, outro: firstName(other), outroSexo: other?.sex ?? null, n: 0, total: 1, km: 0, seg: 0, min: 1, s: 0, pos: 1, m: 0 };
    for (const name of e.vars ?? []) {
      const raw = f.vars?.[name];
      if (name === 'atleta') continue;
      const [lo, hi] = RANGE[name];
      const n = Number(raw);
      if (!Number.isFinite(n) || n < lo || n > hi) throw new DomainError('DADOS_INVALIDOS', `O valor "${name}" de "${f.chave}" está fora do intervalo.`, 400);
      v[name] = n;
    }
    e.norm?.(v);
    if (!e.norm) for (const k of ['n', 'total', 'pos', 'min', 's', 'm', 'seg'] as const) v[k] = Math.round(v[k]);
    const variants = e.t[lang];
    const i = Math.abs(Math.trunc(f.v ?? 0)) % variants.length;
    const personal = !!e.pessoal && !!v.nome;
    return { text: tidy(variants[i]!(v)), style: e.estilo, personal, v: i };
  }

  private key(p: VoiceProvider, lang: Lang, style: string, text: string) {
    const d = p.describe(lang);
    return createHash('sha256').update([p.id, d.voice, d.model, lang, style, text].join('\u0000')).digest('hex').slice(0, 32);
  }

  /** Várias frases de uma vez (a app pede o pacote de uma actividade antes de começar). */
  async speak(userId: string, langIn: string, falas: Fala[]): Promise<{ lingua: Lang; falas: Falado[] }> {
    const lang = asLang(this.env.VOICE_LANGUAGE === 'device' ? langIn : this.env.VOICE_LANGUAGE);
    const db = this.database.db;
    const me = await one<Person>(db, sql`SELECT name, voice_name, sex FROM users WHERE id = ${userId}`);
    const ids = [...new Set(falas.map((f) => f.vars?.atleta).filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)))];
    const others = new Map<string, Person>();
    if (ids.length) {
      const list = await rows<Person & { id: string }>(db, sql`SELECT id, name, voice_name, sex FROM users WHERE id IN (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})`);
      for (const o of list) others.set(o.id, o);
    }
    const rendered = falas.map((f) => ({ f, ...this.render(lang, f, me, others.get(String(f.vars?.atleta ?? ''))) }));

    // Quota do dia, contada uma vez por pedido.
    const today = luandaDate(this.clock.now());
    const used = await one<{ total: number; personal: number }>(db, sql`
      SELECT count(*)::int AS total, count(*) FILTER (WHERE personal)::int AS personal
      FROM voice_clips WHERE created_by = ${userId} AND day = ${today}`);
    const budget = { total: this.env.VOICE_DAILY_TOTAL - (used?.total ?? 0), personal: this.env.VOICE_DAILY_PERSONAL - (used?.personal ?? 0) };

    const out: Falado[] = new Array(rendered.length);
    let next = 0;
    const worker = async () => {
      while (next < rendered.length) {
        const i = next++;
        const r = rendered[i]!;
        const id = await this.ensure(userId, lang, r.text, r.style, r.personal, budget, today);
        out[i] = { chave: r.f.chave, v: r.v, texto: r.text, id, audio: id ? `/voz/audio/${id}.mp3` : null };
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, rendered.length) }, worker));
    return { lingua: lang, falas: out };
  }

  /** Devolve o id do áudio (gera-o se ainda não existir) ou null se não houver provedor ou quota. */
  private async ensure(userId: string, lang: Lang, text: string, style: string, personal: boolean, budget: { total: number; personal: number }, today: string): Promise<string | null> {
    await this.init();
    for (const p of this.providers) {
      const hash = this.key(p, lang, style, text);
      const have = await one(this.database.db, sql`SELECT 1 FROM voice_clips WHERE hash = ${hash}`);
      if (have && (await this.store.get(hash))) return hash;
      const pending = this.inflight.get(hash);
      if (pending) {
        if (await pending) return hash;
        continue;
      }
      if (budget.total <= 0 || (personal && budget.personal <= 0)) return null;
      budget.total--;
      if (personal) budget.personal--;
      const job = (async () => {
        try {
          const s = await p.synthesize({ text, lang, style: style as never });
          await this.store.put(hash, s.audio);
          const d = p.describe(lang);
          await this.database.db.execute(sql`
            INSERT INTO voice_clips (hash, provider, voice, model, lang, style, text, personal, bytes, created_by, day)
            VALUES (${hash}, ${p.id}, ${d.voice}, ${d.model}, ${lang}, ${style}, ${text}, ${personal}, ${s.audio.length}, ${userId}, ${today})
            ON CONFLICT (hash) DO NOTHING`);
          return true;
        } catch (e) {
          console.warn(`[voz] ${p.id} falhou: ${(e as Error).message}`);
          return false;
        } finally {
          this.inflight.delete(hash);
        }
      })();
      this.inflight.set(hash, job);
      if (await job) return hash;
    }
    return null;
  }

  audio(hash: string) {
    return this.store.get(hash);
  }

  async spokenName(userId: string) {
    const u = await one<Person>(this.database.db, sql`SELECT name, voice_name, sex FROM users WHERE id = ${userId}`);
    return { nome: u?.name ?? '', nomeFalado: u?.voice_name ?? null };
  }
  async setSpokenName(userId: string, name: string | null) {
    const v = name ? name.trim().slice(0, 40) : null;
    await this.database.db.execute(sql`UPDATE users SET voice_name = ${v || null} WHERE id = ${userId}`);
    return this.spokenName(userId);
  }

  /** Pré-geração (tools): frases fixas e com números nos intervalos mais comuns, para todas as línguas. */
  static commonFalas(): Fala[] {
    const out: Fala[] = [];
    for (const [chave, e] of Object.entries(CATALOG)) {
      if (e.pessoal) continue;
      const nv = Math.max(...Object.values(e.t).map((x) => x.length));
      const add = (vars?: Fala['vars']) => {
        for (let v = 0; v < nv; v++) out.push({ chave, v, vars });
      };
      const vs = e.vars ?? [];
      if (!vs.length) add();
      else if (chave === 'km') for (let n = 1; n <= 42; n++) add({ n });
      else if (chave === 'ritmo') for (let min = 3; min <= 12; min++) for (let s = 0; s < 60; s += 5) add({ min, s });
      else if (chave.startsWith('sombra')) for (const seg of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120]) add({ seg });
      else if (chave.startsWith('race-') && vs.includes('pos')) for (let pos = 1; pos <= 20; pos++) add({ pos });
      else if (chave === 'terr-perto') for (let m = 10; m <= 100; m += 10) add({ m });
      else if (chave === 'ronda') for (const total of [4, 5, 6, 8, 10, 12]) for (let n = 1; n <= total; n++) add({ n, total });
    }
    return out;
  }
}
