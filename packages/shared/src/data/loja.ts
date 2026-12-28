/** Loja, stock e promoções (MUNTU Telas Mobile ML1–ML13 e Telas Web L1–L5). */

export type Cat = 'bebidas' | 'snacks' | 'suplementos' | 'acessorios';
export const CATS: { v: Cat; l: string }[] = [
  { v: 'bebidas', l: 'Bebidas' },
  { v: 'snacks', l: 'Snacks' },
  { v: 'suplementos', l: 'Suplementos' },
  { v: 'acessorios', l: 'Acessórios' },
];

/**
 * Produto: preço e custo em Kz, stock por filial, mínimo de reposição.
 * `promo` é o preço com promoção (quando há); `kind` separa "para treinar" de "para consumir" na app.
 */
export type Product = {
  id: string;
  n: string;
  short: string;
  cat: Cat;
  kind: 'treino' | 'consumo';
  p: number;
  cost: number;
  stock: { talatona: number; kilamba: number; maianga: number };
  min: number;
  tag?: string;
  promo?: { p: number; l: string };
  opts?: string[];
  d?: string;
  rec?: boolean;
};

export const PRODUCTS: Product[] = [
  { id: 'agua', n: 'Água 0,5 L', short: 'Água', cat: 'bebidas', kind: 'consumo', p: 150, cost: 60, stock: { talatona: 48, kilamba: 60, maianga: 30 }, min: 12, tag: '0,5 L', promo: { p: 150, l: 'Leva 2 por 250' } },
  { id: 'iso', n: 'Isotónica 500 ml', short: 'Isotónica', cat: 'bebidas', kind: 'consumo', p: 900, cost: 310, stock: { talatona: 24, kilamba: 9, maianga: 12 }, min: 24, tag: '500 ml', rec: true },
  { id: 'barra', n: 'Barra proteica', short: 'Barra', cat: 'snacks', kind: 'consumo', p: 900, cost: 520, stock: { talatona: 36, kilamba: 20, maianga: 6 }, min: 20, tag: '20 g' },
  { id: 'whey', n: 'Whey protein 2 kg', short: 'Whey 2 kg', cat: 'suplementos', kind: 'consumo', p: 42000, cost: 29500, stock: { talatona: 4, kilamba: 11, maianga: 3 }, min: 5, tag: '2 kg', promo: { p: 37800, l: 'Veteranos · −10%' } },
  { id: 'creatina', n: 'Creatina 300 g', short: 'Creatina', cat: 'suplementos', kind: 'consumo', p: 18500, cost: 12000, stock: { talatona: 0, kilamba: 2, maianga: 1 }, min: 4, tag: '300 g' },
  { id: 'massa', n: 'Ganho de massa 3 kg', short: 'Ganho de massa', cat: 'suplementos', kind: 'consumo', p: 38000, cost: 26000, stock: { talatona: 7, kilamba: 4, maianga: 2 }, min: 3, tag: '3 kg', promo: { p: 34200, l: 'Veteranos · −10%' } },
  { id: 'cinto', n: 'Cinto de levantamento', short: 'Cinto', cat: 'acessorios', kind: 'treino', p: 12500, cost: 7200, stock: { talatona: 3, kilamba: 1, maianga: 0 }, min: 2, tag: 'M', rec: true, opts: ['S · 65–80', 'M · 80–95', 'L · 95–110'], d: 'Couro, fecho de fivela. Protege a zona lombar nas cargas mais pesadas.' },
  { id: 'luvas', n: 'Luvas de treino', short: 'Luvas', cat: 'acessorios', kind: 'treino', p: 6000, cost: 3100, stock: { talatona: 11, kilamba: 6, maianga: 4 }, min: 4, tag: 'S·M·L', opts: ['S', 'M', 'L'] },
  { id: 'faixas', n: 'Faixas elásticas', short: 'Faixas', cat: 'acessorios', kind: 'treino', p: 6900, cost: 3600, stock: { talatona: 9, kilamba: 5, maianga: 2 }, min: 3, tag: '3 níveis' },
  { id: 'garrafa', n: 'Garrafa MUNTU', short: 'Garrafa', cat: 'acessorios', kind: 'treino', p: 3500, cost: 1400, stock: { talatona: 12, kilamba: 8, maianga: 5 }, min: 4, tag: '750 ml' },
  { id: 'toalha', n: 'Toalha Mwangolé', short: 'Toalha', cat: 'acessorios', kind: 'treino', p: 4500, cost: 2100, stock: { talatona: 22, kilamba: 10, maianga: 7 }, min: 10, tag: '40 × 80' },
];
export const product = (id: string) => PRODUCTS.find((p) => p.id === id)!;
export const priceOf = (p: Product) => p.promo?.p ?? p.p;

/** Indicado para o treino de hoje (plano do PT). */
export const TODAY_PLAN = { pt: 'Hélder Costa', plan: 'Pernas A', for: [['Agachamento livre', '4 × 8 · 60 kg'], ['Peso morto romeno', '3 × 10 · 40 kg']] as [string, string][] };

