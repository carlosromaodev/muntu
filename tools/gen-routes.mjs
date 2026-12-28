#!/usr/bin/env node
/**
 * Gera os ficheiros de rota do Expo Router nas três apps a partir de um único mapa.
 * Cada rota é uma linha fina que importa o ecrã de @muntu/shared.
 *   node tools/gen-routes.mjs
 */
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Mobile (iOS, Android e web mobile). Valor: "Componente" ou "Componente:papel". */
const MOBILE = {
  _layout: '@layout',
  index: 'Login',
  '+not-found': '@notfound',
  'criar-conta/index': 'ObConta',
  'criar-conta/ginasio': 'ObGinasio',
  'criar-conta/plano': 'ObPlano',
  'criar-conta/marca': 'ObMarca',
  'criar-conta/importar': 'ObImportar',
  'criar-conta/confirmar': 'ObConfirmar',
  'criar-conta/avisar': 'ObAvisar',
  'receber-turno/index': 'ReceberTurno',
  'receber-turno/dinheiro': 'ContarDinheiro',
  'receber-turno/pagamentos': 'ConferirPagamentos',
  'receber-turno/pendencias': 'ReverPendencias',
  'receber-turno/assumir': 'AssumirTurno',
  'membro/_layout': '@tabs:membro',
  'membro/acesso': 'Acesso',
  'membro/actividades': 'ActividadesMembro',
  'membro/pt': 'ReservarPT',
  'membro/plano': 'Plano',
  'membro/conta': 'ContaMembro',
  'membro/loja': 'Loja',
  'rececao/_layout': '@tabs:rececao',
  'rececao/entradas': 'Entradas',
  'rececao/membros': 'Membros',
  'rececao/inscrever': 'Inscrever',
  'rececao/cobrar': 'Cobrar',
  'rececao/avisos': 'Avisos:rececao',
  'rececao/turno': 'Turno:rececao',
  'rececao/loja': 'VendaBalcao',
  'rececao/visitas': 'Visitas',
  'financas/_layout': '@tabs:financas',
  'financas/resumo': 'Resumo',
  'financas/cobrancas': 'Cobrancas',
  'financas/vendas': 'Vendas',
  'financas/avisos': 'Avisos:financas',
  'financas/turno': 'Turno:financas',
  'pt/_layout': '@tabs:pt',
  'pt/agenda': 'AgendaUnica',
  'pt/clientes': 'PrecisaDeTi',
  'pt/pedidos': 'Pedidos',
  'pt/actividades': 'ActividadesEquipa:pt',
  'pt/avisos': 'Avisos:pt',
  'pt/turno': 'Turno:pt',
  'pt/loja': 'Recomendar',
  'dono/_layout': '@tabs:dono',
  'dono/painel': 'Painel',
  'dono/equipa': 'EquipaDono',
  'dono/actividades': 'ActividadesEquipa:dono',
  'dono/aprovacoes': 'Aprovacoes',
  'dono/conta': 'ContaDono',
  'dono/stock': 'Stock',
  'dt/_layout': '@tabs:dt',
  'dt/casos': 'Casos',
  'dt/equipa': 'EquipaTecnica',
  'dt/agenda': 'AgendaUnica:dt',
  'dt/avisos': 'Avisos:dt',
  'dono/promocoes': 'PromocoesDono',
  'ginasio-agora': 'GinasioAgora',
  recuperacao: 'Recuperacao',
  'passar-turno': 'PassarTurno',
  'nova-actividade': 'NovaActividade',
  pagamento: 'Pagamento',
  indica: 'Indica',
  filiais: 'Filiais',
  'avisos-equipa': 'AvisosEquipa',
  'receitas-perdidas': 'ReceitasPerdidas',
  'nova-filial': 'NovaFilial',
  cofre: 'Cofre',
  regras: 'Regras',
  indicacoes: 'Indicacoes',
  importar: 'Importar',
  ocorrencia: 'Ocorrencia',
  marca: 'Marca',
  produto: 'Produto',
  carrinho: 'Carrinho',
  promocoes: 'Promocoes',
  'desafio-pago': 'DesafioPago',
  'receber-encomenda': 'ReceberEncomenda',
  'nova-promocao': 'NovaPromocao',
  'vendas-ao-vivo': 'VendasAoVivo',
  'actividade-paga': 'ActividadePaga',
  experimentar: 'Experimentar',
  'registar-sessao': 'RegistarSessao',
  prescricao: 'Prescricao',
  remuneracao: 'Remuneracao',
  'transferir-cliente': 'TransferirCliente',
};

