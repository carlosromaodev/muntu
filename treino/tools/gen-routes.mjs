// Gera app/ a partir de um só mapa: rota → [ficheiro de ecrãs, componente].
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const R = {
  'index': ['intro', 'IntroScreen'],
  'permissoes': ['real', 'PermissoesScreen'],
  'editar-perfil': ['tabs', 'EditarPerfilScreen'],
  'servidor': ['real', 'ServidorScreen'],
  'boas-vindas': ['intro', 'WelcomeScreen'],
  'conta/numero': ['conta', 'NumeroScreen'],
  'conta/codigo': ['conta', 'CodigoScreen'],
  'conta/interesses': ['conta', 'InteressesScreen'],
  'conta/perfil': ['conta', 'QuemEsScreen'],
  'conta/treino': ['conta', 'ComoTreinasScreen'],
  'conta/localizacao': ['conta', 'LocalizacaoScreen'],
  'conta/acessos': ['conta', 'AcessosScreen'],
  'conta/mapa': ['conta', 'MapaScreen'],
  'conta/amigos': ['conta', 'AmigosScreen'],
  'conta/jogos': ['conta', 'JogosScreen'],
  'conta/pronto': ['conta', 'ProntoScreen'],
  '(tabs)/inicio': ['tabs', 'InicioScreen'],
  '(tabs)/treinar': ['tabs', 'TreinarScreen'],
  '(tabs)/competir': ['tabs', 'CompetirScreen'],
  '(tabs)/comunidade': ['tabs', 'ComunidadeScreen'],
  '(tabs)/perfil': ['tabs', 'PerfilScreen'],
  'correr': ['monitorizar2', 'CorrerScreen'],
  'actividade': ['monitorizar2', 'ActividadeScreen'],
  'evolucao': ['monitorizar2', 'EvolucaoScreen'],
  'percursos': ['monitorizar2', 'PercursosScreen'],
  'dispositivos': ['monitorizar2', 'DispositivosScreen'],
  'recuperacao': ['monitorizar2', 'RecuperacaoScreen'],
  'cartao': ['monitorizar2', 'CartaoScreen'],
  'revisao': ['monitorizar2', 'RevisaoScreen'],
  'temporizadores': ['treinar', 'TemporizadoresScreen'],
  'temporizador': ['treinar', 'TemporizadorScreen'],
  'race/index': ['competir', 'RaceScreen'],
  'race/classificacao': ['competir', 'RaceClassificacaoScreen'],
  'race/resultado': ['competir', 'RaceResultadoScreen'],
  'race/ao-vivo': ['competir', 'RaceAoVivoScreen'],
  'shadow/index': ['competir', 'ShadowScreen'],
  'shadow/ao-vivo': ['competir', 'ShadowAoVivoScreen'],
  'shadow/resultado': ['competir', 'ShadowResultadoScreen'],
  'estafeta': ['competir', 'EstafetaScreen'],
  'chase': ['competir', 'ChaseScreen'],
  'rankings': ['competir', 'RankingsScreen'],
  'patrocinado': ['competir', 'PatrocinadoScreen'],
  'territorio/index': ['social', 'TerritorioScreen'],
  'territorio/regras': ['social', 'TerritorioRegrasScreen'],
  'territorio/fechar': ['social', 'TerritorioFecharScreen'],
  'territorio/conquistado': ['social', 'TerritorioConquistadoScreen'],
  'territorio/classificacao': ['social', 'TerritorioClassificacaoScreen'],
  'feed': ['social', 'FeedScreen'],
  'atleta': ['social', 'AtletaScreen'],
  'convidar': ['social', 'ConvidarScreen'],
  'grupo': ['social', 'GrupoScreen'],
  'calendario': ['social', 'CalendarioScreen'],
  'avisos': ['social', 'AvisosScreen'],
  'privacidade': ['social', 'PrivacidadeScreen'],
  'recompensas/index': ['social', 'RecompensasScreen'],
  'recompensas/catalogo': ['social', 'CatalogoScreen'],
  'conquistas': ['social', 'ConquistasScreen'],
};

const here = dirname(fileURLToPath(import.meta.url));
// Telas completadas a partir do guia (grupo, salas, jogos ao vivo…): mapa à parte para não colidir.
Object.assign(R, JSON.parse(readFileSync(join(here, 'rotas-novas.json'), 'utf8')));
// Telas de detalhe que o desenho mostra com a barra de separadores por baixo: rota → separador activo.
const TAB = JSON.parse(readFileSync(join(here, 'rotas-separador.json'), 'utf8'));
const used = new Set();
for (const [route, [file, comp]] of Object.entries(R)) {
  const out = join(here, '..', 'app', `${route}.tsx`);
  mkdirSync(dirname(out), { recursive: true });
  const rel = relative(dirname(out), join(here, '..', 'src', 'screens', file)).split('\\').join('/');
  const key = [route, route.replace(/\/index$/, ''), `${route}/index`].find((k) => TAB[k]);
  if (key) {
    used.add(key);
    const bar = relative(dirname(out), join(here, '..', 'src', 'TabBar')).split('\\').join('/');
    writeFileSync(out, `// Gerado por tools/gen-routes.mjs — não editar à mão.\nimport React from 'react';\nimport { WithTab } from '${bar}';\nimport { ${comp} } from '${rel}';\n\nexport default function Route() {\n  return (\n    <WithTab tab="${TAB[key]}">\n      <${comp} />\n    </WithTab>\n  );\n}\n`);
  } else writeFileSync(out, `// Gerado por tools/gen-routes.mjs — não editar à mão.\nexport { ${comp} as default } from '${rel}';\n`);
}
for (const k of Object.keys(TAB)) if (!used.has(k)) console.warn('rotas-separador.json: rota sem ecrã', k);
console.log(Object.keys(R).length, 'rotas');