/** Promoções para o membro (ML3). */
export const MY_PROMOS = [
  { id: 'renova', k: 'Renovação · até 15 Nov', t: '−15% no Rede Mensal por 3 meses', d: 'Renova agora e pagas 38 250 Kz por mês em vez de 45 000.', a: 'Renovar', to: '/pagamento' },
  { id: 'pack', k: 'PT · Nuno Sebastião', t: 'Pack 8 sessões com avaliação grátis', d: '64 000 Kz. A avaliação física vale 8 000 Kz.', a: 'Reservar', to: '/membro/pt' },
  { id: 'whey', k: 'Loja', t: '−10% em whey e ganho de massa', d: 'Para membros com 6 meses ou mais. Aplica-se sozinho.', a: 'Ver na loja', to: '/membro/loja' },
];

/** Histórico de compras do membro (ML10). */
export const PURCHASES = [
  { h: 'Hoje · 09:44 · Recepção', m: 'Multicaixa', l: [['2 × Água 1,5 L', 600], ['1 × Barra proteica', 1200]] as [string, number][], t: 1800, disc: '' },
  { h: '28 Out · 18:20 · App', m: 'Referência', l: [['1 × Whey 1 kg · baunilha', 20700]] as [string, number][], t: 20700, disc: '−10%' },
  { h: '21 Out · 07:15 · Recepção', m: 'Dinheiro', l: [['1 × Isotónica', 900]] as [string, number][], t: 900, disc: '' },
];

/** Desafio pago com prémios (ML11 / ML13). */
export const PAID_CHALLENGE = {
  t: '30 dias de força',
  d: 'Desafio da gestão · 3 Nov a 3 Dez · 4 treinos por semana com registo na catraca e avaliação final com PT.',
  fee: 5000,
  cap: 50,
  taken: 34,
  closes: '2 Nov',
  prizes: [
    ['1º', 'Whey 2 kg · chocolate', 'Produto do stock · 3 reservados'],
    ['2º–3º', '−50% na mensalidade de Dezembro', 'Desconto no plano'],
    ['Todos', '−10% na loja durante 30 dias', 'Quem cumprir 16 treinos'],
  ] as [string, string, string][],
  how: 'Ranking por treinos validados na catraca e melhoria na avaliação final. Os prémios são entregues na recepção depois do fecho.',
};

/** Encomenda do fornecedor a receber (ML5). */
export const DELIVERY = {
  ref: 'NutriAngola FT 882',
  lines: [
    { id: 'whey', n: 'Whey protein 2 kg', ordered: 12, got: 12, val: 'Ago 2027' },
    { id: 'iso', n: 'Bebida isotónica', ordered: 48, got: 48, val: 'Jan 2027' },
    { id: 'creatina', n: 'Creatina 300 g', ordered: 12, got: 10, val: 'Mar 2027' },
  ],
};

/** Clientes do PT a quem recomendar (ML6 / L5). */
export const REC_CLIENTS = [
  { i: 'EM', n: 'Edson Mateus', s: 'Hipertrofia · sessão 2 de 12' },
  { i: 'KM', n: 'Kátia Muondo', s: 'Força · sessão 6 de 8' },
  { i: 'JK', n: 'Joana Kiala', s: 'Força · sessão 7 de 8' },
];
export const MY_RECS = [
  ['KM', 'Kátia Muondo', 'Whey protein 2 kg', true],
  ['JK', 'Joana Kiala', 'Bebida isotónica', true],
  ['MS', 'Mário Sebastião', 'Barra proteica', false],
] as const;

/** Promoções do ginásio (L2 / ML7 / ML8). */
export type PromoSt = 'activa' | 'agendada' | 'aprovar' | 'terminada';
export type Promo = { id: string; n: string; d: string; to: 'Planos' | 'Serviços' | 'Produtos'; pub: string; st: PromoSt; uses: string; rev: string; who?: string };
export const PROMOS: Promo[] = [
  { id: 'nov', n: 'Novembro forte', d: '−15% no Rede Mensal por 3 meses', to: 'Planos', pub: 'Membros em risco', st: 'activa', uses: '41 usos', rev: '1 845 000 Kz' },
  { id: 'pack', n: 'Pack PT 8 + avaliação', d: 'Avaliação física grátis', to: 'Serviços', pub: 'Todos', st: 'activa', uses: '12 usos', rev: '768 000 Kz' },
  { id: 'agua', n: 'Leva 2 águas', d: '2 por 250 Kz', to: 'Produtos', pub: 'Todos', st: 'activa', uses: '310 usos', rev: '38 750 Kz' },
  { id: 'whey', n: 'Whey para veteranos', d: '−10% com 6+ meses', to: 'Produtos', pub: 'Membros com 6+ meses', st: 'agendada', uses: 'Começa 1 Nov', rev: '—' },
  { id: 'bf', n: 'Black Friday', d: '−25% inscrição + 1.º mês', to: 'Planos', pub: 'Novos membros', st: 'aprovar', uses: 'Proposta por Jorge', rev: '—', who: 'Jorge propõe −25% na inscrição e no 1.º mês, de 27 a 30 Nov.' },
  { id: 'verao', n: 'Verão 2026', d: '−20% anual', to: 'Planos', pub: 'Todos', st: 'terminada', uses: '88 usos', rev: '4 120 000 Kz' },
];
export const PROMO_ST: Record<PromoSt, { l: string; tone: 'ok' | 'warn' | 'accent' | 'neutral' }> = {
  activa: { l: 'Activa', tone: 'ok' },
  agendada: { l: 'Agendada', tone: 'warn' },
  aprovar: { l: 'Por aprovar', tone: 'accent' },
  terminada: { l: 'Terminada', tone: 'neutral' },
};
export const PROMO_TYPES = [
  { v: 'pct', l: 'Desconto %' },
  { v: 'fixo', l: 'Valor fixo' },
  { v: 'pack', l: 'Pack' },
  { v: 'levax', l: 'Leva X' },
] as const;

