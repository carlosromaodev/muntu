// Gera os sons da app (assets/sons/*.wav): curtos, suaves, sem amostras de terceiros.
// Uso: node tools/gen-sons.mjs
// Cada som é uma soma de senos com ataque rápido e queda exponencial, 22 050 Hz, mono, 16 bits.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'assets', 'sons');
mkdirSync(out, { recursive: true });

/** Nota: frequência (Hz), início (s), duração (s), volume (0–1). */
function render(notes, total) {
  const n = Math.round(total * RATE);
  const buf = new Float32Array(n);
  for (const [f, t0, d, v] of notes) {
    const s0 = Math.round(t0 * RATE);
    const len = Math.round(d * RATE);
    for (let i = 0; i < len && s0 + i < n; i++) {
      const t = i / RATE;
      const attack = Math.min(1, t / 0.006);
      const decay = Math.exp((-4.5 * t) / d);
      // fundamental + uma oitava suave: soa a "toque", não a apito
      buf[s0 + i] += v * attack * decay * (Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(4 * Math.PI * f * t));
    }
  }
  return buf;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.max(-1, Math.min(1, samples[i])) * 32767 * 0.9, i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

// Notas (Hz): Dó5 523, Mi5 659, Sol5 784, Lá5 880, Dó6 1047, Mi4 330
const SONS = {
  // 3, 2, 1 do temporizador: um toque seco
  tick: [[[880, 0, 0.09, 0.45]], 0.12],
  // mudança de fase / partida: dois toques a subir
  go: [[[659, 0, 0.12, 0.5], [988, 0.09, 0.22, 0.55]], 0.34],
  // cada quilómetro: duas notas calmas
  km: [[[523, 0, 0.16, 0.4], [784, 0.12, 0.3, 0.45]], 0.45],
  // recorde, círculo fechado, meta cumprida: arpejo curto
  sucesso: [[[523, 0, 0.18, 0.4], [659, 0.08, 0.2, 0.42], [784, 0.16, 0.26, 0.45], [1047, 0.26, 0.4, 0.38]], 0.7],
  // ficaste atrás da sombra: duas notas graves, sem alarme
  aviso: [[[392, 0, 0.14, 0.45], [330, 0.13, 0.22, 0.45]], 0.38],
};

for (const [name, [notes, total]] of Object.entries(SONS)) {
  const f = join(out, `${name}.wav`);
  writeFileSync(f, wav(render(notes, total)));
  console.log(name, 'escrito');
}
