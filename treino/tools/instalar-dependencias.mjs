// Instala em treino/node_modules as dependências da app que o MUNTU (../node_modules) não tem.
// Instala numa pasta temporária e copia só os pacotes que faltam na raiz, para não
// duplicar react, react-native ou expo (o Metro procura primeiro em treino/node_modules).
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const treino = join(dirname(fileURLToPath(import.meta.url)), '..');
const raiz = join(treino, '..', 'node_modules');
const destino = join(treino, 'node_modules');
const DEPS = {
  '@react-native-async-storage/async-storage': '2.2.0',
  'expo-audio': '~58.0.11',
  'expo-camera': '~58.0.14',
  'expo-contacts': '~58.0.10',
  'expo-clipboard': '~58.0.4',
  'expo-device': '~58.0.5',
  'expo-image-manipulator': '~58.0.16',
  'expo-image-picker': '~58.0.10',
  'expo-location': '~58.0.20',
  'expo-notifications': '~58.1.7',
  'expo-sensors': '~58.0.4',
  leaflet: '1.9.4',
  'qrcode-generator': '1.4.4',
  'react-native-maps': '1.29.11',
  'react-native-webview': '14.0.1',
};
const tmp = join(tmpdir(), 'muntu-treinos-deps');
if (existsSync(tmp)) rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
writeFileSync(join(tmp, 'package.json'), JSON.stringify({ name: 'treinos-deps', private: true, dependencies: DEPS }, null, 2));
console.log(' A descarregar pacotes (precisa de internet)...');
execSync('npm install --legacy-peer-deps --ignore-scripts --no-audit --no-fund --no-package-lock', { cwd: tmp, stdio: 'inherit' });

const nomes = [];
for (const d of readdirSync(join(tmp, 'node_modules'))) {
  if (d.startsWith('.')) continue;
  if (d.startsWith('@')) for (const s of readdirSync(join(tmp, 'node_modules', d))) nomes.push(`${d}/${s}`);
  else nomes.push(d);
}
mkdirSync(destino, { recursive: true });
let n = 0;
for (const nome of nomes) {
  if (!(nome in DEPS) && existsSync(join(raiz, nome))) continue; // já vem do MUNTU
  const alvo = join(destino, nome);
  if (existsSync(alvo)) rmSync(alvo, { recursive: true, force: true });
  cpSync(join(tmp, 'node_modules', nome), alvo, { recursive: true });
  n++;
  console.log(`   ${nome}`);
}
rmSync(tmp, { recursive: true, force: true });
for (const nome of Object.keys(DEPS)) {
  if (!existsSync(join(destino, nome, 'package.json'))) throw new Error(`Falta ${nome}`);
}
console.log(` ${n} pacotes em treino/node_modules. Pronto.`);
