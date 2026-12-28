import type { Lang, Style } from './providers.js';

/**
 * Tudo o que a app pode dizer. Cada frase tem uma chave, a expressão e 1 a 4 variantes por língua
 * (para não ouvir sempre a mesma). A app pede pela chave e pelos valores; o texto final é montado aqui.
 *
 * Três tipos:
 *  - fixas ("Pausa.", "Descanso."): iguais para toda a gente, geradas uma vez por língua e voz;
 *  - com números ("Quilómetro 3."): geradas a primeira vez que alguém precisa delas e partilhadas;
 *  - pessoais (`pessoal: true`, "Terminaste, Ana!"): levam o nome; geradas uma vez por nome.
 * Os valores são arredondados (`norm`) para que frases quase iguais partilhem o mesmo áudio.
 */
export type Vars = { nome: string; sexo: 'f' | 'm' | null; outro: string; outroSexo: 'f' | 'm' | null; n: number; total: number; km: number; seg: number; min: number; s: number; pos: number; m: number };
export type VarName = 'n' | 'total' | 'km' | 'seg' | 'min' | 's' | 'pos' | 'm' | 'atleta';
type Fn = (v: Vars) => string;
export type Entry = { estilo: Style; pessoal?: boolean; vars?: VarName[]; norm?: (v: Vars) => void; t: Record<Lang, Fn[]> };

/** Limites de cada valor (o resto é recusado). */
export const RANGE: Record<Exclude<VarName, 'atleta'>, [number, number]> = {
  n: [0, 500], total: [1, 500], km: [0, 500], seg: [0, 86_400], min: [1, 30], s: [0, 59], pos: [1, 1000], m: [0, 1000],
};

const pad = (n: number) => String(n).padStart(2, '0');
const dec = (lang: Lang, x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1).replace('.', lang === 'en' ? '.' : ','));
/** f, m ou neutro conforme o perfil (sem sexo escolhido usa a forma neutra). */
const g = (v: Vars, f: string, m: string, n: string) => (v.sexo === 'f' ? f : v.sexo === 'm' ? m : n);

const UNIT: Record<Lang, { h: [string, string]; min: [string, string]; s: [string, string]; km: [string, string]; m: string; and: string }> = {
  pt: { h: ['hora', 'horas'], min: ['minuto', 'minutos'], s: ['segundo', 'segundos'], km: ['quilómetro', 'quilómetros'], m: 'metros', and: 'e' },
  en: { h: ['hour', 'hours'], min: ['minute', 'minutes'], s: ['second', 'seconds'], km: ['kilometre', 'kilometres'], m: 'metres', and: 'and' },
  fr: { h: ['heure', 'heures'], min: ['minute', 'minutes'], s: ['seconde', 'secondes'], km: ['kilomètre', 'kilomètres'], m: 'mètres', and: 'et' },
  es: { h: ['hora', 'horas'], min: ['minuto', 'minutos'], s: ['segundo', 'segundos'], km: ['kilómetro', 'kilómetros'], m: 'metros', and: 'y' },
};
const pl = (n: number, w: [string, string]) => `${n} ${n === 1 ? w[0] : w[1]}`;

/** "28 minutos e 5 segundos", "1 hora e 3 minutos", "45 segundos". */
export function tempo(lang: Lang, seg: number) {
  const u = UNIT[lang];
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  const s = Math.round(seg % 60);
  const parts = h ? [pl(h, u.h), m ? pl(m, u.min) : ''] : m ? [pl(m, u.min), s ? pl(s, u.s) : ''] : [pl(s, u.s)];
  return parts.filter(Boolean).join(` ${u.and} `);
}
/** "5,2 quilómetros", "800 metros". */
export function distancia(lang: Lang, km: number) {
  const u = UNIT[lang];
  if (km < 1) return `${Math.round(km * 1000)} ${u.m}`;
  return km === 1 ? `1 ${u.km[0]}` : `${dec(lang, km)} ${u.km[1]}`;
}
const ORD: Record<Lang, string[]> = {
  pt: ['primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono', 'décimo'],
  en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'],
  fr: ['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième'],
  es: ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo'],
};
export function ordinal(lang: Lang, n: number) {
  return ORD[lang][n - 1] ?? (lang === 'en' ? `${n}th` : lang === 'fr' ? `${n}e` : `${n}.º`);
}

