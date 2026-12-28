import { MemoryGymPort, type GymMembership, type GymPlan } from './gym.port.js';

/**
 * Ginásio de demonstração para desenvolvimento, quando o Treinos não está
 * ligado a um MUNTU Ginásio real (GINASIO_API_URL vazio). Qualquer número é
 * membro do "Mwangolé Fit" em Talatona, com plano do PT e máquinas com QR.
 * Nunca se usa em produção.
 */
export const DEV_GYM_ID = '0193f000-0000-7000-8000-00000000a001';

const MACHINES = [
  { codigo: 'MW-LP01', nome: 'Leg press 45°', zona: 'Pernas', musculos: ['Quadríceps', 'Glúteos', 'Isquiotibiais'], dicas: ['Pés à largura dos ombros, a meio da plataforma.', 'Desce até os joelhos fazerem 90°.', 'Expira ao empurrar.'], erros: ['Tirar a lombar do encosto.', 'Bloquear os joelhos no fim.'] },
  { codigo: 'MW-CE02', nome: 'Cadeira extensora', zona: 'Pernas', musculos: ['Quadríceps'], dicas: ['Joelho alinhado com o eixo da máquina.', 'Sobe em 1 s, desce em 3 s.'], erros: ['Balançar o corpo para subir o peso.'] },
  { codigo: 'MW-PU03', nome: 'Puxada à frente', zona: 'Costas', musculos: ['Grande dorsal', 'Bíceps'], dicas: ['Puxa a barra até ao peito, cotovelos para baixo.', 'Peito aberto, ombros longe das orelhas.'], erros: ['Puxar atrás da nuca.', 'Inclinar demasiado para trás.'] },
  { codigo: 'MW-SU04', nome: 'Supino máquina', zona: 'Peito', musculos: ['Peitoral', 'Tríceps', 'Deltóide anterior'], dicas: ['Pegas à altura do meio do peito.', 'Omoplatas juntas e encostadas.'], erros: ['Esticar os cotovelos de golpe.'] },
  { codigo: 'MW-RE05', nome: 'Remada sentada', zona: 'Costas', musculos: ['Grande dorsal', 'Rombóides'], dicas: ['Costas direitas, puxa com os cotovelos.', 'Junta as omoplatas no fim.'], erros: ['Arredondar as costas ao voltar.'] },
];

export class DevGymPort extends MemoryGymPort {
  constructor() {
    super();
    for (const m of MACHINES) this.machines.set(`${DEV_GYM_ID}:${m.codigo}`, m);
    this.days.set(DEV_GYM_ID, {
      agora: 38,
      estado: 'calmo',
      pico: { hora: '18:30', pessoas: 96 },
      quotaPagaAte: null,
      treinosMes: 0,
      aulas: [
        { id: 'aula-0700', hora: '07:00', nome: 'Funcional', vagas: 20, inscritos: 12, espera: 0, professor: 'Hélder' },
        { id: 'aula-1830', hora: '18:30', nome: 'Spinning', vagas: 24, inscritos: 24, espera: 3, professor: 'Joana' },
        { id: 'aula-1930', hora: '19:30', nome: 'Arena ao vivo · Remo 500 m', vagas: 30, inscritos: 14, espera: 0, professor: null, arena: true },
      ],
    });
  }
  override async today(gymId: string, phone: string) {
    // Lotação a variar com a hora (mais cheio ao fim da tarde).
    const d = await super.today(gymId, phone);
    if (!d) return null;
    const h = new Date(Date.now() + 3_600_000).getUTCHours();
    const agora = Math.round(20 + 76 * Math.exp(-((h - 18.5) ** 2) / 6));
    return { ...d, agora, estado: agora < 45 ? 'calmo' : agora < 80 ? 'normal' : 'cheio' } as const;
  }
  override async membershipByPhone(phone: string): Promise<GymMembership | null> {
    return this.members.get(phone) ?? { gymId: DEV_GYM_ID, gymName: 'Mwangolé Fit', city: 'Luanda · Talatona', membersCount: 412, plan: 'Mensal', trainer: 'Paulo Manuel' };
  }
  override async planFor(phone: string): Promise<GymPlan | null> {
    const p = this.plans.get(phone);
    if (p) return p;
    // A semana em curso: os dias antes de hoje feitos, hoje "hoje", o resto por fazer.
    const today = (new Date(Date.now() + 3_600_000).getUTCDay() + 6) % 7; // 0 = segunda, hora de Luanda
    const days = [
      ['Segunda', 'Pernas A · leg press, extensora, agachamento'],
      ['Terça', 'Corrida fácil · 6 km a 6:00/km'],
      ['Quarta', 'Costas e bíceps · puxada, remada'],
      ['Quinta', 'Intervalos · 6 × 800 m'],
      ['Sexta', 'Peito e ombros · supino, elevações'],
      ['Sábado', 'Corrida longa · 12 km'],
    ] as const;
    return {
      treinador: 'Paulo Manuel',
      semana: 3,
      semanas: 8,
      dias: days.map(([dia, titulo], i) => ({ dia, titulo, estado: i < today ? 'feito' : i === today ? 'hoje' : 'por_fazer' })),
    };
  }
}
