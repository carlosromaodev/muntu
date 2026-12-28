import { sql } from 'drizzle-orm';
import { BRAND_MODES, ROOM_KINDS, RUN_DISTANCE, RUN_GAMES, RUN_MODES, TEAM_MODES } from '../domain/running.js';

// Projecções de leitura. O filtro antecede paginação, agregação e permissões em todas as
// superfícies do RUN. Os registos de outras modalidades continuam nas tabelas de origem.
const activities = sql`(SELECT * FROM activities WHERE sport = 'corrida')`;
const records = sql`(SELECT * FROM records WHERE activity_id IS NULL OR activity_id IN (SELECT id FROM ${activities} a))`;
const posts = sql`(SELECT * FROM posts WHERE activity_id IS NULL OR activity_id IN (SELECT id FROM ${activities} a))`;
const claims = sql`(SELECT * FROM territory_claims WHERE activity_id IN (SELECT id FROM ${activities} a))`;
const cells = sql`(SELECT * FROM territory_cells WHERE claim_id IN (SELECT id FROM ${claims} c))`;
const results = sql`(SELECT rr.* FROM room_results rr
  WHERE (rr.activity_id IS NULL OR rr.activity_id IN (SELECT id FROM ${activities} a))
    AND NOT EXISTS (SELECT 1 FROM room_members rm JOIN rooms r ON r.id = rm.room_id
      WHERE rm.room_id = rr.room_id AND rm.user_id = rr.user_id AND r.kind = 'evento'
        AND rm.data->>'categoria' !~* ${RUN_DISTANCE.source})
 )`;

// Antes de existir a coluna sport, a criação do grupo só guardava etiquetas em kinds.
// Grupos mistos com uma modalidade de corrida continuam disponíveis para as corridas.
const groups = sql`(SELECT * FROM groups g WHERE g.sport IN ('corrida', 'trail') AND (
  EXISTS (SELECT 1 FROM unnest(g.kinds) tag WHERE lower(trim(tag)) ~ '^(modalidade *· *)?(corrida|trail)$')
  OR NOT EXISTS (SELECT 1 FROM unnest(g.kinds) tag WHERE lower(trim(tag)) !~ '^((tipo|cidade|treinos) *· |território$)')
))`;
const members = sql`(SELECT * FROM group_members WHERE group_id IN (SELECT id FROM ${groups} g))`;
const races = sql`(SELECT * FROM races WHERE group_id IS NULL OR group_id IN (SELECT id FROM ${groups} g))`;

const inList = (items: readonly string[]) => sql.join(items.map((item) => sql`${item}`), sql`, `);
const rooms = sql`(SELECT * FROM rooms r
  WHERE r.kind IN (${inList(ROOM_KINDS)})
    AND (r.group_id IS NULL OR r.group_id IN (SELECT id FROM ${groups} g))
    AND (r.data->>'desporto' IS NULL OR r.data->>'desporto' = 'corrida')
    AND (r.data->>'modalidade' IS NULL OR CASE WHEN r.kind = 'gvg'
      THEN r.data->>'modalidade' IN (${inList(TEAM_MODES)}) ELSE r.data->>'modalidade' IN (${inList(RUN_MODES)}) END)
    AND (r.data->>'jogo' IS NULL OR r.data->>'jogo' IN (${inList(RUN_GAMES)}))
    AND (r.kind <> 'desafio-marca' OR r.data->>'tipo' IS NULL OR r.data->>'tipo' IN (${inList(BRAND_MODES)}))
    AND NOT (r.data ?| ARRAY['maquinas','series','exercicios'])
    AND (r.kind <> 'evento' OR NOT (r.data ? 'categorias') OR EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(r.data->'categorias') = 'array' THEN r.data->'categorias' ELSE '[]'::jsonb END) cat
      WHERE cat ~* ${RUN_DISTANCE.source}
    ))
)`;
const participants = sql`(SELECT * FROM room_members rm
  WHERE rm.data->>'categoria' IS NULL OR rm.data->>'categoria' ~* ${RUN_DISTANCE.source}
    OR NOT EXISTS (SELECT 1 FROM rooms r WHERE r.id = rm.room_id AND r.kind = 'evento'))`;

// Apenas os avisos que ainda têm destino no produto devem contar para o indicador e a leitura.
const target = sql`split_part(split_part(n.link, 'id=', 2), '&', 1)`;
export const runNotice = sql`n.kind NOT IN ('arena', 'ginasio', 'gym', 'maquina', 'forca') AND (
  n.link IS NULL OR CASE
    WHEN n.link ~ '^/(arena|gym|gym-vs-gym|ginasio|ginasios|maquinas?|treino|plano)([/?]|$)' THEN false
    WHEN n.link ~ '^/(actividade|comentarios)[?]id=' THEN EXISTS (SELECT 1 FROM ${activities} a WHERE a.id::text = ${target})
    WHEN n.link ~ '^/publicacao[?]id=' THEN EXISTS (SELECT 1 FROM ${posts} p WHERE p.id::text = ${target})
    WHEN n.link ~ '^/(sala|grupo-cobranca|desafio/(sala|convite|resultado)|organizar/(painel|inscritos))[?]id='
      THEN EXISTS (SELECT 1 FROM ${rooms} r WHERE r.id::text = ${target})
    WHEN n.link ~ '^/grupo(-[a-z]+)?[?]id=' THEN EXISTS (SELECT 1 FROM ${groups} g WHERE g.id::text = ${target})
    ELSE true END
)`;

export const run = { activities, records, posts, claims, cells, groups, members, races, rooms, participants, results };
