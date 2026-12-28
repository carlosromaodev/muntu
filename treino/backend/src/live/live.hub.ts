import { EventEmitter } from 'node:events';
import { Injectable } from '@nestjs/common';

export type LivePosition = { userId: string; name: string; distanceM: number; timeS: number; paceSKm: number | null; at: number };
export type LiveEvent = { type: 'posicoes'; board: LiveBoardRow[] } | { type: 'incentivo'; from: string; to: string; text: string };
export type LiveBoardRow = LivePosition & { pos: number; gapS: number | null };

/**
 * Estado ao vivo das competições (RL1): posições em memória e um canal por
 * corrida. Numa só instância chega; com várias instâncias da API, este hub
 * passa a usar Redis (pub/sub) sem mudar quem o usa (ADR-T04).
 */
@Injectable()
export class LiveHub {
  private readonly bus = new EventEmitter().setMaxListeners(0);
  private readonly races = new Map<string, Map<string, LivePosition>>();

  update(raceId: string, p: LivePosition) {
    if (!this.races.has(raceId)) this.races.set(raceId, new Map());
    this.races.get(raceId)!.set(p.userId, p);
    this.bus.emit(raceId, { type: 'posicoes', board: this.board(raceId) } satisfies LiveEvent);
  }

  cheer(raceId: string, from: string, to: string, text: string) {
    this.bus.emit(raceId, { type: 'incentivo', from, to, text } satisfies LiveEvent);
  }

  /**
   * Classificação ao vivo: à frente quem leva mais distância. A diferença em
   * segundos para o da frente usa o ritmo de quem vem atrás (RN-T35).
   */
  board(raceId: string): LiveBoardRow[] {
    const list = [...(this.races.get(raceId)?.values() ?? [])].sort((a, b) => b.distanceM - a.distanceM || a.timeS - b.timeS);
    return list.map((p, i) => {
      const ahead = list[i - 1];
      const gapS = ahead && p.paceSKm ? Math.round(((ahead.distanceM - p.distanceM) / 1000) * p.paceSKm) : null;
      return { ...p, pos: i + 1, gapS };
    });
  }

  subscribe(raceId: string, fn: (e: LiveEvent) => void): () => void {
    this.bus.on(raceId, fn);
    return () => this.bus.off(raceId, fn);
  }
}
