/**
 * Catálogo de conquistas (RW2). O desenho fala em 48; aqui estão as que o
 * servidor já sabe verificar. Cada uma é um teste sobre factos da pessoa.
 */
export type Facts = { runs: number; km: number; races: number; terr: number; prs: number; streak: number };
export type Achievement = { code: string; n: string; title: string; cat: 'consistencia' | 'evolucao' | 'equipa' | 'territorio'; test: (f: Facts) => boolean };

export const ACHIEVEMENTS: Achievement[] = [
  { code: 'primeira-corrida', n: '1', title: '1.ª corrida', cat: 'consistencia', test: (f) => f.runs >= 1 },
  { code: '10-km', n: '10', title: '10 km acumulados', cat: 'consistencia', test: (f) => f.km >= 10 },
  { code: '100-km', n: '100', title: '100 km acumulados', cat: 'consistencia', test: (f) => f.km >= 100 },
  { code: '4-semanas', n: '4', title: '4 semanas seguidas', cat: 'consistencia', test: (f) => f.streak >= 4 },
  { code: '12-semanas', n: '12', title: '12 semanas seguidas', cat: 'consistencia', test: (f) => f.streak >= 12 },
  { code: 'recorde', n: 'PR', title: 'Recorde pessoal', cat: 'evolucao', test: (f) => f.prs >= 1 },
  { code: '5-recordes', n: '5', title: '5 recordes pessoais', cat: 'evolucao', test: (f) => f.prs >= 5 },
  { code: 'primeira-competicao', n: '1', title: '1.ª competição', cat: 'equipa', test: (f) => f.races >= 1 },
  { code: '5-competicoes', n: '5', title: '5 competições', cat: 'equipa', test: (f) => f.races >= 5 },
  { code: 'primeiro-territorio', n: '1', title: '1.º território', cat: 'territorio', test: (f) => f.terr >= 1 },
  { code: '10-territorios', n: '10', title: '10 círculos fechados', cat: 'territorio', test: (f) => f.terr >= 10 },
];
