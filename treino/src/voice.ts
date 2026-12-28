import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Directory, File, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, apiUrl, useSession } from './lib/api';
import { useTreino } from './store';

/**
 * Voz do MUNTU RUN (docs/arquitectura/app-movimento-som.md · Voz).
 *
 * A app pede uma frase pela chave e pelos valores (`say({ chave: 'km', vars: { n: 3 } })`). A API monta
 * o texto na língua do telemóvel, com o nome da pessoa quando a frase é pessoal, e devolve o áudio já gerado
 * (ElevenLabs ou outro provedor). Cada áudio guarda-se no telemóvel: uma frase ouvida uma vez nunca volta
 * à rede. Sem áudio (sem rede, sem chave, sem créditos) fala a voz do próprio telemóvel com o mesmo texto.
 *
 * Antes de uma actividade, `prepare(...)` descarrega as frases que vão ser precisas, para que durante a
 * corrida tudo toque sem rede e sem atraso.
 */
export type Fala = { chave: string; v?: number; vars?: Record<string, number | string> };
type Got = { texto: string; id: string | null; at: number };

const LANGS = ['pt', 'en', 'fr', 'es'];
/**
 * Língua da voz: sempre português (decisão do produto, pt de Angola). O catálogo tem en, fr e es;
 * para voltar a seguir a língua do telemóvel, troca FORCE para null.
 */
const FORCE: string | null = 'pt';
export function voiceLang(): string {
  if (FORCE) return FORCE;
  let tag = 'pt';
  try {
    tag = Intl.DateTimeFormat().resolvedOptions().locale || 'pt';
  } catch {
    /* sem Intl: pt */
  }
  const base = tag.toLowerCase().split(/[-_]/)[0]!;
  return LANGS.includes(base) ? base : 'pt';
}
const SPEECH_LANG: Record<string, string> = { pt: 'pt-PT', en: 'en-GB', fr: 'fr-FR', es: 'es-ES' };

/* ── Cache: texto e id de cada frase (AsyncStorage) e o ficheiro de áudio (disco) ── */

const MAX = 3000;
let mem: Record<string, Record<number, Got>> = {};
let memUser: string | null = null;
let loaded: Promise<void> | null = null;
let saveT: ReturnType<typeof setTimeout> | null = null;
const storeKey = () => `muntu-voz:${useSession.getState().userId ?? 'anon'}`;

function load() {
  const u = useSession.getState().userId;
  if (loaded && memUser === u) return loaded;
  memUser = u;
  loaded = AsyncStorage.getItem(storeKey())
    .then((s) => {
      mem = s ? JSON.parse(s) : {};
    })
    .catch(() => {
      mem = {};
    });
  return loaded;
}
function save() {
  if (saveT) clearTimeout(saveT);
  saveT = setTimeout(() => {
    const keys = Object.keys(mem);
    if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete mem[k];
    AsyncStorage.setItem(storeKey(), JSON.stringify(mem)).catch(() => {});
  }, 800);
}
const baseKey = (lang: string, f: Fala) => `${lang}|${f.chave}|${f.vars ? Object.keys(f.vars).sort().map((k) => `${k}=${f.vars![k]}`).join('&') : ''}`;

/** Esquece as frases guardadas (por exemplo depois de mudar como se diz o nome). */
export async function forgetVoice() {
  await load();
  mem = {};
  save();
}

const dir = Platform.OS === 'web' ? null : new Directory(Paths.cache, 'voz');
const audioUrl = (id: string) => `${apiUrl()}/voz/audio/${id}.mp3`;
async function localUri(id: string): Promise<string> {
  if (!dir) return audioUrl(id); // na web o navegador guarda (cache imutável)
  const f = new File(dir, `${id}.mp3`);
  if (f.exists) return f.uri;
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const got = await File.downloadFileAsync(audioUrl(id), f);
  return got.uri;
}

