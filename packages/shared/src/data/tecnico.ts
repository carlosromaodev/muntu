/** Treino técnico (PT, instrutor e director técnico) e visitas de experiência (Telas MP, MV, T e PT2/PT3). */

export type AgKind = 'sessao' | 'aula' | 'turno' | 'conflito' | 'aval' | 'falta' | 'ferias' | 'subst';
export const AG_KIND: Record<AgKind, { l: string; bg: string; fg: string }> = {
  sessao: { l: 'Sessão', bg: '#1d1c1a', fg: '#fbfaf7' },
  aula: { l: 'Aula', bg: '#c8640c', fg: '#1d1c1a' },
  turno: { l: 'Turno', bg: '#ebe6d6', fg: '#1d1c1a' },
  conflito: { l: 'Conflito', bg: '#f7e1de', fg: '#b42318' },
  aval: { l: 'Avaliação', bg: '#e3efe6', fg: '#2e7d4f' },
  falta: { l: 'Falta', bg: '#f5ecd0', fg: '#7a5800' },
  ferias: { l: 'Férias', bg: '#f4f1ea', fg: '#6b675f' },
  subst: { l: 'Substituição', bg: '#e8e1f0', fg: '#5b3f8c' },
};

/** Agenda única de hoje (mp1). */
export const AG_TODAY: { id: string; h: string; t: string; s: string; k: AgKind; st?: 'feita' | 'faltou' }[] = [
  { id: 'a1', h: '07:00', t: 'Turno de sala', s: 'Até 13:00 · Talatona', k: 'turno' },
  { id: 'a2', h: '07:30', t: 'Kátia Muondo', s: 'Força · sessão 6 de 8', k: 'sessao', st: 'feita' },
  { id: 'a3', h: '09:00', t: 'Funcional 45', s: 'Sala 2 · 14 de 18 inscritos', k: 'aula' },
  { id: 'a4', h: '10:00', t: 'Edson Mateus', s: 'Hipertrofia · 2 de 12', k: 'sessao', st: 'faltou' },
  { id: 'a5', h: '18:00', t: 'Joana Kiala + Délcio Ngola', s: 'Duas marcações à mesma hora', k: 'conflito' },
];

/** Semana (pt2 / t1): dia → hora → [rótulo, tipo]. */
export const WEEK_DAYS_PT = ['Seg 28', 'Ter 29', 'Qua 30', 'Qui 31', 'Sex 1', 'Sáb 2'];
export const WEEK_HOURS = ['07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19'];
export const WEEK_GRID: Record<string, [string, AgKind][]> = {
  '07': [['Kátia M.', 'sessao'], ['', 'sessao'], ['Kátia M.', 'sessao'], ['', 'sessao'], ['Kátia M.', 'sessao'], ['', 'sessao']],
  '08': [['Edson M.', 'sessao'], ['', 'sessao'], ['Funcional · subst.', 'subst'], ['', 'sessao'], ['Mário S.', 'sessao'], ['', 'sessao']],
  '10': [['Rosa K. · faltou', 'falta'], ['', 'sessao'], ['', 'sessao'], ['Edson M. · faltou', 'falta'], ['Paulo J.', 'sessao'], ['', 'sessao']],
  '11': [['', 'sessao'], ['Avaliação', 'aval'], ['', 'sessao'], ['', 'sessao'], ['', 'sessao'], ['Sara D.', 'sessao']],
  '14': [['Turno sala', 'turno'], ['', 'sessao'], ['Turno sala', 'turno'], ['', 'sessao'], ['', 'sessao'], ['', 'sessao']],
  '15': [['', 'sessao'], ['Turno sala', 'turno'], ['', 'sessao'], ['Turno sala', 'turno'], ['', 'sessao'], ['', 'sessao']],
  '17': [['Joana K.', 'sessao'], ['', 'sessao'], ['Joana K.', 'sessao'], ['', 'sessao'], ['', 'sessao'], ['', 'sessao']],
  '18': [['Funcional', 'aula'], ['Celso P.', 'sessao'], ['Funcional', 'aula'], ['Conflito', 'conflito'], ['Funcional', 'aula'], ['', 'sessao']],
};