/** Desktop (web). As rotas dentro de (app) têm a barra lateral. */
const DESKTOP = {
  _layout: '@dlayout',
  index: 'DLogin',
  '+not-found': '@notfound',
  'criar-conta': 'DCriarConta',
  'receber-turno': 'DReceberTurno',
  '(app)/_layout': '@shell',
  '(app)/rececao': 'DRececao',
  '(app)/inscricao': 'DInscricao',
  '(app)/membros': 'DMembros',
  '(app)/cobrar': 'DCobrar',
  '(app)/caixa': 'DCaixa',
  '(app)/pendencias': 'DPendencias',
  '(app)/recuperacao': 'DRecuperacao',
  '(app)/avisos': 'DAvisos',
  '(app)/tesouraria': 'DTesouraria',
  '(app)/agenda': 'DAgenda',
  '(app)/actividades': 'DActividades',
  '(app)/painel': 'DPainel',
  '(app)/equipa': 'DEquipa',
  '(app)/receitas-perdidas': 'DReceitasPerdidas',
  '(app)/filiais': 'DFiliais',
  '(app)/planos': 'DPlanos',
  '(app)/gestao': 'DGestao',
  '(app)/rede': 'DRede',
  '(app)/avisos-sms': 'DAvisosSms',
  '(app)/marca': 'DMarca',
  '(app)/ginasio-agora': 'DGinasioAgora',
  '(app)/produtos': 'DProdutos',
  '(app)/vendas': 'DVendas',
  '(app)/promocoes': 'DPromocoes',
  '(app)/loja': 'DLoja',
  '(app)/visitas': 'DVisitas',
  '(app)/vendas-stock': 'DVendasStock',
  '(app)/recomendar': 'DRecomendar',
  '(app)/hoje': 'DHoje',
  '(app)/clientes': 'DClientes',
  '(app)/prescricoes': 'DPrescricoes',
  '(app)/pedidos': 'DPedidos',
  '(app)/remuneracao': 'DRemuneracao',
  '(app)/registar-sessao': 'DRegistarSessao',
  '(app)/equipa-tecnica': 'DEquipaTecnica',
  '(app)/casos': 'DCasos',
  '(app)/transferencias': 'DTransferencias',
  'operacao/_layout': '@gshell',
  'operacao/index': 'GVisao',
  'operacao/ginasios': 'GGinasios',
  'operacao/ginasio': 'GGinasio',
  'operacao/cobranca': 'GCobranca',
  'operacao/planos': 'GPlanos',
  'operacao/api': 'GApi',
  'operacao/sms': 'GSms',
  'operacao/suporte': 'GSuporte',
};

const header = '// Gerado por tools/gen-routes.mjs — não editar à mão.\n';

function file(kind, spec) {
  const pkg = kind === 'mobile' ? '@muntu/shared/mobile' : '@muntu/shared/desktop';
  if (spec === '@layout')
    return `${header}import { RootProviders } from '@muntu/shared';\nimport { MobileStack } from '@muntu/shared/mobile';\n\nexport default function Layout() {\n  return (\n    <RootProviders>\n      <MobileStack />\n    </RootProviders>\n  );\n}\n`;
  if (spec === '@dlayout')
    return `${header}import { Slot } from 'expo-router';\nimport { RootProviders } from '@muntu/shared';\n\nexport default function Layout() {\n  return (\n    <RootProviders>\n      <Slot />\n    </RootProviders>\n  );\n}\n`;
  if (spec === '@gshell') return `${header}import { GestaoShell } from '@muntu/shared/desktop';

export default GestaoShell;
`;
  if (spec === '@shell') return `${header}import { DesktopShell } from '@muntu/shared/desktop';\n\nexport default DesktopShell;\n`;
  if (spec === '@notfound') return `${header}import { Redirect } from 'expo-router';\n\nexport default function NotFound() {\n  return <Redirect href="/" />;\n}\n`;
  if (spec.startsWith('@tabs:')) {
    const r = spec.slice(6);
    return `${header}import { RoleTabs } from '@muntu/shared/mobile';\n\nexport default function Layout() {\n  return <RoleTabs role="${r}" />;\n}\n`;
  }
  const [comp, role] = spec.split(':');
  if (role) return `${header}import { ${comp} } from '${pkg}';\n\nexport default function Screen() {\n  return <${comp} role="${role}" />;\n}\n`;
  return `${header}export { ${comp} as default } from '${pkg}';\n`;
}

function write(appDir, kind, map) {
  const dir = join(root, 'apps', appDir, 'app');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  for (const [route, spec] of Object.entries(map)) {
    const p = join(dir, `${route}.tsx`);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, file(kind, spec));
  }
  console.log(`${appDir}: ${Object.keys(map).length} rotas`);
}

const NOTIFICACOES = {
  notificacoes: 'Central',
  notificacao: 'DetalheAviso',
  'avisos-equipa': 'EnviarAviso',
  'pt/avisos': 'AvisosRecebidos:pt',
  'rececao/avisos': 'AvisosRecebidos:rececao',
  'financas/avisos': 'AvisosRecebidos:financas',
  'dt/avisos': 'AvisosRecebidos:dt',
  'dt/turno': 'Turno:dt',
};
if (process.argv.includes('--notificacoes')) {
  for (const [route, spec] of Object.entries(NOTIFICACOES)) {
    const p = join(root, 'apps/ios-android/app', route + '.tsx');
    writeFileSync(p, file('mobile', spec));
  }
} else {
  write('ios-android', 'mobile', { ...MOBILE, ...NOTIFICACOES });
  write('web-mobile', 'mobile', MOBILE);
  write('web-desktop', 'desktop', DESKTOP);
}
