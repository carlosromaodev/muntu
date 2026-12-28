/** Funções num grupo (GR6C) e o que cada uma pode fazer. */
export const GROUP_ROLES = ['dono', 'admin', 'tesoureiro', 'capitao', 'treinador', 'membro'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const PERMS = ['aprovar', 'cobrar', 'caixa', 'pagarFornecedores', 'isentar', 'treinos', 'planos', 'moderar', 'gerir'] as const;
export type Perm = (typeof PERMS)[number];

/** Por omissão (o admin pode mudar o que o tesoureiro, o capitão e o treinador fazem). */
export const DEFAULT_PERMS: Record<GroupRole, Perm[]> = {
  dono: [...PERMS],
  admin: [...PERMS],
  tesoureiro: ['cobrar', 'caixa', 'pagarFornecedores', 'isentar'],
  capitao: ['aprovar', 'treinos', 'moderar'],
  treinador: ['treinos', 'planos'],
  membro: [],
};
/** Pagar fornecedores sem aprovação até este valor (GR6C). */
export const SUPPLIER_LIMIT_KZ = 100_000;

export const ROLE_LABEL: Record<GroupRole, string> = { dono: 'Admin', admin: 'Admin', tesoureiro: 'Tesoureiro', capitao: 'Capitão', treinador: 'Treinador', membro: 'Membro' };

export function permsOf(role: string, custom: Partial<Record<string, Perm[]>> = {}): Perm[] {
  if (role === 'dono' || role === 'admin') return [...PERMS];
  return custom[role] ?? DEFAULT_PERMS[role as GroupRole] ?? [];
}
export const can = (role: string | undefined | null, perm: Perm, custom?: Partial<Record<string, Perm[]>>) => !!role && permsOf(role, custom).includes(perm);
/** Funções que mandam no grupo como um todo (convidar grupos, GvG, aprovar entradas). */
export const STAFF = ['dono', 'admin', 'capitao'];