/** Precisa de ti (mp2 / t1). */
export const NEEDS = [
  { k: 'Faltaram', n: 2, l: 'Faltaram esta semana', items: [{ i: 'EM', n: 'Edson Mateus', s: 'Faltou hoje 10:00 · 2.ª falta', a: 'Mensagem' }] },
  { k: 'Avaliação em atraso', n: 1, l: 'Avaliações em atraso', items: [{ i: 'JK', n: 'Joana Kiala', s: 'Última há 94 dias · prazo 90', a: 'Marcar' }] },
  { k: 'Plano para rever', n: 2, l: 'Planos para rever', items: [{ i: 'KM', n: 'Kátia Muondo', s: 'Plano v3 com 6 semanas · carga estagnou', a: 'Rever' }] },
  { k: 'Sem contacto', n: 3, l: 'Sem contacto há 14+ dias', items: [{ i: 'MS', n: 'Mário Sebastião', s: '21 dias sem sessão nem mensagem', a: 'Ligar' }] },
];

/** Exercícios da prescrição (versão actual) e registo de sessão. */
export type Ex = { n: string; sets: string; reps: string; load: string; kg: number; up: string; down: string; changed?: boolean };
export const PRESC: Record<'v3' | 'v2' | 'v1', { label: string; note: string; ex: Ex[] }> = {
  v3: {
    label: 'V3 · actual',
    note: 'Alterado por Nuno Sebastião a 19 Set · agachamento de 57,5 para 62,5 kg; peso morto romeno entrou no lugar do convencional por dor lombar ligeira (sessão 4).',
    ex: [
      { n: 'Agachamento com barra', sets: '4', reps: '6–8', load: '62,5 kg', kg: 62.5, up: '+2,5 kg se RPE ≤ 7', down: 'Goblet 20 kg', changed: true },
      { n: 'Supino com halteres', sets: '4', reps: '8–10', load: '2 × 18 kg', kg: 18, up: '+2 kg ao completar 10', down: 'Flexões inclinadas' },
      { n: 'Remada sentada', sets: '3', reps: '10–12', load: '45 kg', kg: 45, up: '+5 kg a cada 2 semanas', down: 'Banda elástica' },
      { n: 'Peso morto romeno', sets: '3', reps: '8', load: '50 kg', kg: 50, up: 'Manter · técnica', down: 'Ponte de glúteos', changed: true },
      { n: 'Prancha', sets: '3', reps: '45 s', load: 'Peso corporal', kg: 0, up: '+15 s', down: 'Prancha nos joelhos' },
    ],
  },
  v2: {
    label: 'V2 · 8 Ago',
    note: 'Alterado por Nuno Sebastião a 8 Ago · aumentou volume no supino.',
    ex: [
      { n: 'Agachamento com barra', sets: '4', reps: '8', load: '57,5 kg', kg: 57.5, up: '+2,5 kg/semana', down: 'Goblet 16 kg' },
      { n: 'Supino com halteres', sets: '4', reps: '8', load: '2 × 16 kg', kg: 16, up: '+2 kg/2 sem.', down: 'Flexões inclinadas' },
      { n: 'Remada sentada', sets: '3', reps: '10', load: '40 kg', kg: 40, up: '+1 rep/semana', down: 'Banda elástica' },
      { n: 'Peso morto', sets: '3', reps: '6', load: '60 kg', kg: 60, up: '+5 kg', down: 'Peso morto romeno' },
    ],
  },
  v1: {
    label: 'V1 · 3 Jul',
    note: 'Plano inicial depois da avaliação de 3 Jul.',
    ex: [
      { n: 'Agachamento goblet', sets: '3', reps: '10', load: '16 kg', kg: 16, up: '+4 kg', down: 'Agachamento à caixa' },
      { n: 'Flexões inclinadas', sets: '3', reps: '10', load: 'Peso corporal', kg: 0, up: 'Baixar a inclinação', down: 'Flexões na parede' },
      { n: 'Remada com elástico', sets: '3', reps: '12', load: 'Banda média', kg: 0, up: 'Banda forte', down: 'Banda leve' },
    ],
  },
};
/** Evolução do agachamento (kg) nas sessões 1 a 6. */
export const SQUAT = [50, 52.5, 55, 57.5, 60, 62.5];

