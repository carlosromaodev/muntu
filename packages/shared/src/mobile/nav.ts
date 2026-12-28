import { Role } from '../data/mobile';

/** Separadores de cada papel no telemóvel (iguais ao desenho). */
export const TABS: Record<Role, { route: string; label: string }[]> = {
  membro: [
    { route: 'acesso', label: 'Acesso' },
    { route: 'actividades', label: 'Actividades' },
    { route: 'pt', label: 'PT' },
    { route: 'loja', label: 'Loja' },
    { route: 'conta', label: 'Conta' },
  ],
  rececao: [
    { route: 'entradas', label: 'Entradas' },
    { route: 'visitas', label: 'Visitas' },
    { route: 'membros', label: 'Membros' },
    { route: 'loja', label: 'Loja' },
    { route: 'avisos', label: 'Avisos' },
  ],
  financas: [
    { route: 'resumo', label: 'Resumo' },
    { route: 'cobrancas', label: 'Cobranças' },
    { route: 'vendas', label: 'Vendas' },
    { route: 'avisos', label: 'Avisos' },
    { route: 'turno', label: 'Turno' },
  ],
  pt: [
    { route: 'agenda', label: 'Agenda' },
    { route: 'clientes', label: 'Clientes' },
    { route: 'actividades', label: 'Actividades' },
    { route: 'loja', label: 'Loja' },
    { route: 'avisos', label: 'Avisos' },
  ],
  dono: [
    { route: 'painel', label: 'Painel' },
    { route: 'equipa', label: 'Equipa' },
    { route: 'stock', label: 'Stock' },
    { route: 'promocoes', label: 'Promoções' },
    { route: 'conta', label: 'Conta' },
  ],
  dt: [
    { route: 'casos', label: 'Casos' },
    { route: 'equipa', label: 'Equipa' },
    { route: 'agenda', label: 'Agenda' },
    { route: 'avisos', label: 'Avisos' },
  ],
};

/** Ecrã inicial de cada papel. */
export const home = (r: Role) => `/${r}/${TABS[r][0]!.route}` as const;

export const HOME_LABEL: Record<Role, string> = { membro: 'Acesso', rececao: 'Entradas', financas: 'Resumo', pt: 'Agenda', dono: 'Painel', dt: 'Casos' };
