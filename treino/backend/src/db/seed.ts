/**
 * Dados de exemplo de Luanda (hipotéticos, mas com lugares, ritmos e calendário
 * plausíveis): 12 atletas, 6 semanas de actividades com GPS, território do mês,
 * grupos, corridas abertas, uma estafeta, um Chase e catálogo.
 *
 *   npm run seed            (usa DATABASE_URL, por omissão o PGlite em .data/treinos)
 *
 * Os dados de corrida entram pela API para respeitar as regras de território, pontos,
 * marcas e privacidade. O catálogo de parceiros entra directamente na base de dados.
 */
import { createApp } from '../app.js';
import { luandaDate, luandaInstant } from '../common/clock.js';
import { uuidv7 } from '../common/ids.js';
import { loadEnv } from '../config/env.js';
import { one, rows } from './database.js';
import { sql } from 'drizzle-orm';

type Pt = [number, number, number, number?];
type LL = [number, number];

/** Lugares reais de Luanda (centros aproximados). */
export const PLACES = {
  talatona: [-8.917, 13.183] as LL,
  kilamba: [-8.997, 13.273] as LL,
  marginal: [-8.812, 13.234] as LL,
  ilha: [-8.792, 13.218] as LL,
  morroBento: [-8.896, 13.196] as LL,
  benfica: [-8.95, 13.164] as LL,
  miramar: [-8.805, 13.223] as LL,
  alvalade: [-8.833, 13.24] as LL,
  camama: [-8.937, 13.233] as LL,
};
type Place = keyof typeof PLACES;

const ATHLETES: { nome: string; tel: string; sexo: 'f' | 'm'; ano: number; cor: string; casa: Place; ritmo: number; nivel: 0 | 1 | 2; objectivo: number }[] = [
  { nome: 'Ana Domingos', tel: '923100001', sexo: 'f', ano: 1994, cor: '#2f6f8f', casa: 'talatona', ritmo: 292, nivel: 2, objectivo: 4 },
  { nome: 'Nelson Kiala', tel: '923100002', sexo: 'm', ano: 1990, cor: '#4d8a5a', casa: 'talatona', ritmo: 278, nivel: 2, objectivo: 5 },
  { nome: 'Joana Mateus', tel: '923100003', sexo: 'f', ano: 1998, cor: '#7a4f9a', casa: 'morroBento', ritmo: 335, nivel: 1, objectivo: 3 },
  { nome: 'Bruno Lopes', tel: '923100004', sexo: 'm', ano: 1986, cor: '#a8842a', casa: 'kilamba', ritmo: 305, nivel: 1, objectivo: 3 },
  { nome: 'Mário Neto', tel: '923100005', sexo: 'm', ano: 1979, cor: '#b5536f', casa: 'marginal', ritmo: 318, nivel: 1, objectivo: 4 },
  { nome: 'João Sebastião', tel: '923100006', sexo: 'm', ano: 1992, cor: '#3f4f9a', casa: 'kilamba', ritmo: 262, nivel: 2, objectivo: 5 },
  { nome: 'Edna Cardoso', tel: '923100007', sexo: 'f', ano: 1996, cor: '#2f8f86', casa: 'ilha', ritmo: 344, nivel: 1, objectivo: 3 },
  { nome: 'Paulo Manuel', tel: '923100008', sexo: 'm', ano: 1983, cor: '#4d8a5a', casa: 'talatona', ritmo: 285, nivel: 2, objectivo: 4 },
  { nome: 'Luísa Gaspar', tel: '923100009', sexo: 'f', ano: 2000, cor: '#b5536f', casa: 'alvalade', ritmo: 372, nivel: 0, objectivo: 2 },
  { nome: 'Hélder Tavares', tel: '923100010', sexo: 'm', ano: 1975, cor: '#a8842a', casa: 'benfica', ritmo: 330, nivel: 1, objectivo: 3 },
  { nome: 'Rosa Fernandes', tel: '923100011', sexo: 'f', ano: 1988, cor: '#7a4f9a', casa: 'camama', ritmo: 356, nivel: 0, objectivo: 3 },
  { nome: 'Kátia Neves', tel: '923100012', sexo: 'f', ano: 1993, cor: '#2f8f86', casa: 'miramar', ritmo: 300, nivel: 1, objectivo: 4 },
];

