/** Planos da MUNTU para os ginásios e dados da consola de operação (MUNTU Telas Gestão). */

export type GymPlan = 'base' | 'impulso' | 'forca' | 'tita';

/** Planos que o ginásio escolhe ao criar conta (dn3 / ap) e que a operação gere (g5). */
export const GYM_PLANS: { id: GymPlan; n: string; d: string; p: number; per: string; short: string; feats: string[]; colors: number; gyms: number; best?: boolean }[] = [
  { id: 'base', n: 'Base', d: 'Para experimentar sem compromisso.', p: 0, per: 'para sempre', short: '1 filial · até 50 membros · marca MUNTU', feats: ['1 filial · até 50 membros', 'Entradas por QR e cobranças', 'Nome do ginásio na app', 'Interface e marca MUNTU'], colors: 1, gyms: 38 },
  { id: 'impulso', n: 'Impulso', d: 'Para um ginásio que está a arrancar.', p: 48999, per: 'Kz / mês', short: '1 filial · 300 membros · logo no cartão · 3 cores', feats: ['1 filial · até 300 membros', 'Logotipo no cartão de acesso', '3 cores da paleta MUNTU', 'Selo "com MUNTU" visível'], colors: 3, gyms: 51 },
  { id: 'forca', n: 'Força', d: 'Para ginásios em crescimento.', p: 69000, per: 'Kz / mês', short: '3 filiais · 1 500 membros · logo em toda a app · 6 cores', feats: ['Até 3 filiais · 1 500 membros', 'Logotipo e nome em toda a app dos membros', '6 cores da paleta MUNTU', 'SMS e facturas com o nome do ginásio'], colors: 6, gyms: 39, best: true },
  { id: 'tita', n: 'Titã', d: 'Para redes que querem marca própria.', p: 89999, per: 'Kz / mês', short: 'Ilimitado · marca branca sem MUNTU em nenhuma tela', feats: ['Filiais e membros ilimitados', 'Marca branca · sem MUNTU em nenhuma tela', 'Logotipo também na app da equipa', 'Todas as cores · domínio próprio'], colors: 99, gyms: 14 },
];
export const planOf = (id: GymPlan) => GYM_PLANS.find((p) => p.id === id)!;

/** O que cada plano personaliza (dn4 / ab): [rótulo, plano mínimo]. */
export const PERSONALIZA: [string, GymPlan][] = [
  ['Cartão de acesso', 'impulso'],
  ['App dos membros', 'forca'],
  ['SMS e facturas', 'forca'],
  ['App da equipa', 'tita'],
  ['Sem marca MUNTU', 'tita'],
];
const RANK: Record<GymPlan, number> = { base: 0, impulso: 1, forca: 2, tita: 3 };
export const planHas = (p: GymPlan, min: GymPlan) => RANK[p] >= RANK[min];

/* ——— Consola de operação MUNTU ——— */

export type GymSt = 'activo' | 'teste' | 'falhou' | 'suspenso';
export const GYM_ST: Record<GymSt, { l: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' }> = {
  activo: { l: 'Activo', tone: 'ok' },
  teste: { l: 'Em teste', tone: 'warn' },
  falhou: { l: 'Pagamento falhou', tone: 'bad' },
  suspenso: { l: 'Suspenso', tone: 'neutral' },
};

