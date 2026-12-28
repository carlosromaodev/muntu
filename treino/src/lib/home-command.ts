/** O botão tem uma fonte de verdade: histórico de corridas e avisos reais da API.
 * Estar perto de outro território não significa estar sob ataque. */
export type HomeActivity = { id: string; desporto: string };
export type HomeNotice = { id: string; tipo: string; titulo: string; texto: string; quando: string; lido: boolean };
export type HomeCommand = { kind: 'first' | 'run' | 'defend'; label: string; description: string; route: '/correr' | '/territorio/fechar' };
export function homeCommand(activities: HomeActivity[] | null, notices: HomeNotice[] | null, pending: number, online: boolean): HomeCommand {
  const loss = online && notices?.find(n => n.tipo === 'territorio_perdido' && !n.lido);
  if (loss) return { kind: 'defend', label: 'Defender o teu território', description: 'Há um novo aviso de perda territorial.', route: '/territorio/fechar' };
  if (online && activities !== null && !activities.some(a => a.desporto === 'corrida') && pending === 0) {
    return { kind: 'first', label: 'Iniciar primeira corrida', description: 'Cada conquista começa aqui.', route: '/correr' };
  }
  return { kind: 'run', label: 'Iniciar corrida', description: online ? 'Regista o teu próximo percurso.' : 'Grava por GPS, mesmo sem rede.', route: '/correr' };
}
