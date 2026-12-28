import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Onde ficam os ficheiros de áudio. Hoje o disco; em produção pode ser S3 com a mesma interface. */
export interface ClipStore {
  get(hash: string): Promise<Buffer | null>;
  put(hash: string, audio: Buffer): Promise<void>;
}
export const CLIP_STORE = Symbol('CLIP_STORE');

export const HASH = /^[a-f0-9]{32}$/;

export class FileClipStore implements ClipStore {
  constructor(private readonly dir: string) {}
  private path(hash: string) {
    if (!HASH.test(hash)) throw new Error('hash inválido');
    return join(this.dir, hash.slice(0, 2), `${hash}.mp3`);
  }
  async get(hash: string) {
    try {
      return await readFile(this.path(hash));
    } catch {
      return null;
    }
  }
  async put(hash: string, audio: Buffer) {
    const p = this.path(hash);
    await mkdir(join(this.dir, hash.slice(0, 2)), { recursive: true });
    await writeFile(p, audio);
  }
}

export class MemoryClipStore implements ClipStore {
  readonly files = new Map<string, Buffer>();
  async get(hash: string) {
    return this.files.get(hash) ?? null;
  }
  async put(hash: string, audio: Buffer) {
    this.files.set(hash, audio);
  }
}