/** Pede à API o que ainda não está guardado. Devolve false sem rede. */
async function fetchMissing(lang: string, falas: Fala[]) {
  if (!falas.length || !useSession.getState().accessToken) return true;
  try {
    for (let i = 0; i < falas.length; i += 120) {
      const part = falas.slice(i, i + 120);
      const r = await api<{ falas: { chave: string; v: number; texto: string; id: string | null }[] }>('/voz/falas', { method: 'POST', body: { lingua: lang, falas: part }, timeoutMs: 60_000 });
      r.falas.forEach((x, j) => {
        const k = baseKey(lang, part[j]!);
        (mem[k] ??= {})[x.v] = { texto: x.texto, id: x.id, at: Date.now() };
        // A variante pedida não existia (a frase tem menos variantes): marca-a para não voltar a pedir.
        const asked = part[j]!.v ?? 0;
        if (asked !== x.v) mem[k]![asked] = mem[k]![x.v]!;
      });
    }
    save();
    if (dir) {
      const ids = new Set<string>();
      for (const k of Object.keys(mem)) for (const g of Object.values(mem[k]!)) if (g.id) ids.add(g.id);
      await Promise.all([...ids].map((id) => localUri(id).catch(() => null)));
    }
    return true;
  } catch {
    return false;
  }
}

const DAY = 86_400_000;
const fresh = (g: Got | undefined) => !!g && (g.id !== null || Date.now() - g.at < DAY);

/**
 * Descarrega antes de começar. Para cada frase, duas variantes, para a voz não repetir
 * sempre a mesma. Corre em fundo; nunca lança erro.
 */
export async function prepare(falas: Fala[]) {
  if (!useTreino.getState().voice) return;
  await load();
  const lang = voiceLang();
  const need: Fala[] = [];
  for (const f of falas) for (const v of [0, 1]) if (!fresh(mem[baseKey(lang, f)]?.[v])) need.push({ ...f, v });
  await fetchMissing(lang, need);
}

/* ── Tocar ── */

let modeSet = false;
let player: AudioPlayer | null = null;
function play(uri: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (!modeSet) {
        modeSet = true;
        setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'duckOthers' }).catch(() => {});
      }
      if (!player) player = createAudioPlayer(null);
      const p = player;
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        sub.remove();
        clearTimeout(guard);
        resolve();
      };
      const sub = p.addListener('playbackStatusUpdate', (s) => s.didJustFinish && end());
      const guard = setTimeout(end, 12_000);
      p.replace({ uri });
      p.volume = 1;
      p.play();
    } catch {
      resolve();
    }
  });
}
function speakDevice(texto: string, lang: string): Promise<void> {
  return new Promise((resolve) => {
    const guard = setTimeout(resolve, 10_000);
    const end = () => (clearTimeout(guard), resolve());
    try {
      Speech.speak(texto.replace(/\[[^\]]+\]\s*/g, ''), { language: SPEECH_LANG[lang], rate: 1.0, onDone: end, onStopped: end, onError: end });
    } catch {
      end();
    }
  });
}

const last: Record<string, number> = {};
async function resolveOne(lang: string, f: Fala): Promise<Got | null> {
  const k = baseKey(lang, f);
  const have = mem[k] ? Object.entries(mem[k]!).filter(([, g]) => fresh(g)) : [];
  if (have.length) {
    // Varia: escolhe uma variante diferente da última que tocou.
    const ok = have.filter(([v]) => +v !== last[k]);
    const [v, g] = (ok.length ? ok : have)[Math.floor(Math.random() * (ok.length || have.length))]!;
    last[k] = +v;
    return g;
  }
  await fetchMissing(lang, [{ ...f, v: 0 }]);
  return mem[k]?.[0] ?? null;
}