/** Remuneração do mês (mp5 / t4): origem, regra, quantidade, unitário, total. */
export const PAY_LINES: [string, string, string, string, number][] = [
  ['Sessões individuais', '70% do preço da sessão', '42', '3 500 Kz', 147000],
  ['Sessões oferecidas', 'Pagas a 50% · aprovadas pelo dono', '3', '2 500 Kz', 7500],
  ['Aulas de grupo', 'Valor fixo por aula', '12', '3 000 Kz', 36000],
  ['Substituição', 'Aula HIIT de Leonor Paím · 21 Out', '1', '3 000 Kz', 3000],
  ['Comissão produtos', '5% de 329 000 Kz', '11', '—', 16450],
  ['Avaliações', 'Valor fixo', '3', '2 000 Kz', 6000],
  ['Aluguer de espaço', 'Não aplicável · contrato de prestação', '—', '—', 0],
  ['Faltas sem aviso', 'Cliente paga · PT recebe 50%', '2', '1 750 Kz', 3500],
  ['Retenção na fonte', '6,5% sobre prestação de serviços', '—', '—', -4800],
];
export const PAY_TIME: [string, string][] = [
  ['Sessões', '42 h'],
  ['Aulas', '12 h'],
  ['Administrativo', '8 h · não remunerado'],
  ['Formação', '4 h · paga a 50%'],
];

/** Substitutos para transferir um cliente (mp6). */
export const SUBS = [
  { i: 'LP', n: 'Leonor Paím', s: 'Livre nos 4 horários · força' },
  { i: 'RM', n: 'Rui Manuel', s: 'Livre em 2 de 4' },
];
export const SHARE_ITEMS: [string, boolean, boolean][] = [
  ['Plano v3 e histórico de cargas', true, true],
  ['Notas das últimas 3 sessões', true, true],
  ['Nota de saúde · joelho', true, true],
  ['Medições e fotos', false, true],
  ['Pagamentos', false, false],
];

/** Casos do director técnico (mp7 / t5). */
export type Caso = { id: string; n: string; tag: string; tone: 'bad' | 'warn' | 'accent'; d: string; pt: string; st: 'rever' | 'enc' | 'fech' };
export const CASOS: Caso[] = [
  { id: 'c1', n: 'Joana Kiala', tag: 'Sintoma', tone: 'bad', d: 'Dor no ombro em 2 sessões seguidas', pt: 'Nuno Sebastião', st: 'rever' },
  { id: 'c2', n: 'Hélder Pinto', tag: 'Condição clínica', tone: 'warn', d: 'Hipertensão · objectivo perder peso', pt: 'Leonor Paím', st: 'rever' },
  { id: 'c3', n: 'Ana Domingos', tag: 'Adaptar plano', tone: 'accent', d: 'Gravidez 18 semanas', pt: 'Nuno Sebastião', st: 'rever' },
  { id: 'c4', n: 'Rosa Kiala', tag: 'Condição clínica', tone: 'warn', d: 'Falta declaração médica para alta intensidade', pt: 'Marta Lopes', st: 'enc' },
  { id: 'c5', n: 'Edson Mateus', tag: 'Sintoma', tone: 'bad', d: 'Desconforto no joelho direito', pt: 'Nuno Sebastião', st: 'enc' },
];

