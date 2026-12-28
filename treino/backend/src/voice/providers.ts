import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Env } from '../config/env.js';

/** Línguas com voz. As outras caem em pt. */
export const LANGS = ['pt', 'en', 'fr', 'es'] as const;
export type Lang = (typeof LANGS)[number];
export const asLang = (l: string | undefined | null): Lang => {
  const base = (l ?? '').toLowerCase().split(/[-_]/)[0] as Lang;
  return (LANGS as readonly string[]).includes(base) ? base : 'pt';
};

/** Expressão pedida para uma frase. O provedor traduz para o que entende (tags do ElevenLabs v3, SSML…). */
export type Style = 'neutro' | 'animado' | 'calmo' | 'firme' | 'caloroso';

export type SpeechRequest = { text: string; lang: Lang; style: Style };
export type Speech = { audio: Buffer; mime: string };

/**
 * Um motor de voz. O ElevenLabs é um deles; amanhã pode ser outro (Azure, Google, OpenAI…).
 * `describe` diz que voz e modelo seriam usados, antes de gerar: entra na chave da cache,
 * para trocar de voz não reaproveitar áudios da voz antiga.
 */
export interface VoiceProvider {
  readonly id: string;
  /** Preparação ao arrancar (escolher vozes…). Opcional. */
  init?(): Promise<string | void>;
  describe(lang: Lang): { voice: string; model: string };
  synthesize(req: SpeechRequest): Promise<Speech>;
}

export const VOICE_PROVIDERS = Symbol('VOICE_PROVIDERS');

const V3_TAG: Record<Style, string> = { neutro: '', animado: '[excited] ', calmo: '[calm] ', firme: '[determined] ', caloroso: '[warmly] ' };

/**
 * ElevenLabs Text to Speech: POST /v1/text-to-speech/{voice_id}, cabeçalho xi-api-key.
 * Com o eleven_v3 a expressão vai como tag no texto; nos outros modelos vai pela estabilidade e estilo.
 */
export class ElevenLabsProvider implements VoiceProvider {
  readonly id = 'elevenlabs';
  constructor(
    private readonly key: string,
    private readonly model: string,
    private readonly voices: Record<Lang, string>,
    private readonly base = 'https://api.elevenlabs.io',
    private readonly fetchFn: typeof fetch = fetch,
    /** Onde guardar a voz pt escolhida automaticamente (null = não procurar). */
    private readonly autoFile: string | null = null,
  ) {}

  private get api() {
    return this.base.replace(/\/$/, '');
  }