export const GYMS: { id: string; i: string; n: string; city: string; plan: GymPlan; fil: number; mem: number; st: GymSt; last: string }[] = [
  { id: 'mf', i: 'MF', n: 'Mwangolé Fit', city: 'Luanda', plan: 'forca', fil: 3, mem: 1243, st: 'activo', last: 'Hoje' },
  { id: 'rn', i: 'RN', n: 'Rede Ngola Fit', city: 'Luanda', plan: 'tita', fil: 7, mem: 4812, st: 'activo', last: 'Hoje' },
  { id: 'kf', i: 'KF', n: 'Kilamba Força', city: 'Luanda', plan: 'forca', fil: 2, mem: 860, st: 'falhou', last: 'Há 2 dias' },
  { id: 'ag', i: 'AG', n: 'Atlântico Gym', city: 'Benguela', plan: 'base', fil: 1, mem: 42, st: 'teste', last: 'Ontem' },
  { id: 'hp', i: 'HP', n: 'Huambo Power', city: 'Huambo', plan: 'impulso', fil: 1, mem: 296, st: 'activo', last: 'Hoje' },
  { id: 'lb', i: 'LB', n: 'Lobito Box Club', city: 'Lobito', plan: 'impulso', fil: 1, mem: 188, st: 'suspenso', last: 'Há 21 dias' },
  { id: 'cf', i: 'CF', n: 'Cabinda Fitness', city: 'Cabinda', plan: 'forca', fil: 2, mem: 1020, st: 'activo', last: 'Hoje' },
];
export const GYM_COUNTS = { todos: 142, activo: 128, teste: 9, falhou: 3, suspenso: 2 };