const roundSeg = (v: Vars) => {
  v.seg = v.seg >= 600 ? Math.round(v.seg / 60) * 60 : v.seg >= 60 ? Math.round(v.seg / 5) * 5 : Math.round(v.seg);
};

export const CATALOG: Record<string, Entry> = {
  // ── Começar e acabar ─────────────────────────────────────────────
  inicio: {
    estilo: 'animado', pessoal: true,
    t: {
      pt: [(v) => `Vamos lá, ${v.nome}. Boa corrida!`, (v) => `Bora, ${v.nome}! Hoje é teu.`, (v) => `Força, ${v.nome}. Começamos.`, (v) => `Bora lá, ${v.nome}! Hoje é para partir tudo.`],
      en: [(v) => `Let's go, ${v.nome}. Have a great run!`, (v) => `Here we go, ${v.nome}! Today is yours.`, (v) => `Alright ${v.nome}, let's start.`],
      fr: [(v) => `C'est parti, ${v.nome}. Bon entraînement !`, (v) => `Allez, ${v.nome} ! Aujourd'hui, c'est à toi.`],
      es: [(v) => `¡Vamos, ${v.nome}! Buen entrenamiento.`, (v) => `¡Allá vamos, ${v.nome}! Hoy es tuyo.`],
    },
  },
  fim: {
    estilo: 'animado', pessoal: true,
    t: {
      pt: [(v) => `Terminaste, ${v.nome}!`, (v) => `Feito, ${v.nome}! Grande corrida.`, (v) => `Boa, ${v.nome}! Missão cumprida.`, (v) => `Já está, ${v.nome}! Bué de bom.`],
      en: [(v) => `You did it, ${v.nome}!`, (v) => `Done, ${v.nome}! Great run.`],
      fr: [(v) => `Bravo, ${v.nome}, c'est fini !`, (v) => `Terminé, ${v.nome} ! Super séance.`],
      es: [(v) => `¡Lo hiciste, ${v.nome}!`, (v) => `¡Hecho, ${v.nome}! Gran entrenamiento.`],
    },
  },
  resumo: {
    estilo: 'caloroso', vars: ['km', 'seg'],
    norm: (v) => {
      v.km = Math.round(v.km * 10) / 10;
      roundSeg(v);
    },
    t: {
      pt: [(v) => `${distancia('pt', v.km)} em ${tempo('pt', v.seg)}.`],
      en: [(v) => `${distancia('en', v.km)} in ${tempo('en', v.seg)}.`],
      fr: [(v) => `${distancia('fr', v.km)} en ${tempo('fr', v.seg)}.`],
      es: [(v) => `${distancia('es', v.km)} en ${tempo('es', v.seg)}.`],
    },
  },
  recorde: {
    estilo: 'animado', pessoal: true,
    t: {
      pt: [(v) => `Novo recorde, ${v.nome}! A tua melhor marca de sempre.`, (v) => `Recorde pessoal, ${v.nome}! Nunca foste tão ${g(v, 'rápida', 'rápido', 'longe')}.`],
      en: [(v) => `New record, ${v.nome}! Your best ever.`],
      fr: [(v) => `Nouveau record, ${v.nome} ! Ta meilleure marque.`],
      es: [(v) => `¡Nuevo récord, ${v.nome}! Tu mejor marca.`],
    },
  },

  // ── Durante a corrida ────────────────────────────────────────────
  km: {
    estilo: 'firme', vars: ['n'],
    t: {
      pt: [(v) => `Quilómetro ${v.n}.`],
      en: [(v) => `Kilometre ${v.n}.`],
      fr: [(v) => `Kilomètre ${v.n}.`],
      es: [(v) => `Kilómetro ${v.n}.`],
    },
  },
  ritmo: {
    estilo: 'neutro', vars: ['min', 's'],
    norm: (v) => {
      v.s = Math.min(55, Math.round(v.s / 5) * 5);
    },
    t: {
      pt: [(v) => (v.s ? `Ritmo de ${v.min} e ${v.s} por quilómetro.` : `Ritmo de ${pl(v.min, UNIT.pt.min)} por quilómetro.`)],
      en: [(v) => `Pace ${v.min}:${pad(v.s)} per kilometre.`],
      fr: [(v) => `Allure de ${v.min} minutes ${v.s ? pad(v.s) : ''} au kilomètre.`.replace('  ', ' ')],
      es: [(v) => `Ritmo de ${v.min} minutos ${v.s ? v.s : ''} por kilómetro.`.replace('  ', ' ')],
    },
  },
  'mais-rapido': {
    estilo: 'animado',
    t: {
      pt: [() => 'Mais rápido que o anterior.', () => 'Estás a acelerar. Boa!', () => 'Melhor que o último quilómetro.', () => 'Estás a voar. Assim é que é!'],
      en: [() => 'Faster than the last one.', () => "You're speeding up. Nice!"],
      fr: [() => 'Plus rapide que le précédent.', () => 'Tu accélères. Bien !'],
      es: [() => 'Más rápido que el anterior.', () => '¡Estás acelerando!'],
    },
  },
  'mais-lento': {
    estilo: 'caloroso',
    t: {
      pt: [() => 'Abrandaste um pouco. Respira e segue.', () => 'Um pouco mais lento. Tu consegues.'],
      en: [() => 'A little slower. Breathe and keep going.', () => 'Slightly slower. You can do this.'],
      fr: [() => 'Un peu plus lent. Respire et continue.'],
      es: [() => 'Un poco más lento. Respira y sigue.'],
    },
  },
  pausa: { estilo: 'calmo', t: { pt: [() => 'Pausa.'], en: [() => 'Paused.'], fr: [() => 'Pause.'], es: [() => 'Pausa.'] } },
  retoma: { estilo: 'firme', t: { pt: [() => 'Continuamos.', () => 'Voltamos a gravar.'], en: [() => "We're back on."], fr: [() => 'On reprend.'], es: [() => 'Seguimos.'] } },
  'gps-fraco': {
    estilo: 'calmo',
    t: {
      pt: [() => 'Perdi o sinal do GPS. Continua, eu guardo o percurso.'],
      en: [() => 'GPS signal lost. Keep going, I am saving your route.'],
      fr: [() => "Signal GPS perdu. Continue, j'enregistre ton parcours."],
      es: [() => 'Perdí la señal del GPS. Sigue, yo guardo el recorrido.'],
    },
  },
  'sem-rede': {
    estilo: 'calmo',
    t: {
      pt: [() => 'Estás sem rede. Guardo tudo e envio depois.'],
      en: [() => "You're offline. I'll save it and send it later."],
      fr: [() => "Tu es hors ligne. J'enregistre et j'envoie plus tard."],
      es: [() => 'Estás sin conexión. Lo guardo y lo envío después.'],
    },
  },

  // ── Shadow ───────────────────────────────────────────────────────
  'sombra-frente': {
    estilo: 'animado', vars: ['seg'], norm: roundSeg,
    t: {
      pt: [(v) => `Estás ${tempo('pt', v.seg)} à frente da tua sombra.`],
      en: [(v) => `You're ${tempo('en', v.seg)} ahead of your shadow.`],
      fr: [(v) => `Tu as ${tempo('fr', v.seg)} d'avance sur ton ombre.`],
      es: [(v) => `Vas ${tempo('es', v.seg)} por delante de tu sombra.`],
    },
  },
  'sombra-atras': {
    estilo: 'firme', vars: ['seg'], norm: roundSeg,
    t: {
      pt: [(v) => `Estás ${tempo('pt', v.seg)} atrás da tua sombra. Acelera!`],
      en: [(v) => `You're ${tempo('en', v.seg)} behind your shadow. Push!`],
      fr: [(v) => `Tu as ${tempo('fr', v.seg)} de retard sur ton ombre. Accélère !`],
      es: [(v) => `Vas ${tempo('es', v.seg)} detrás de tu sombra. ¡Acelera!`],
    },
  },
  'sombra-apanhou': {
    estilo: 'firme',
    t: {
      pt: [() => 'A sombra apanhou-te. Força!', () => 'A sombra passou à frente. Não deixes!'],
      en: [() => 'Your shadow caught you. Go!'],
      fr: [() => "L'ombre t'a rattrapé. Allez !"],
      es: [() => 'La sombra te alcanzó. ¡Vamos!'],
    },
  },
  'sombra-passaste': {
    estilo: 'animado',
    t: {
      pt: [() => 'Passaste a sombra!', () => 'Voltaste à frente da sombra!'],
      en: [() => 'You passed your shadow!'],
      fr: [() => 'Tu as dépassé ton ombre !'],
      es: [() => '¡Pasaste a tu sombra!'],
    },
  },
  'outro-frente': {
    estilo: 'animado', vars: ['atleta'],
    t: { pt: [(v) => `Estás à frente ${v.outroSexo === 'f' ? 'da' : v.outroSexo === 'm' ? 'do' : 'de'} ${v.outro}.`], en: [(v) => `You're ahead of ${v.outro}.`], fr: [(v) => `Tu es devant ${v.outro}.`], es: [(v) => `Vas por delante de ${v.outro}.`] },
  },

  // ── Race ─────────────────────────────────────────────────────────
  'race-posicao': {
    estilo: 'firme', vars: ['pos'],
    t: { pt: [(v) => `Estás em ${ordinal('pt', v.pos)} lugar.`], en: [(v) => `You're in ${ordinal('en', v.pos)} place.`], fr: [(v) => `Tu es ${ordinal('fr', v.pos)}.`], es: [(v) => `Vas en ${ordinal('es', v.pos)} lugar.`] },
  },
  'race-subiste': {
    estilo: 'animado', vars: ['pos'],
    t: { pt: [(v) => `Subiste para ${ordinal('pt', v.pos)} lugar!`], en: [(v) => `Up to ${ordinal('en', v.pos)} place!`], fr: [(v) => `Tu passes ${ordinal('fr', v.pos)} !`], es: [(v) => `¡Subes al ${ordinal('es', v.pos)} lugar!`] },
  },
  'race-passou': {
    estilo: 'firme', vars: ['atleta'],
    t: { pt: [(v) => `${v.outro} passou-te. Responde!`], en: [(v) => `${v.outro} just passed you. Answer back!`], fr: [(v) => `${v.outro} t'a dépassé. Réagis !`], es: [(v) => `${v.outro} te pasó. ¡Responde!`] },
  },
  'race-500': {
    estilo: 'animado',
    t: { pt: [() => 'Últimos quinhentos metros!'], en: [() => 'Final five hundred metres!'], fr: [() => 'Derniers cinq cents mètres !'], es: [() => '¡Últimos quinientos metros!'] },
  },
  'race-resultado': {
    estilo: 'caloroso', pessoal: true, vars: ['pos'],
    t: {
      pt: [(v) => `Ficaste em ${ordinal('pt', v.pos)} lugar, ${v.nome}. Boa prova!`],
      en: [(v) => `You finished ${ordinal('en', v.pos)}, ${v.nome}. Great race!`],
      fr: [(v) => `Tu finis ${ordinal('fr', v.pos)}, ${v.nome}. Belle course !`],
      es: [(v) => `Terminaste en ${ordinal('es', v.pos)} lugar, ${v.nome}. ¡Buena carrera!`],
    },
  },

  // ── Território ───────────────────────────────────────────────────
  'terr-perto': {
    estilo: 'firme', vars: ['m'],
    norm: (v) => {
      v.m = Math.max(10, Math.round(v.m / 10) * 10);
    },
    t: {
      pt: [(v) => `Faltam ${v.m} metros para fechares o círculo.`],
      en: [(v) => `${v.m} metres to close the loop.`],
      fr: [(v) => `Plus que ${v.m} mètres pour fermer la boucle.`],
      es: [(v) => `Faltan ${v.m} metros para cerrar el círculo.`],
    },
  },
  'terr-fechado': {
    estilo: 'animado',
    t: {
      pt: [() => 'Círculo fechado! Termina para conquistar.'],
      en: [() => 'Loop closed! Finish to claim it.'],
      fr: [() => 'Boucle fermée ! Termine pour la conquérir.'],
      es: [() => '¡Círculo cerrado! Termina para conquistarlo.'],
    },
  },
  'terr-conquistado': {
    estilo: 'animado', pessoal: true,
    t: {
      pt: [(v) => `Território conquistado, ${v.nome}! Esta zona agora é tua.`],
      en: [(v) => `Territory claimed, ${v.nome}! This area is yours now.`],
      fr: [(v) => `Territoire conquis, ${v.nome} ! Cette zone est à toi.`],
      es: [(v) => `¡Territorio conquistado, ${v.nome}! Esta zona ahora es tuya.`],
    },
  },

  // ── Temporizador ─────────────────────────────────────────────────
  tres: { estilo: 'firme', t: { pt: [() => 'Três.'], en: [() => 'Three.'], fr: [() => 'Trois.'], es: [() => 'Tres.'] } },
  dois: { estilo: 'firme', t: { pt: [() => 'Dois.'], en: [() => 'Two.'], fr: [() => 'Deux.'], es: [() => 'Dos.'] } },
  um: { estilo: 'firme', t: { pt: [() => 'Um.'], en: [() => 'One.'], fr: [() => 'Un.'], es: [() => 'Uno.'] } },
  trabalho: { estilo: 'animado', t: { pt: [() => 'Trabalho!', () => 'Vai!', () => 'Agora!'], en: [() => 'Work!', () => 'Go!'], fr: [() => 'Effort !', () => 'Go !'], es: [() => '¡Trabajo!', () => '¡Ya!'] } },
  descanso: { estilo: 'calmo', t: { pt: [() => 'Descanso.', () => 'Descansa. Respira fundo.'], en: [() => 'Rest.', () => 'Rest. Breathe deep.'], fr: [() => 'Repos.', () => 'Repos. Respire.'], es: [() => 'Descanso.', () => 'Descansa. Respira hondo.'] } },
  ronda: {
    estilo: 'firme', vars: ['n', 'total'],
    t: { pt: [(v) => `Ronda ${v.n} de ${v.total}.`], en: [(v) => `Round ${v.n} of ${v.total}.`], fr: [(v) => `Tour ${v.n} sur ${v.total}.`], es: [(v) => `Ronda ${v.n} de ${v.total}.`] },
  },
  ultima: {
    estilo: 'animado',
    t: { pt: [() => 'Última ronda, dá tudo!', () => 'É a última. Tudo o que tens!'], en: [() => 'Last round, give it everything!'], fr: [() => 'Dernier tour, donne tout !'], es: [() => '¡Última ronda, dalo todo!'] },
  },
  'treino-feito': {
    estilo: 'animado', pessoal: true,
    t: {
      pt: [(v) => `Corrida concluída, ${v.nome}! Orgulho.`, (v) => `Acabou, ${v.nome}. ${g(v, 'Estiveste incrível', 'Estiveste incrível', 'Grande trabalho')}.`],
      en: [(v) => `Run complete, ${v.nome}! Proud of you.`],
      fr: [(v) => `Séance terminée, ${v.nome} ! Bravo.`],
      es: [(v) => `¡Entrenamiento hecho, ${v.nome}! Orgullo.`],
    },
  },
  // ── Comunidade e momentos únicos ─────────────────────────────────
  'estafeta-vez': {
    estilo: 'animado', pessoal: true,
    t: { pt: [(v) => `É a tua vez, ${v.nome}!`], en: [(v) => `It's your turn, ${v.nome}!`], fr: [(v) => `C'est ton tour, ${v.nome} !`], es: [(v) => `¡Te toca, ${v.nome}!`] },
  },
  'boas-vindas': {
    estilo: 'caloroso', pessoal: true,
    t: {
      pt: [(v) => `Olá, ${v.nome}. ${g(v, 'Bem-vinda', 'Bem-vindo', 'Já estás')} ao MUNTU RUN. Vamos correr juntos.`.replace('Já estás ao', 'Já estás no')],
      en: [(v) => `Hi ${v.nome}. Welcome to MUNTU RUN. Let's run together.`],
      fr: [(v) => `Salut ${v.nome}. Bienvenue chez MUNTU RUN. On court ensemble.`],
      es: [(v) => `Hola, ${v.nome}. ${g(v, 'Bienvenida', 'Bienvenido', 'Te damos la bienvenida')} a MUNTU RUN. Corramos juntos.`],
    },
  },
  pontos: {
    estilo: 'caloroso', vars: ['n'],
    t: { pt: [(v) => `Trocaste ${v.n} pontos. Bom proveito!`], en: [(v) => `You traded ${v.n} points. Enjoy!`], fr: [(v) => `Tu as échangé ${v.n} points. Profite !`], es: [(v) => `Cambiaste ${v.n} puntos. ¡Disfrútalo!`] },
  },
  'nome-teste': {
    estilo: 'caloroso', pessoal: true,
    t: { pt: [(v) => `${v.nome}. É assim que se diz o teu nome?`], en: [(v) => `${v.nome}. Is that how you say your name?`], fr: [(v) => `${v.nome}. C'est bien comme ça qu'on dit ton prénom ?`], es: [(v) => `${v.nome}. ¿Así se dice tu nombre?`] },
  },
};