/** Equipa técnica (t5). */
export const TEAM_TEC = [
  { i: 'NS', n: 'Nuno Sebastião', f: 'Talatona', r: 'PT', occ: '86%', cli: '14', av: '2', pl: '4', st: 'Conflito Qui', tone: 'warn' as const },
  { i: 'LP', n: 'Leonor Paím', f: 'Talatona', r: 'PT · DT', occ: '72%', cli: '11', av: '0', pl: '1', st: 'OK', tone: 'ok' as const },
  { i: 'HC', n: 'Hugo Cardoso', f: 'Kilamba', r: 'Instrutor', occ: '91%', cli: '—', av: '—', pl: '—', st: 'Sobrecarga', tone: 'bad' as const },
  { i: 'ML', n: 'Marta Lopes', f: 'Kilamba', r: 'PT', occ: '64%', cli: '9', av: '4', pl: '5', st: 'Atrasos', tone: 'warn' as const },
  { i: 'RF', n: 'Rui Fortes', f: 'Maianga', r: 'PT', occ: '—', cli: '8', av: '3', pl: '4', st: 'Férias', tone: 'neutral' as const },
];

/** Registo de acessos a dados de saúde (t6). */
export const ACCESS_LOG = [
  ['Hoje 08:05', 'Leonor Paím', 'Abriu prescrição v3', 'Transferência temporária'],
  ['Hoje 09:12', 'Nuno Sebastião', 'Viu restrição de saúde', 'Sessão marcada'],
  ['Ontem 18:34', 'Edson Mateus', 'Deu consentimento', '—'],
] as const;

/** Visitas e experiências (mv4 / t7). */
export type VisitSt = 'chegou' | 'confirmada' | 'por-confirmar' | 'lembrete' | 'dt';
export const VISIT_ST: Record<VisitSt, { l: string; tone: 'ok' | 'warn' | 'neutral' | 'bad' | 'ink' }> = {
  chegou: { l: 'Chegou', tone: 'ok' },
  confirmada: { l: 'Confirmada', tone: 'ink' },
  'por-confirmar': { l: 'Por confirmar', tone: 'warn' },
  lembrete: { l: 'Lembrete enviado', tone: 'neutral' },
  dt: { l: 'Sinalizar DT', tone: 'bad' },
};
export type Visit = { id: string; h: string; i: string; n: string; tel: string; k: 'Visita guiada' | 'Aula experimental' | 'Avaliação'; goal: string; with: string; st: VisitSt };
export const VISITS: Visit[] = [
  { id: 'v1', h: '10:00', i: 'SN', n: 'Sílvia Neto', tel: '923 118 776', k: 'Visita guiada', goal: 'Perder peso', with: 'Teresa Lunda', st: 'confirmada' },
  { id: 'v2', h: '11:30', i: 'BG', n: 'Bruno Gomes', tel: '925 440 210', k: 'Avaliação', goal: 'Ganhar massa', with: 'Nuno Sebastião', st: 'confirmada' },
  { id: 'v3', h: '17:00', i: 'CS', n: 'Carla Simões', tel: '931 002 554', k: 'Aula experimental', goal: 'Condição física', with: 'Funcional · Leonor', st: 'lembrete' },
  { id: 'v4', h: '18:30', i: 'PA', n: 'Pedro Amaral', tel: '924 780 019', k: 'Visita guiada', goal: 'Reabilitação', with: 'Teresa Lunda', st: 'dt' },
  { id: 'v5', h: '19:00', i: 'AP', n: 'Ana Pacheco', tel: '926 301 488', k: 'Aula experimental', goal: 'Ganhar massa', with: 'HIIT · Nuno', st: 'por-confirmar' },
];
export const GOALS = ['Perder peso', 'Ganhar massa', 'Saúde e mobilidade', 'Preparar prova'];
export const TRY_KINDS = [
  { v: 'visita', l: 'Visita guiada', d: '20 min com a recepção · grátis' },
  { v: 'aula', l: 'Aula experimental', d: 'Funcional 45 min · grátis' },
  { v: 'aval', l: 'Avaliação física', d: '30 min com PT · 8 000 Kz, descontada se te inscreveres' },
] as const;