  /**
   * Voz em português de Angola. Procura na Voice Library por sotaque angolano; se não houver,
   * outras de África lusófona (Moçambique, Cabo Verde) e por fim português europeu (o mais próximo
   * do de Angola; o do Brasil fica de fora). Junta-a à conta e guarda o id para não procurar outra vez.
   */
  async init(): Promise<string | void> {
    if (!this.autoFile) return;
    try {
      const saved = JSON.parse(await readFile(this.autoFile, 'utf8')) as { voiceId: string; name: string };
      if (saved.voiceId) {
        this.voices.pt = saved.voiceId;
        return `voz pt: ${saved.name} (escolhida antes)`;
      }
    } catch {
      /* ainda não escolhida */
    }
    type SV = { voice_id: string; public_owner_id: string; name: string; accent?: string; locale?: string; language?: string; description?: string; cloned_by_count?: number; usage_character_count_1y?: number };
    const get = async (q: Record<string, string>): Promise<SV[]> => {
      const r = await this.fetchFn(`${this.api}/v1/shared-voices?${new URLSearchParams({ page_size: '50', ...q })}`, { headers: { 'xi-api-key': this.key }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return [];
      return ((await r.json()) as { voices?: SV[] }).voices ?? [];
    };
    const text = (v: SV) => `${v.accent ?? ''} ${v.locale ?? ''} ${v.name} ${v.description ?? ''}`.toLowerCase();
    const notBR = (v: SV) => !/bra[sz]il|pt-br/.test(text(v));
    const tiers: [Record<string, string>[], (v: SV) => boolean][] = [
      [[{ language: 'pt', locale: 'pt-AO' }, { language: 'pt', accent: 'angolan' }, { language: 'pt', search: 'angola' }, { search: 'angolan' }], (v) => /angol|luanda|pt-ao/.test(text(v))],
      [[{ language: 'pt', search: 'africa' }, { language: 'pt', search: 'mozambique' }, { language: 'pt', search: 'cabo verde' }], (v) => /afric|mo[cç]ambi|mozambi|cabo verde|cape verde/.test(text(v)) && notBR(v)],
      [[{ language: 'pt', locale: 'pt-PT' }, { language: 'pt', accent: 'portuguese' }, { language: 'pt', accent: 'european' }, { language: 'pt', search: 'portugal' }], (v) => /portug|europe|pt-pt|lisbo/.test(text(v)) && notBR(v)],
    ];
    let pick: SV | undefined;
    for (const [queries, ok] of tiers) {
      const found = new Map<string, SV>();
      for (const q of queries) for (const v of await get(q).catch(() => [])) if (ok(v)) found.set(v.voice_id, v);
      pick = [...found.values()].sort((a, b) => (b.cloned_by_count ?? 0) - (a.cloned_by_count ?? 0))[0];
      if (pick) break;
    }
    if (!pick) return 'voz pt: nenhuma voz de Angola ou Portugal encontrada na Voice Library; fica a voz por omissão (põe ELEVENLABS_VOICE_PT no .env)';
    // Junta à conta (algumas contas só usam vozes da Library depois disto). Se já estiver, a API recusa: não faz mal.
    let voiceId = pick.voice_id;
    try {
      const r = await this.fetchFn(`${this.api}/v1/voices/add/${encodeURIComponent(pick.public_owner_id)}/${encodeURIComponent(pick.voice_id)}`, {
        method: 'POST',
        headers: { 'xi-api-key': this.key, 'content-type': 'application/json' },
        body: JSON.stringify({ new_name: `MUNTU pt · ${pick.name}`.slice(0, 60) }),
        signal: AbortSignal.timeout(15_000),
      });
      if (r.ok) voiceId = ((await r.json()) as { voice_id?: string }).voice_id ?? voiceId;
    } catch {
      /* usa o id da Library */
    }
    this.voices.pt = voiceId;
    await mkdir(dirname(this.autoFile), { recursive: true }).catch(() => {});
    await writeFile(this.autoFile, JSON.stringify({ voiceId, name: pick.name, accent: pick.accent ?? null, locale: pick.locale ?? null }, null, 2)).catch(() => {});
    return `voz pt: ${pick.name}${pick.accent ? ` (${pick.accent})` : ''}`;
  }

  static from(env: Env): ElevenLabsProvider | null {
    if (!env.ELEVENLABS_API_KEY) return null;
    const d = env.ELEVENLABS_VOICE_ID;
    return new ElevenLabsProvider(
      env.ELEVENLABS_API_KEY.trim(),
      env.ELEVENLABS_MODEL,
      { pt: env.ELEVENLABS_VOICE_PT || d, en: env.ELEVENLABS_VOICE_EN || d, fr: env.ELEVENLABS_VOICE_FR || d, es: env.ELEVENLABS_VOICE_ES || d },
      env.ELEVENLABS_API_URL,
      fetch,
      !env.ELEVENLABS_VOICE_PT && env.ELEVENLABS_AUTO_VOICE === 'on' ? `${env.VOICE_CACHE_DIR.replace(/[\\/]$/, '')}/voz-pt.json` : null,
    );
  }

  describe(lang: Lang) {
    return { voice: this.voices[lang], model: this.model };
  }

  async synthesize({ text, lang, style }: SpeechRequest): Promise<Speech> {
    const v3 = this.model.startsWith('eleven_v3');
    const body: Record<string, unknown> = {
      text: v3 ? V3_TAG[style] + text : text,
      model_id: this.model,
      language_code: lang,
      voice_settings: v3
        ? { stability: style === 'animado' ? 0.3 : 0.5, similarity_boost: 0.75 }
        : { stability: style === 'animado' ? 0.3 : style === 'calmo' ? 0.7 : 0.5, similarity_boost: 0.75, style: style === 'animado' ? 0.6 : style === 'neutro' ? 0.1 : 0.35, use_speaker_boost: true },
    };
    const url = `${this.base.replace(/\/$/, '')}/v1/text-to-speech/${encodeURIComponent(this.voices[lang])}?output_format=mp3_44100_128`;
    const post = (b: Record<string, unknown>) =>
      this.fetchFn(url, { method: 'POST', headers: { 'xi-api-key': this.key, 'content-type': 'application/json', accept: 'audio/mpeg' }, body: JSON.stringify(b), signal: AbortSignal.timeout(30_000) });
    let r = await post(body);
    // Alguns modelos não aceitam language_code: tenta outra vez sem ele.
    if (r.status === 400 || r.status === 422) {
      const { language_code: _, ...rest } = body;
      r = await post(rest);
    }
    if (!r.ok) {
      const t = (await r.text().catch(() => '')).slice(0, 300);
      throw new Error(`ElevenLabs respondeu ${r.status}: ${t}`);
    }
    return { audio: Buffer.from(await r.arrayBuffer()), mime: 'audio/mpeg' };
  }
}

/** Provedores activos, pela ordem de VOICE_PROVIDERS. "device" fica do lado da app. */
export function voiceProvidersFrom(env: Env): VoiceProvider[] {
  const out: VoiceProvider[] = [];
  for (const id of env.VOICE_PROVIDERS.split(',').map((s) => s.trim().toLowerCase())) {
    if (id === 'elevenlabs') {
      const p = ElevenLabsProvider.from(env);
      if (p) out.push(p);
    }
  }
  return out;
}