const CATALOG: [string, string, 'parceiro', number, number | null][] = [
  ['Água Pura', 'Pack de 6 garrafas de 1,5 L', 'parceiro', 400, 120],
  ['Sumos da Ilha', 'Sumo natural depois da corrida', 'parceiro', 250, null],
  ['Corre Luanda (loja)', '15 % em sapatilhas de corrida', 'parceiro', 1500, 40],
  ['Fisio Talatona', 'Sessão de massagem desportiva', 'parceiro', 1800, 10],
];

/* ───────── gerador determinista (a mesma semente dá os mesmos dados) ───────── */
let seedN = 20261101;
const rnd = () => ((seedN = (seedN * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]!;

const M_PER_DEG = (6_371_008.8 * Math.PI) / 180;
const dLat = (m: number) => m / M_PER_DEG;
const dLng = (m: number, lat: number) => m / (M_PER_DEG * Math.cos((lat * Math.PI) / 180));

/** Volta fechada à volta de um centro (forma irregular, como um quarteirão), a `pace` s/km. */
function loop(c: LL, r: number, pace: number, hr: number): Pt[] {
  const k1 = 0.12 + rnd() * 0.1;
  const ph = rnd() * Math.PI * 2;
  const shape = (a: number) => r * (1 + k1 * Math.sin(3 * a + ph));
  // perímetro aproximado
  let per = 0;
  let prev: LL | null = null;
  const N = 400;
  const pos = (a: number): LL => [c[0] + dLat(shape(a) * Math.sin(a)), c[1] + dLng(shape(a) * Math.cos(a), c[0])];
  for (let i = 0; i <= N; i++) {
    const p = pos((i / N) * 2 * Math.PI);
    if (prev) per += Math.hypot((p[0] - prev[0]) * M_PER_DEG, (p[1] - prev[1]) * M_PER_DEG * Math.cos((c[0] * Math.PI) / 180));
    prev = p;
  }
  const total = (per / 1000) * pace;
  const pts: Pt[] = [];
  for (let t = 0; t < total; t += 5) {
    const p = pos((t / total) * 2 * Math.PI);
    pts.push([round6(p[0]), round6(p[1]), Math.round(t), Math.round(hr + 8 * Math.sin(t / 200))]);
  }
  const s = pos(0);
  pts.push([round6(s[0]), round6(s[1]), Math.round(total), hr]);
  return pts;
}

/** Ida e volta numa direcção (Marginal, avenidas), `km` no total. */
function outBack(c: LL, km: number, pace: number, hr: number, bearing: number): Pt[] {
  const half = (km * 1000) / 2;
  const pts: Pt[] = [];
  const total = km * pace;
  for (let t = 0; t <= total; t += 5) {
    const d = (t / total) * km * 1000;
    const along = d <= half ? d : km * 1000 - d;
    const side = d <= half ? 6 : -6; // o regresso pelo outro passeio
    const lat = c[0] + dLat(along * Math.cos(bearing) + side * Math.sin(bearing));
    const lng = c[1] + dLng(along * Math.sin(bearing) - side * Math.cos(bearing), c[0]);
    pts.push([round6(lat), round6(lng), Math.round(t), Math.round(hr + 6 * Math.sin(t / 180))]);
  }
  return pts;
}
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * Dados das telas novas (carteira, grupo com quota e horários, media kit), também para bases já
 * criadas antes: carteira com 50 000 Kz para cada conta de exemplo e o grupo de Talatona completo.
 */
async function extras(database: Awaited<ReturnType<typeof createApp>>['database']) {
  const done = await one(database.db, sql`SELECT 1 FROM wallet_entries WHERE kind = 'exemplo' LIMIT 1`);
  if (done) return;
  const users = await rows<{ id: string; name: string }>(database.db, sql`SELECT id, name FROM users WHERE phone LIKE '9231000%'`);
  for (const u of users)
    await database.db.execute(sql`INSERT INTO wallet_entries (id, owner, amount, status, kind, title, sub, ref) VALUES (${uuidv7()}, ${`u:${u.id}`}, 50000, 'disponivel', 'exemplo', 'Carregamento', 'Saldo de exemplo', ${`MT-EX-${u.id.slice(-5)}`})`);
  const g = await one<{ id: string }>(database.db, sql`SELECT id FROM groups WHERE name = 'Corredores de Talatona'`);
  if (g) {
    await database.db.execute(sql`
      UPDATE groups SET sport = 'corrida', city = 'Luanda', base = 'Belas Shopping', lat = ${PLACES.talatona[0]}, lng = ${PLACES.talatona[1]}, levels = '{iniciante,intermedio,avancado}',
        description = 'Corremos às terças e quintas, 06:00. Há ritmo para ti.', fee_kz = 5000, free_weeks = 2, waiver = true, slug = 'talatona6am',
        schedules = ${JSON.stringify([{ dia: 'Ter', hora: '06:00', local: 'Belas Shopping', treino: '8 km · Z2' }, { dia: 'Qui', hora: '06:00', local: 'Marginal', treino: 'Intervalos 6×800 m' }, { dia: 'Sáb', hora: '07:00', local: 'Talatona', treino: 'Longão 16 km' }])}::jsonb,
        pace_groups = ${JSON.stringify([{ nome: 'A', de: '4:45', ate: '5:15' }, { nome: 'B', de: '5:15', ate: '6:00' }, { nome: 'C', de: '6:00', ate: '7:00' }])}::jsonb,
        rules = ${JSON.stringify([{ t: 'Pontualidade', s: 'Saída às 06:00 em ponto. Esperamos 5 min.' }, { t: 'Segurança', s: 'Colete refletor antes das 06:30. Sempre pelo passeio.' }, { t: 'Ritmos', s: 'Ninguém corre sozinho. O capitão fecha com o último.' }, { t: 'Quota', s: '5 000 Kz até ao dia 5. Mais de 30 dias em atraso suspende os treinos.' }, { t: 'Respeito', s: 'Sem insultos nem assédio, no treino e no chat.' }])}::jsonb,
        rules_version = 1, rules_at = now(), modules = '{"quotas": true}'::jsonb
      WHERE id = ${g.id}`);
    await database.db.execute(sql`UPDATE group_members SET rules_version = 1, paid_until = (date_trunc('month', now()) + interval '1 month - 1 day')::date WHERE group_id = ${g.id}`);
    const owner = await one<{ owner_id: string }>(database.db, sql`SELECT owner_id FROM groups WHERE id = ${g.id}`);
    await database.db.execute(sql`
      INSERT INTO rooms (id, kind, owner_id, group_id, title, data, status, visibility)
      VALUES (${uuidv7()}, 'cobranca', ${owner!.owner_id}, ${g.id}, 'Quota mensal', ${JSON.stringify({ tipo: 'quota', valorKz: 5000, dia: 5, multaKz: 500, multaDia: 10, suspenderDias: 30 })}::jsonb, 'aberta', 'grupo')`);
    await database.db.execute(sql`INSERT INTO wallet_entries (id, owner, amount, status, kind, title, sub, ref) VALUES (${uuidv7()}, ${`g:${g.id}`}, 46000, 'disponivel', 'exemplo', 'Caixa inicial', 'Saldo de exemplo', 'MT-EX-CAIXA')`);
  }
  const ana = users.find((u) => u.name.startsWith('Ana'));
  if (ana)
    await database.db.execute(sql`UPDATE users SET media_kit = ${JSON.stringify({ aceita: true, pacotes: [{ t: 'Camisola nas corridas do mês', s: 'Em todas as actividades públicas', valorKz: 25000 }, { t: 'Acessório nos treinos de grupo', s: 'Boné, garrafa ou mochila', valorKz: 10000 }, { t: 'Fotos e vídeos', s: 'Instagram e TikTok', valorKz: 15000 }], publicoLuandaPct: 72 })}::jsonb WHERE id = ${ana.id}`);
  console.log(`Telas novas: carteira de exemplo em ${users.length} contas, grupo de Talatona com quota, horários e regulamento.`);
}

/** Revezamento de exemplo (DV): Falcões contra Tigres, 4 etapas na Marginal, a Ana na 1.ª. */
async function revezamento(database: Awaited<ReturnType<typeof createApp>>['database']) {
  if (await one(database.db, sql`SELECT 1 FROM rooms WHERE data->>'exemplo' = 'revezamento' LIMIT 1`)) return;
  const users = await rows<{ id: string; name: string }>(database.db, sql`SELECT id, name FROM users WHERE phone LIKE '9231000%' ORDER BY phone`);
  if (users.length < 8) return;
  const id = uuidv7();
  const at = new Date(Date.now() + 2 * 86_400_000);
  at.setUTCHours(6, 0, 0, 0);
  const teams = [{ nome: 'Falcões', ids: users.slice(0, 4).map((u) => u.id) }, { nome: 'Tigres', ids: users.slice(4, 8).map((u) => u.id) }];
  const data = { exemplo: 'revezamento', jogo: 'revezamento', onde: 'presencial', formato: 'equipas', etapas: 4, kmEtapa: 2.5, distanciaM: 10000, equipas: teams, local: { nome: 'Marginal', lat: -8.8106, lng: 13.2336 }, porEquipa: true, valorKz: 8000, quemPaga: 'capitao', entradaKz: 2000, regras: { qr: true, penal: true } };
  await database.db.execute(sql`INSERT INTO rooms (id, kind, owner_id, title, data, status, visibility, starts_at) VALUES (${id}, 'despique-vivo', ${users[0]!.id}, 'Despique de Sábado', ${JSON.stringify(data)}::jsonb, 'aberta', 'convite', ${at.toISOString()})`);
  for (const [ti, t] of teams.entries())
    for (const [i, u] of t.ids.entries())
      await database.db.execute(sql`INSERT INTO room_members (room_id, user_id, role, status, team, data) VALUES (${id}, ${u}, ${ti === 0 && i === 0 ? 'organizador' : i === 0 ? 'capitao' : 'participante'}, ${i < 3 ? 'pago' : 'aceite'}, ${t.nome}, ${JSON.stringify({ etapa: i + 1, checkin: i < 2 })}::jsonb)`);
}

/** Saúde de exemplo (MO3): 14 dias da Ana vindos da Apple Saúde. */
async function saude(database: Awaited<ReturnType<typeof createApp>>['database']) {
  const ana = await one<{ id: string }>(database.db, sql`SELECT id FROM users WHERE phone = '923100001'`);
  if (!ana || (await one(database.db, sql`SELECT 1 FROM health_days WHERE user_id = ${ana.id} LIMIT 1`))) return;
  const today = luandaDate(new Date());
  for (let i = 0; i < 14; i++) {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i);
    const recent = i < 7;
    await database.db.execute(sql`INSERT INTO health_days (user_id, day, rest_hr, vo2, sleep_min, steps, source) VALUES (${ana.id}, ${d.toISOString().slice(0, 10)}, ${recent ? 54 : 57}, ${recent ? 46 : 44}, ${recent ? 430 : 425}, ${(recent ? 9840 : 8780) + (i % 3) * 40 - 40}, 'apple')`);
  }
}

/** Competir (N3): um trio à espera de resposta, despiques abertos e desafios de marca. */
async function competir(database: Awaited<ReturnType<typeof createApp>>['database']) {
  if (await one(database.db, sql`SELECT 1 FROM rooms WHERE data->>'exemplo' = 'competir' LIMIT 1`)) return;
  const users = await rows<{ id: string; name: string }>(database.db, sql`SELECT id, name FROM users WHERE phone LIKE '9231000%' ORDER BY phone`);
  const by = (n: string) => users.find((u) => u.name.startsWith(n));
  const [ana, nelson, joana, bruno] = [by('Ana'), by('Nelson'), by('Joana'), by('Bruno')];
  if (!ana || !nelson || !joana || !bruno) return;
  // Próximo sábado, 06:30 em Luanda (UTC+1).
  const sat = new Date();
  sat.setUTCDate(sat.getUTCDate() + ((6 - sat.getUTCDay() + 7) % 7 || 7));
  sat.setUTCHours(5, 30, 0, 0);
  const marginal = { nome: 'Marginal', lat: -8.8106, lng: 13.2336 };
  const room = async (kind: string, owner: string, title: string, data: Record<string, unknown>, status: string, visibility: string, starts: Date | null, members: [string, string][]) => {
    const id = uuidv7();
    await database.db.execute(sql`INSERT INTO rooms (id, kind, owner_id, title, data, status, visibility, starts_at) VALUES (${id}, ${kind}, ${owner}, ${title}, ${JSON.stringify({ ...data, exemplo: 'competir' })}::jsonb, ${status}, ${visibility}, ${starts?.toISOString() ?? null})`);
    await database.db.execute(sql`INSERT INTO room_members (room_id, user_id, role, status) VALUES (${id}, ${owner}, 'organizador', 'inscrito')`);
    for (const [u, st] of members) await database.db.execute(sql`INSERT INTO room_members (room_id, user_id, status) VALUES (${id}, ${u}, ${st})`);
  };
  const desafio = { jogo: 'corrida', onde: 'presencial', distanciaM: 5000, ganha: 'tempo', local: marginal, entradaKz: 2000, premios: [100] };
  await room('desafio', ana.id, '5 km na Marginal', { ...desafio, formato: 'trio', vagas: 3 }, 'aberta', 'convite', sat, [[joana.id, 'aceite'], [nelson.id, 'convidado']]);
  const sun = new Date(sat.getTime() + 24 * 3600_000 + 3600_000);
  await room('desafio', nelson.id, 'Despique 5 km · Talatona', { ...desafio, formato: 'duelo', vagas: 2, local: { nome: 'Talatona', lat: -8.9167, lng: 13.1833 } }, 'aberta', 'publica', sun, []);
  await room('desafio', bruno.id, '10 km Kilamba', { ...desafio, distanciaM: 10000, formato: 'grupo', vagas: 8, local: { nome: 'Kilamba', lat: -8.9963, lng: 13.2731 } }, 'aberta', 'publica', sun, []);
  for (const [marca, titulo, premio] of [['Unitel', '100 km em Novembro', 'Telemóvel'], ['Nocal', 'Corrida da Ilha', 'Equipamento'], ['BFA', 'Semana dos 5 km', '50 000 Kz']] as const)
    await room('desafio-marca', bruno.id, titulo, { marca, premio, ate: new Date(Date.now() + 20 * 86_400_000).toISOString() }, 'aberta', 'publica', null, []);
  console.log('Competir: trio à espera do Nelson, 2 despiques abertos e 3 desafios de marca.');
}

async function main() {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') throw new Error('Os dados de exemplo não entram em produção.');
  const { app, database } = await createApp(env, { logger: false });
  const call = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, body?: unknown, token?: string) => {
    const r = await app.inject({ method, url: `/v1${url}`, payload: body as never, headers: token ? { authorization: `Bearer ${token}` } : {} });
    const b = r.body ? JSON.parse(r.body) : null;
    if (r.statusCode >= 400) throw new Error(`${method} ${url} → ${r.statusCode} ${JSON.stringify(b)}`);
    return b;
  };
  try {
    const exists = await one<{ n: number }>(database.db, sql`SELECT count(*)::int AS n FROM users WHERE phone = '923100001'`);
    if (exists && exists.n > 0) {
      await extras(database);
      await competir(database);
      await saude(database);
      await revezamento(database);
      console.log('Os dados de exemplo já estão na base de dados.');
      return;
    }
    const now = new Date();
    const today = luandaDate(now);

    // Catálogo de parceiros.
    for (const [parceiro, titulo, ambito, pontos, stock] of CATALOG) {
      await database.db.execute(sql`INSERT INTO reward_items (id, partner, title, scope, cost, stock) VALUES (${uuidv7()}, ${parceiro}, ${titulo}, ${ambito}, ${pontos}, ${stock})`);
    }

    // Contas, como na app: código por SMS, perfil, privacidade.
    const people: { id: string; token: string; a: (typeof ATHLETES)[number] }[] = [];
    for (const a of ATHLETES) {
      const c = await call('POST', '/auth/codigo', { telefone: a.tel });
      const v = await call('POST', '/auth/verificar', { telefone: a.tel, codigo: c.codigoDev, dispositivo: 'dados de exemplo' });
      await call('PATCH', '/eu/perfil', { nome: a.nome, sexo: a.sexo, anoNascimento: a.ano, cor: a.cor, nivel: a.nivel, objectivoSemanal: a.objectivo, interesses: [0], utilizador: a.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '.'), cidade: 'Luanda' }, v.accessToken);
      // Estes atletas mostram as actividades a todos, para a comunidade não aparecer vazia a quem entra.
      await call('PATCH', '/eu/privacidade', { actividades: 'todos' }, v.accessToken);
      people.push({ id: v.userId, token: v.accessToken, a });
    }
    const byName = (n: string) => people.find((p) => p.a.nome.startsWith(n))!;

    // Quem segue quem: vizinhos de bairro seguem-se; alguns seguem os mais rápidos.
    for (const p of people) {
      for (const q of people) {
        if (p === q) continue;
        const near = p.a.casa === q.a.casa;
        if (near || rnd() < 0.3) await call('POST', `/atletas/${q.id}/seguir`, undefined, p.token);
      }
    }

    // Seis semanas de actividades. As do mês corrente, de dia, fecham círculos: território.
    const month = today.slice(0, 7);
    for (const p of people) {
      const list = [];
      for (let back = 42; back >= 1; back--) {
        const freq = p.a.objectivo / 7 + 0.08;
        if (rnd() > freq) continue;
        const date = luandaDate(new Date(now.getTime() - back * 86_400_000));
        const morning = rnd() < 0.7;
        const start = luandaInstant(date, morning ? 5 + Math.floor(rnd() * 2) : 17 + Math.floor(rnd() * 2), Math.floor(rnd() * 60));
        const pace = Math.round(p.a.ritmo * (0.95 + rnd() * 0.12));
        const hr = 140 + Math.floor(rnd() * 20);
        let pts: Pt[];
        const place = rnd() < 0.75 ? PLACES[p.a.casa] : PLACES[pick(['marginal', 'ilha', 'talatona'] as const)];
        if (place === PLACES.marginal || place === PLACES.ilha || rnd() < 0.35) {
          const km = Math.round((4 + rnd() * (p.a.nivel === 2 ? 10 : 6)) * 2) / 2;
          pts = outBack(place, km, pace, hr, place === PLACES.marginal ? 0.75 : rnd() * Math.PI * 2);
        } else {
          const c: LL = [place[0] + dLat((rnd() - 0.5) * 900), place[1] + dLng((rnd() - 0.5) * 900, place[0])];
          pts = loop(c, 260 + rnd() * 260, pace, hr);
        }
        const end = new Date(start.getTime() + pts[pts.length - 1]![2] * 1000);
        if (end > now) continue;
        list.push({ id: uuidv7(), desporto: 'corrida', inicio: start.toISOString(), fim: end.toISOString(), pontos: pts, fonte: rnd() < 0.6 ? 'relogio' : 'telefone' });
      }
      // Território do mês: um círculo fechado hoje ou nos dias anteriores deste mês, de dia.
      const daysThisMonth = Number(today.slice(8, 10));
      for (let k = 0; k < 1 + Math.floor(rnd() * 2); k++) {
        const day = `${month}-${String(Math.max(1, daysThisMonth - Math.floor(rnd() * daysThisMonth))).padStart(2, '0')}`;
        const hour = 6 + Math.floor(rnd() * 3);
        const start = luandaInstant(day, hour, Math.floor(rnd() * 60));
        const base = PLACES[p.a.casa];
        const c: LL = [base[0] + dLat((rnd() - 0.5) * 1400), base[1] + dLng((rnd() - 0.5) * 1400, base[0])];
        const pts = loop(c, 300 + rnd() * 220, p.a.ritmo, 150);
        const end = new Date(start.getTime() + pts[pts.length - 1]![2] * 1000);
        if (end > new Date(now.getTime() - 10 * 60_000)) continue;
        list.push({ id: uuidv7(), desporto: 'corrida', inicio: start.toISOString(), fim: end.toISOString(), pontos: pts, fonte: 'relogio' });
      }
      list.sort((a, b) => a.inicio.localeCompare(b.inicio));
      for (let i = 0; i < list.length; i += 20) await call('POST', '/actividades/lote', { actividades: list.slice(i, i + 20) }, p.token);
    }

    // Grupos.
    const g1 = await call('POST', '/grupos', { nome: 'Corredores de Talatona', tipos: ['corrida'], entrada: 'publica', rankingInterno: true, membrosCriamDesafios: true }, byName('Ana').token);
    const g2 = await call('POST', '/grupos', { nome: 'Kilamba Run Club', tipos: ['corrida'], entrada: 'aprovacao', rankingInterno: true }, byName('João').token);
    const g3 = await call('POST', '/grupos', { nome: 'Marginal ao Amanhecer', tipos: ['corrida'], entrada: 'publica' }, byName('Mário').token);
    for (const p of people) {
      if (['talatona', 'morroBento'].includes(p.a.casa) && !p.a.nome.startsWith('Ana')) await call('POST', `/grupos/${g1.id}/entrar`, {}, p.token);
      if (['marginal', 'ilha', 'miramar', 'alvalade'].includes(p.a.casa) && !p.a.nome.startsWith('Mário')) await call('POST', `/grupos/${g3.id}/entrar`, {}, p.token);
    }
    const bruno = byName('Bruno');
    await call('POST', `/grupos/${g2.id}/entrar`, {}, bruno.token);
    await call('POST', `/grupos/${g2.id}/pedidos/${bruno.id}/decisao`, { aprovar: true }, byName('João').token);

    // Corridas abertas: a da Marginal (10 km, fecha daqui a 5 dias) e a do Kilamba (5 km, 10 dias).
    const r10 = await call('POST', '/corridas', { nome: 'Desafio da Marginal · 10 km', distanciaM: 10000, abre: new Date(now.getTime() - 3 * 86_400_000).toISOString(), fecha: new Date(now.getTime() + 5 * 86_400_000).toISOString(), vagas: 200, categorias: ['geral', 'feminino', 'masculino', '40+', 'amigos'] }, byName('Mário').token);
    const r5 = await call('POST', '/corridas', { nome: '5 km do Kilamba', distanciaM: 5000, abre: new Date(now.getTime() - 86_400_000).toISOString(), fecha: new Date(now.getTime() + 10 * 86_400_000).toISOString(), categorias: ['geral', 'feminino', 'masculino'] }, byName('João').token);
    // Quem já correu a da Marginal: uma corrida de 10 km nos últimos 2 dias, submetida.
    const runners = ['Ana', 'Nelson', 'João', 'Paulo', 'Kátia', 'Edna', 'Bruno'];
    for (const [i, n] of runners.entries()) {
      const p = byName(n);
      await call('POST', `/corridas/${r10.id}/inscricao`, {}, p.token);
      const date = luandaDate(new Date(now.getTime() - (1 + (i % 2)) * 86_400_000));
      const start = luandaInstant(date, 6, 5 * i);
      const pts = outBack(PLACES.marginal, 10.2, Math.round(p.a.ritmo * (0.97 + rnd() * 0.04)), 158, 0.75);
      const end = new Date(start.getTime() + pts[pts.length - 1]![2] * 1000);
      if (end > now) continue;
      const act = await call('POST', '/actividades', { id: uuidv7(), desporto: 'corrida', inicio: start.toISOString(), fim: end.toISOString(), pontos: pts, fonte: 'relogio' }, p.token);
      await call('POST', `/corridas/${r10.id}/tentativa`, { actividadeId: act.id ?? act.actividade?.id }, p.token).catch((e) => console.warn(`  tentativa de ${n}: ${(e as Error).message}`));
    }
    for (const n of ['Bruno', 'Rosa', 'Hélder', 'Luísa', 'Joana']) await call('POST', `/corridas/${r5.id}/inscricao`, {}, byName(n).token);

    // Estafeta Kanzala: 50 km entre quatro amigos, até domingo.
    await call('POST', '/estafetas', { nome: 'Estafeta Kanzala', metaKm: 50, inicio: new Date(now.getTime() - 4 * 86_400_000).toISOString(), prazo: new Date(now.getTime() + 3 * 86_400_000).toISOString(), membros: [byName('Ana').id, byName('Paulo').id, byName('Joana').id] }, byName('Nelson').token);

    // Um Chase entre a Joana e a Ana.
    const sug = await call('GET', `/chase/sugestao?adversarioId=${byName('Ana').id}&distanciaM=5000`, undefined, byName('Joana').token).catch(() => null);
    if (sug) await call('POST', '/chase', { adversarioId: byName('Ana').id, distanciaM: 5000, vantagem: { tipo: 'tempo', valor: Math.max(0, Math.min(3600, Math.round(sug.vantagemJustaS ?? sug.vantagem?.valor ?? 90))) } }, byName('Joana').token).catch((e) => console.warn(`  chase: ${(e as Error).message}`));

    await extras(database);
    await competir(database);
    await saude(database);
    await revezamento(database);
    const n = await one<{ a: number; t: number }>(database.db, sql`SELECT (SELECT count(*) FROM activities)::int AS a, (SELECT count(*) FROM territory_cells)::int AS t`);
    console.log(`Dados de exemplo: ${people.length} atletas, ${n?.a} actividades, ${n?.t} células de território, 3 grupos, 2 corridas, 1 estafeta, ${CATALOG.length} recompensas.`);
    console.log('Para entrar como um deles: número 923 100 001 (Ana Domingos) até 923 100 012; o código aparece no ecrã.');
  } finally {
    await app.close();
    await database.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
