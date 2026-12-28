import type { Role } from '../data/mobile';

export type DRole = Exclude<Role, 'membro'>;

/** Ecrãs do desktop (rota → rótulo). */
export const ROUTES = {
  rececao: 'Recepção',
  inscricao: 'Inscrição',
  membros: 'Membros',
  cobrar: 'Cobrar',
  caixa: 'Caixa',
  pendencias: 'Pendências',
  recuperacao: 'Recuperação',
  avisos: 'Avisos',
  tesouraria: 'Tesouraria',
  agenda: 'Agenda',
  actividades: 'Actividades',
  painel: 'Painel',
  equipa: 'Equipa',
  'receitas-perdidas': 'Receitas perdidas',
  filiais: 'Filiais',
  planos: 'Planos',
  gestao: 'Gestão',
  rede: 'Rede',
  'avisos-sms': 'Avisos SMS',
  marca: 'Marca',
  'ginasio-agora': 'Ginásio agora',
  produtos: 'Produtos e stock',
  vendas: 'Vendas ao vivo',
  promocoes: 'Promoções',
  loja: 'Loja',
  visitas: 'Visitas',
  'vendas-stock': 'Vendas e stock',
  recomendar: 'Recomendar',
  hoje: 'Hoje',
  clientes: 'Clientes',
  prescricoes: 'Prescrições',
  pedidos: 'Pedidos',
  remuneracao: 'Remuneração',
  'registar-sessao': 'Registar sessão',
  'equipa-tecnica': 'Equipa técnica',
  casos: 'Casos clínicos',
  transferencias: 'Transferências',
} as const;
export type DRoute = keyof typeof ROUTES;

/** Menu lateral de cada papel (igual ao "MUNTU Protótipo Web"). */
export const NAVS: Record<DRole, [DRoute, string][]> = {
  rececao: [['rececao', 'Recepção'], ['visitas', 'Visitas'], ['inscricao', 'Inscrição'], ['membros', 'Membros'], ['cobrar', 'Cobrar'], ['loja', 'Loja'], ['caixa', 'Caixa'], ['pendencias', 'Pendências'], ['recuperacao', 'Recuperação'], ['avisos', 'Avisos']],
  financas: [['tesouraria', 'Tesouraria'], ['caixa', 'Caixa'], ['cobrar', 'Facturas'], ['vendas-stock', 'Vendas e stock'], ['recuperacao', 'Renovações'], ['avisos', 'Avisos']],
  pt: [['hoje', 'Hoje'], ['clientes', 'Clientes'], ['prescricoes', 'Prescrições'], ['pedidos', 'Pedidos'], ['remuneracao', 'Remuneração'], ['actividades', 'Actividades'], ['recomendar', 'Recomendar'], ['recuperacao', 'Clientes em risco'], ['avisos', 'Avisos']],
  dt: [['equipa-tecnica', 'Equipa técnica'], ['casos', 'Casos clínicos'], ['transferencias', 'Transferências'], ['hoje', 'Agenda'], ['avisos', 'Avisos']],
  dono: [['painel', 'Painel'], ['pendencias', 'Pendências'], ['equipa', 'Equipa'], ['actividades', 'Actividades'], ['produtos', 'Produtos e stock'], ['vendas', 'Vendas ao vivo'], ['promocoes', 'Promoções'], ['receitas-perdidas', 'Receitas perdidas'], ['recuperacao', 'Recuperação'], ['filiais', 'Filiais'], ['planos', 'Planos'], ['gestao', 'Gestão'], ['marca', 'Marca'], ['rede', 'Rede'], ['avisos-sms', 'Avisos SMS']],
};

/** Papel por omissão quando se abre um ecrã directamente pelo endereço. */
export const DEFAULT_ROLE: Partial<Record<DRoute, DRole>> = {
  tesouraria: 'financas',
  agenda: 'pt',
  painel: 'dono',
  equipa: 'dono',
  'receitas-perdidas': 'dono',
  filiais: 'dono',
  planos: 'dono',
  gestao: 'dono',
  rede: 'dono',
  'avisos-sms': 'dono',
  marca: 'dono',
  actividades: 'dono',
  produtos: 'dono',
  vendas: 'dono',
  promocoes: 'dono',
  loja: 'rececao',
  visitas: 'rececao',
  'vendas-stock': 'financas',
  recomendar: 'pt',
  hoje: 'pt',
  clientes: 'pt',
  prescricoes: 'pt',
  pedidos: 'pt',
  remuneracao: 'pt',
  'registar-sessao': 'pt',
  'equipa-tecnica': 'dt',
  casos: 'dt',
  transferencias: 'dt',
};

export const HOME: Record<DRole, DRoute> = { rececao: 'rececao', financas: 'tesouraria', pt: 'hoje', dono: 'painel', dt: 'equipa-tecnica' };

export const WHO: Record<DRole, { i: string; n: string; r: string }> = {
  rececao: { i: 'TL', n: 'Teresa Lunda', r: 'Recepção' },
  financas: { i: 'JA', n: 'Jorge Afonso', r: 'Finanças' },
  pt: { i: 'NS', n: 'Nuno Sebastião', r: 'Personal trainer' },
  dono: { i: 'PN', n: 'Paulo Neto', r: 'Dono' },
  dt: { i: 'LP', n: 'Leonor Paím', r: 'Directora técnica' },
};
