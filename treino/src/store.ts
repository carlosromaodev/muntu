import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { TERRITORY } from './theme';

/**
 * Estado local da app. Os dados (perfil, actividades, território…) vivem na
 * API; aqui ficam só as preferências do telemóvel e o rascunho da conta
 * enquanto a pessoa preenche os passos do registo.
 */
type Draft = { nome: string; interesses: number[]; nivel: number; objectivo: number; cor: string; sexo: 'f' | 'm' | null; ano: string; marca5k: string; marca10k: string; utilizador: string; foto: string | null; cidade: string; nascimento: string };
type State = {
  /** Sons curtos nos momentos que contam (km, fases, recorde). */
  sound: boolean;
  /** Voz (src/voice.ts): km, ritmo, sombra, fases do temporizador, com o nome da pessoa. */
  voice: boolean;
  /** Já ouviu as boas-vindas (só uma vez). */
  welcomed: boolean;
  /** Vibração ao tocar e nos momentos que contam. */
  haptics: boolean;
  /** Lembrete diário (notificação local) às 07:00. */
  reminder: boolean;
  /** Já viu o ecrã das permissões. */
  permsSeen: boolean;
  draft: Draft;
  setSound: (v: boolean) => void;
  setVoice: (v: boolean) => void;
  setWelcomed: (v: boolean) => void;
  setHaptics: (v: boolean) => void;
  setReminder: (v: boolean) => void;
  setPermsSeen: (v: boolean) => void;
  setDraft: (p: Partial<Draft>) => void;
};

export const EMPTY_DRAFT: Draft = { nome: '', interesses: [0], nivel: 1, objectivo: 3, cor: TERRITORY[0].hex, sexo: null, ano: '', marca5k: '', marca10k: '', utilizador: '', foto: null, cidade: 'Luanda', nascimento: '' };

export const useTreino = create<State>()(
  persist(
    (set) => ({
      sound: true,
      voice: true,
      welcomed: false,
      haptics: true,
      reminder: false,
      permsSeen: false,
      draft: EMPTY_DRAFT,
      setSound: (sound) => set({ sound }),
      setVoice: (voice) => set({ voice }),
      setWelcomed: (welcomed) => set({ welcomed }),
      setHaptics: (haptics) => set({ haptics }),
      setReminder: (reminder) => set({ reminder }),
      setPermsSeen: (permsSeen) => set({ permsSeen }),
      setDraft: (p) => set((s) => ({ draft: { ...EMPTY_DRAFT, ...s.draft, ...p, interesses: [0] } })),
    }),
    {
      name: 'muntu-treinos-preferencias',
      storage: createJSONStorage(() => AsyncStorage),
      // Mantém os dados e as preferências de uma inscrição interrompida.
      merge: (stored, current) => {
        const saved = stored as Partial<State> | undefined;
        return { ...current, ...saved, draft: { ...EMPTY_DRAFT, ...saved?.draft, interesses: [0] } };
      },
    },
  ),
);
