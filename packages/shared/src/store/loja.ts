import { create } from 'zustand';
import { PRODUCTS, PROMOS, Promo, priceOf, product } from '../data/loja';

type Fil = 'talatona' | 'kilamba' | 'maianga';

/** Estado da loja: carrinho do membro, venda no balcão, stock e promoções (partilhado entre ecrãs). */
type Loja = {
  cart: Record<string, number>;
  orders: { id: string; t: number; paid: boolean }[];
  addCart: (id: string, d?: number) => void;
  clearCart: () => void;
  placeOrder: (paid: boolean) => string;

  counter: Record<string, number>;
  addCounter: (id: string, d?: number) => void;
  clearCounter: () => void;
  saleSeq: number;

  stock: Record<string, Record<Fil, number>>;
  receive: (lines: { id: string; q: number }[]) => void;
  transfer: (id: string, from: Fil, to: Fil, q: number) => void;
  sell: (lines: Record<string, number>, fil?: Fil) => void;

  promos: Promo[];
  decidePromo: (id: string, ok: boolean) => void;
  addPromo: (p: Promo) => void;

  paidChallenge: boolean;
  joinPaid: () => void;

  sentRecs: string[];
  sendRec: (client: string) => void;
};

/** Desconto da promoção "leva 2" para a água e preço de veterano nos outros. */
export function lineTotal(id: string, q: number) {
  const p = product(id);
  if (id === 'agua') return Math.floor(q / 2) * 250 + (q % 2) * p.p;
  return priceOf(p) * q;
}
export const lineFull = (id: string, q: number) => product(id).p * q;
export function cartTotals(c: Record<string, number>) {
  const ids = Object.keys(c).filter((k) => c[k]! > 0);
  const total = ids.reduce((a, id) => a + lineTotal(id, c[id]!), 0);
  const full = ids.reduce((a, id) => a + lineFull(id, c[id]!), 0);
  return { ids, total, full, saved: full - total, n: ids.reduce((a, id) => a + c[id]!, 0) };
}

const bump = (o: Record<string, number>, id: string, d: number) => {
  const n = Math.max(0, (o[id] ?? 0) + d);
  const x = { ...o };
  if (n) x[id] = n;
  else delete x[id];
  return x;
};

export const useLoja = create<Loja>((set, get) => ({
  cart: { cinto: 1, iso: 1 },
  orders: [],
  addCart: (id, d = 1) => set((s) => ({ cart: bump(s.cart, id, d) })),
  clearCart: () => set({ cart: {} }),
  placeOrder: (paid) => {
    const { total } = cartTotals(get().cart);
    const id = `EN ${4820 + get().orders.length + 1}`;
    set((s) => ({ orders: [{ id, t: total, paid }, ...s.orders], cart: {} }));
    return id;
  },

  counter: { agua: 2, barra: 1 },
  addCounter: (id, d = 1) => set((s) => ({ counter: bump(s.counter, id, d) })),
  clearCounter: () => set({ counter: {} }),
  saleSeq: 1102,

  stock: Object.fromEntries(PRODUCTS.map((p) => [p.id, { ...p.stock }])),
  receive: (lines) =>
    set((s) => {
      const st = { ...s.stock };
      lines.forEach(({ id, q }) => (st[id] = { ...st[id]!, talatona: st[id]!.talatona + q }));
      return { stock: st };
    }),
  transfer: (id, from, to, q) =>
    set((s) => {
      const cur = s.stock[id]!;
      const n = Math.min(q, cur[from]);
      return { stock: { ...s.stock, [id]: { ...cur, [from]: cur[from] - n, [to]: cur[to] + n } } };
    }),
  sell: (lines, fil = 'talatona') =>
    set((s) => {
      const st = { ...s.stock };
      Object.entries(lines).forEach(([id, q]) => (st[id] = { ...st[id]!, [fil]: Math.max(0, st[id]![fil] - q) }));
      return { stock: st, saleSeq: s.saleSeq + 1 };
    }),

  promos: PROMOS,
  decidePromo: (id, ok) => set((s) => ({ promos: s.promos.map((p) => (p.id === id ? { ...p, st: ok ? 'agendada' : 'terminada', uses: ok ? 'Começa 27 Nov' : 'Recusada' } : p)) })),
  addPromo: (p) => set((s) => ({ promos: [p, ...s.promos] })),

  paidChallenge: false,
  joinPaid: () => set({ paidChallenge: true }),

  sentRecs: [],
  sendRec: (client) => set((s) => ({ sentRecs: [client, ...s.sentRecs] })),
}));