type Item = { falas: Fala[]; at: number; ttl: number };
const queue: Item[] = [];
let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      const it = queue.shift()!;
      if (Date.now() - it.at > it.ttl) continue; // já não interessa (ex.: "Três" depois do zero)
      const lang = voiceLang();
      for (const f of it.falas) {
        const g = await resolveOne(lang, f);
        if (!g) continue;
        if (g.id) {
          const uri = await localUri(g.id).catch(() => null);
          if (uri) {
            await play(uri);
            continue;
          }
        }
        await speakDevice(g.texto, lang);
      }
    }
  } finally {
    busy = false;
  }
}

/**
 * Diz uma ou mais frases, por ordem. `ttl` é quanto tempo a frase ainda faz sentido se tiver de
 * esperar (o 3-2-1 só vale 1 s; o resumo do fim vale 30 s). `now` passa à frente do que está na fila.
 */
export function say(falas: Fala | Fala[], opts: { ttl?: number; now?: boolean } = {}) {
  if (!useTreino.getState().voice) return;
  const it = { falas: Array.isArray(falas) ? falas : [falas], at: Date.now(), ttl: opts.ttl ?? 15_000 };
  if (opts.now) queue.unshift(it);
  else queue.push(it);
  load().then(pump).catch(() => {});
}

/** Está ligada e há frases desta chave já guardadas (para o 3-2-1 trocar o tick pela voz). */
export function voiceReady(chave: string) {
  if (!useTreino.getState().voice) return false;
  const k = baseKey(voiceLang(), { chave });
  return !!mem[k] && Object.values(mem[k]!).some((g) => g.id);
}

/* ── Pacotes de cada actividade ── */

const fixed = (...ks: string[]) => ks.map((chave) => ({ chave }));

/** Corrida, Shadow, Race e território: km, ritmo à volta do ritmo da pessoa e avisos. */
export function runPack(mode: string, paceSKm?: number | null): Fala[] {
  const base = Math.round((paceSKm && paceSKm > 150 && paceSKm < 1200 ? paceSKm : 360) / 60);
  const out: Fala[] = [...fixed('inicio', 'fim', 'recorde', 'mais-rapido', 'mais-lento', 'pausa', 'retoma', 'gps-fraco')];
  for (let n = 1; n <= 12; n++) out.push({ chave: 'km', vars: { n } });
  for (let min = Math.max(2, base - 1); min <= Math.min(20, base + 1); min++) for (let s = 0; s < 60; s += 5) out.push({ chave: 'ritmo', vars: { min, s } });
  if (mode === 'shadow') {
    out.push(...fixed('sombra-apanhou', 'sombra-passaste'));
    for (const seg of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 45, 50, 60]) out.push({ chave: 'sombra-frente', vars: { seg } }, { chave: 'sombra-atras', vars: { seg } });
  }
  if (mode === 'race') {
    out.push(...fixed('race-500'));
    for (let pos = 1; pos <= 10; pos++) out.push({ chave: 'race-subiste', vars: { pos } }, { chave: 'race-posicao', vars: { pos } });
  }
  if (mode === 'territorio') {
    out.push(...fixed('terr-fechado'));
    for (const m of [100, 50]) out.push({ chave: 'terr-perto', vars: { m } });
  }
  return out;
}

/** Temporizador: 3-2-1, fases, rondas e os exercícios. */
export function timerPack(rounds: number, exercicios: string[]): Fala[] {
  const out: Fala[] = [...fixed('tres', 'dois', 'um', 'trabalho', 'descanso', 'ultima', 'treino-feito')];
  for (let n = 1; n <= Math.min(rounds, 60); n++) out.push({ chave: 'ronda', vars: { n, total: rounds } });
  for (const ex of [...new Set(exercicios)].slice(0, 20)) out.push({ chave: 'a-seguir', vars: { ex } });
  return out;
}

/** Valores para as frases: ritmo de um km em s → { min, s }. */
export const paceVars = (sKm: number) => ({ min: Math.max(1, Math.min(30, Math.floor(sKm / 60))), s: Math.min(59, Math.round(sKm % 60)) });