/** Receita recorrente (milhões de Kz), Nov a Out. */
export const MRR = [7.1, 7.3, 7.6, 7.9, 8.1, 8.4, 8.6, 8.8, 9.0, 9.2, 9.27, 9.84];
export const MRR_M = ['Nov', 'Dez', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out'];

export const ATTENTION = [
  { i: 'KF', n: 'Kilamba Força', s: 'Luanda · Força', st: 'Pagamento falhou 2×', tone: 'bad' as const, since: 'Há 6 dias', v: '69 000 Kz', act: 'Contactar' },
  { i: 'AG', n: 'Atlântico Gym', s: 'Benguela · Base', st: 'Teste termina amanhã', tone: 'warn' as const, since: '14 dias de teste', v: '—', act: 'Ligar' },
  { i: 'RN', n: 'Rede Ngola Fit', s: 'Luanda · Titã', st: 'API perto do limite', tone: 'warn' as const, since: 'Hoje 08:12', v: '94% do limite', act: 'Ver uso' },
];

export const MT_INVOICES = [
  ['MT 2026/1042', 'Out', 69000],
  ['MT 2026/0918', 'Set', 69000],
  ['MT 2026/0807', 'Ago', 48999],
  ['MT 2026/0699', 'Jul', 48999],
] as const;

export const USAGE = [
  ['Filiais', 3, 3, '3 de 3'],
  ['Membros', 1243, 1500, '1 243 de 1 500'],
  ['SMS em Outubro', 4120, 6000, '4 120 de 6 000'],
  ['Pedidos à API hoje', 2310, 10000, '2 310 de 10 000'],
] as const;

export const DUNNING = [
  ['1.ª tentativa falhou', 3, 'Nova tentativa automática em 3 dias'],
  ['2.ª tentativa falhou', 2, 'SMS e email ao dono'],
  ['Aviso de suspensão', 1, 'Suspende a 5 Nov se não pagar'],
  ['Suspensos', 0, 'Membros mantêm o acesso por 7 dias'],
] as const;

export type Overdue = { id: string; i: string; n: string; plan: string; fac: string; meio: string; v: number; tries: number; st: 'aviso' | 'tentar' | 'suspenso' };
export const OVERDUE: Overdue[] = [
  { id: 'kf', i: 'KF', n: 'Kilamba Força', plan: 'Força', fac: 'MT 2026/1051', meio: 'Express', v: 69000, tries: 2, st: 'aviso' },
  { id: 'cf', i: 'CF', n: 'Cabinda Fitness', plan: 'Força', fac: 'MT 2026/1060', meio: 'Referência', v: 69000, tries: 1, st: 'tentar' },
  { id: 'hp', i: 'HP', n: 'Huambo Power', plan: 'Impulso', fac: 'MT 2026/1063', meio: 'Express', v: 48999, tries: 1, st: 'tentar' },
  { id: 'lb', i: 'LB', n: 'Lobito Box Club', plan: 'Impulso', fac: 'MT 2026/0977', meio: 'Referência', v: 48999, tries: 3, st: 'suspenso' },
];

export const LIMITS: [string, string, string, string, string][] = [
  ['Filiais', '1', '1', '3', 'Ilimitado'],
  ['Membros', '50', '300', '1 500', 'Ilimitado'],
  ['Personalização', 'Nome', 'Logo no cartão', 'Logo na app', 'Marca branca'],
  ['SMS incluídos', '—', '1 000', '6 000', '20 000'],
  ['Acesso à API', '—', '—', 'Leitura', 'Leitura e escrita'],
  ['Loja e stock', '—', '1 armazém', 'Por filial', 'Por filial + transferências'],
];

export const PROMO_CODES = [
  { c: 'LANCA26', on: true, d: '−20% durante 3 meses · Impulso e Força', uses: 23 },
  { c: 'REDE4', on: true, d: '4.ª filial grátis 6 meses · Titã', uses: 2 },
  { c: 'VERAO25', on: false, d: '−15% anual · Todos', uses: 61 },
];

/** Pedidos à API por hora (milhares). */
export const API_HOURS = [1.2, 0.8, 0.5, 0.4, 0.6, 3.1, 14.2, 18.9, 12.4, 9.8, 8.6, 8.1, 9.4, 8.8, 7.9, 7.4, 8.2, 11.6, 13.8, 10.2, 7.1, 4.4, 2.9, 1.7];

export type ApiKey = { id: string; i: string; n: string; s: string; gym: string; key: string; perm: string; req: string; last: string; warn?: boolean };
export const API_KEYS: ApiKey[] = [
  { id: 'k1', i: 'Ic', n: 'Integração contabilidade', s: 'Primavera ERP', gym: 'Rede Ngola Fit', key: 'mk_live_••••8f2a', perm: 'Leitura e escrita', req: '94 120', last: 'Perto do limite', warn: true },
  { id: 'k2', i: 'Sd', n: 'Site do ginásio', s: 'Reservas online', gym: 'Mwangolé Fit', key: 'mk_live_••••19cd', perm: 'Leitura', req: '2 310', last: 'Há 2 min' },
  { id: 'k3', i: 'CT', n: 'Catracas Talatona', s: 'Controlo de acesso', gym: 'Mwangolé Fit', key: 'mk_live_••••a07e', perm: 'Entradas', req: '1 488', last: 'Há 10 s' },
];

export const SMS_ROUTES = [
  { n: 'Unitel', s: 'Rota principal', st: 'Operacional', ok: true, pct: 98 },
  { n: 'Africell', s: 'Atraso médio de 40 s', st: 'Lento', ok: false, pct: 91 },
  { n: 'Movicel', s: 'Rota de reserva', st: 'Operacional', ok: true, pct: 97 },
];
export const PAY_ROUTES = [
  { n: 'Multicaixa Express', s: '12 840 confirmações', st: 'Operacional', ok: true, pct: 99 },
  { n: 'Referências EMIS', s: '2 104 pagamentos', st: 'Operacional', ok: true, pct: 100 },
  { n: 'TPA', s: 'Fecho às 23:00', st: 'Operacional', ok: true, pct: 100 },
];

export type Ticket = { id: string; gym: string; t: string; pr: 'Alta' | 'Média' | 'Baixa'; who: string | null; role?: string; h: string };
export const TICKETS: Ticket[] = [
  { id: '#4821', gym: 'Kilamba Força', t: 'Catraca não lê o QR depois da actualização', pr: 'Alta', who: 'Rui Tomás', role: 'Técnico', h: '2 h' },
  { id: '#4819', gym: 'Mwangolé Fit', t: 'Importar planilha de 1 200 membros', pr: 'Média', who: 'Ana Lemos', role: 'Operações', h: '3 h' },
  { id: '#4817', gym: 'Atlântico Gym', t: 'Como activar a marca do ginásio', pr: 'Baixa', who: null, h: '5 h' },
  { id: '#4812', gym: 'Rede Ngola Fit', t: 'Webhook de pagamentos devolve erro 500', pr: 'Alta', who: 'Rui Tomás', role: 'Técnico', h: '7 h' },
];
