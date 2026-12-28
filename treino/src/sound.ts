import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useTreino } from './store';

/**
 * Sons do MUNTU RUN: cinco, curtos e suaves (gerados por tools/gen-sons.mjs).
 * Só nos momentos que contam, nunca ao tocar em botões:
 *  - tick     3, 2, 1 no fim de cada fase do temporizador
 *  - go       começa uma fase / a actividade
 *  - km       cada quilómetro completo
 *  - sucesso  círculo fechado, recorde, meta, actividade terminada
 *  - aviso    ficaste atrás da sombra
 * Não interrompem a música: baixam-na um instante (duck) e respeitam o modo silencioso do iPhone.
 */
export type Cue = 'tick' | 'go' | 'km' | 'sucesso' | 'aviso';

const FILES: Record<Cue, number> = {
  tick: require('../assets/sons/tick.wav'),
  go: require('../assets/sons/go.wav'),
  km: require('../assets/sons/km.wav'),
  sucesso: require('../assets/sons/sucesso.wav'),
  aviso: require('../assets/sons/aviso.wav'),
};
/** Volume de cada som (0 a 1): o tick é o mais discreto. */
const VOLUME: Record<Cue, number> = { tick: 0.5, go: 0.7, km: 0.7, sucesso: 0.8, aviso: 0.7 };

const players = new Map<Cue, AudioPlayer>();
let modeSet = false;

function player(cue: Cue): AudioPlayer | null {
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'duckOthers' }).catch(() => {});
    }
    let p = players.get(cue);
    if (!p) {
      p = createAudioPlayer(FILES[cue]);
      p.volume = VOLUME[cue];
      players.set(cue, p);
    }
    return p;
  } catch {
    return null;
  }
}

/** Toca um som, se a pessoa deixou o som ligado. Nunca lança erro. */
export function sound(cue: Cue) {
  if (!useTreino.getState().sound) return;
  const p = player(cue);
  if (!p) return;
  try {
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    /* sem som não é motivo para falhar */
  }
}

/** Carrega os sons antes de uma actividade, para o primeiro tocar sem atraso. */
export function preloadSounds() {
  if (Platform.OS === 'web') return; // na web só depois do primeiro toque (regra dos navegadores)
  (Object.keys(FILES) as Cue[]).forEach((c) => player(c));
}