/** Vendas de hoje (ML9, ML12, L2). */
export const SALES_TODAY = [
  { h: '09:44', who: 'Kátia Muondo', items: '2 Água 1,5 L · Barra proteica', fil: 'Talatona', m: 'Multicaixa', v: 1800 },
  { h: '09:39', who: 'Délcio Ngola', items: 'Whey 1 kg · baunilha', fil: 'App', m: 'Referência', v: 23000 },
  { h: '09:31', who: 'Balcão', items: 'Isotónica', fil: 'Kilamba', m: 'Dinheiro', v: 900 },
  { h: '09:26', who: 'Ana Domingos', items: 'Água 0,5 L · Toalha', fil: 'Talatona', m: 'TPA', v: 2300 },
  { h: '09:18', who: 'Edson Mateus', items: 'Creatina 300 g', fil: 'Maianga', m: 'TPA', v: 14500 },
  { h: '09:12', who: 'Balcão', items: '2 Isotónica', fil: 'Talatona', m: 'Dinheiro', v: 1800 },
  { h: '09:04', who: 'Luísa Tomás', items: 'Barra proteica', fil: 'App', m: 'Multicaixa', v: 1200 },
  { h: '08:57', who: 'Paulo Jorge', items: 'Água 1,5 L', fil: 'Kilamba', m: 'Dinheiro', v: 300 },
];
export const TOP_SOLD = [
  { n: 'Água 1,5 L', s: '38 un · 11 400 Kz', tag: '' },
  { n: 'Isotónica', s: '21 un · 18 900 Kz', tag: '' },
  { n: 'Barra proteica', s: '14 un · 16 800 Kz', tag: 'Stock baixo' },
  { n: 'Whey 1 kg', s: '3 un · 69 000 Kz', tag: '−10%' },
  { n: 'Creatina 300 g', s: '1 un · 14 500 Kz', tag: '' },
];
export const BY_CAT: [string, number][] = [
  ['Suplementos', 46],
  ['Bebidas', 30],
  ['Snacks', 16],
  ['Acessórios', 8],
];
/** Vendas por hora (milhares de Kz), 07h a 23h. */
export const SALES_HOURS = [3.2, 6.8, 9.4, 4.1, 2.2, 5.6, 3.9, 2.8, 2.1, 4.2, 6.9, 8.8, 5.4, 2.6, 1.8, 0.9, 0.4];
export const SALES_BY_FIL: [string, number][] = [
  ['Talatona', 28400],
  ['Kilamba', 14100],
  ['Maianga', 5850],
];
export const RESTOCK = [
  { id: 'creatina', n: 'Creatina 300 g', s: 'Esgotado há 2 dias · vende 6 por semana', a: 'Encomendar 12' },
  { id: 'whey', n: 'Whey protein 2 kg', s: '4 de 5 · Kilamba tem 11', a: 'Transferir 4 do Kilamba' },
  { id: 'iso', n: 'Bebida isotónica', s: '9 de 24 · vende 40 por semana', a: 'Encomendar 48' },
];

/** Movimentos de stock (L4). */
export type MoveKind = 'entrada' | 'venda' | 'transf' | 'perda';
export const MOVES: { d: string; k: MoveKind; m: string; p: string; f: string; q: string; v: number }[] = [
  { d: '30 Out', k: 'entrada', m: 'Entrada · NutriAngola FT 882', p: 'Whey protein 2 kg', f: 'Talatona', q: '+12', v: 354000 },
  { d: '30 Out', k: 'venda', m: 'Venda #1102', p: 'Água 0,5 L', f: 'Talatona', q: '−2', v: 250 },
  { d: '29 Out', k: 'transf', m: 'Transferência', p: 'Whey protein 2 kg', f: 'Kilamba → Talatona', q: '4', v: 118000 },
  { d: '28 Out', k: 'perda', m: 'Perda · validade', p: 'Barra proteica', f: 'Maianga', q: '−14', v: 7280 },
  { d: '28 Out', k: 'perda', m: 'Contagem · diferença', p: 'Bebida isotónica', f: 'Kilamba', q: '−3', v: 930 },
];
export const MARGIN_BY_CAT: [string, number][] = [
  ['Bebidas', 58],
  ['Snacks', 42],
  ['Acessórios', 53],
  ['Suplementos', 31],
];
