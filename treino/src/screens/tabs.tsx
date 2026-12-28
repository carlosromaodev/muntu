import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Icon, IconName, Logo, Mark } from '../brand';
import { C, T, TERRITORY } from '../theme';
import { cell, fitCaps, useCellW, Av, Bar, Big, Btn, Btn2, Card, Empty, Face, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up, useInk } from '../ui';
import { haptic } from '../motion';
import { Faces, GameTile, ModeButton, TileGrid } from '../kit';
import { pickPhoto } from '../lib/access';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { useTreino } from '../store';
import { forgetVoice, say } from '../voice';
import { api, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { closesIn, dec, dur, first, greeting, initials, km, nowLabel, num, pace, SPORT, when } from '../lib/fmt';
import { currentPosition, localNotify } from '../lib/permissions';
import { LUANDA, type LL } from '../lib/geo';
import { flush, pendingCount } from '../lib/pending';

/* ═════════════ N1 · Início ═════════════ */
const haversineM = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(x));
};
/** Dia em que fecha (SÁB), para o quadrado da linha. */
const weekday = (secs: number) => ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][new Date(Date.now() + secs * 1000).getDay()]!;
/** Posição para o mapa: a actual (se houver permissão) ou Talatona. */
export function useHere() {
  const [here, setHere] = useState<LL | null>(null);
  useEffect(() => {
    currentPosition()
      .then((c) => setHere({ latitude: c.latitude, longitude: c.longitude }))
      .catch(() => setHere(LUANDA));
  }, []);
  return here;
}

let notifiedUpTo = 0;
export function InicioScreen() {
  const home = useApi<any>('/eu/inicio');
  const races = useApi<any[]>('/corridas');
  const feed = useApi<any>('/feed?ambito=amigos');
  const here = useHere();
  const terr = useApi<TerritoryFC>(here ? `/territorio?lat=${here.latitude.toFixed(5)}&lng=${here.longitude.toFixed(5)}` : null);
  const [pending, setPending] = useState(0);
  // Actividades gravadas sem rede: tenta enviar ao abrir o Início.
  useEffect(() => {
    pendingCount().then(async (n) => {
      setPending(n);
      if (n) {
        const sent = await flush().catch(() => 0);
        if (sent) {
          setPending(await pendingCount());
          home.reload();
        }
      }
    }).catch(() => {});
  }, []);
  // Avisos novos do servidor viram notificação no telefone (uma vez).
  useEffect(() => {
    const n = home.data?.avisosPorLer ?? 0;
    if (n > notifiedUpTo) {
      notifiedUpTo = n;
      api<any[]>('/avisos').then((l) => {
        const novo = l.find((a) => !a.lido);
        if (novo) localNotify(novo.titulo, novo.texto || 'Abre o MUNTU RUN');
      }).catch(() => {});
    }
  }, [home.data?.avisosPorLer]);
  const h = home.data;
  const goal = h?.semana.objectivo ?? 3;
  const done = h?.semana.feitos ?? 0;
  const open = (races.data ?? []).filter((r) => r.estado !== 'terminada').slice(0, 2);
  const myTerr = terr.data?.features.find((f) => f.properties.eu);
  // O vizinho mais perto (pelo primeiro vértice do território dele): "Nelson a 200 m".
  const near = (() => {
    if (!here || !terr.data) return null;
    let best: { nome: string; m: number } | null = null;
    for (const f of terr.data.features) {
      if (f.properties.eu) continue;
      const p0 = f.geometry.coordinates[0]?.[0]?.[0];
      if (!p0) continue;
      const m = haversineM(here.latitude, here.longitude, p0[1]!, p0[0]!);
      if (!best || m < best.m) best = { nome: f.properties.nome, m };
    }
    return best;
  })();
  const me = useApi<any>('/eu', { refocus: false });
  const rank = useApi<any>('/rankings?tipo=evolucao', { refocus: false });
  const best5 = me.data?.marcas?.['5k'];
  return (
    <Screen flush>
      <View style={{ paddingHorizontal: 24, paddingTop: 4, paddingBottom: 14, gap: 10, borderBottomWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Logo size={16} />
          </View>
          <Mini label={`Avisos${h?.avisosPorLer ? ` · ${h.avisosPorLer}` : ''}`} href="/notificacoes" />
          <Mini label="Agenda" href="/calendario" />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
          <Txt style={[T.title, { flex: 1 }]}>{h ? `${greeting()}, ${first(h.nome)}` : greeting()}</Txt>
          <Lab style={{ textAlign: 'right', maxWidth: 90 }}>{nowLabel()}</Lab>
        </View>
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        {home.error?.code === 'SEM_LIGACAO' ? (
          // EV3 · Sem rede: o que funciona e o que espera pela rede
          <View style={{ backgroundColor: C.ink, padding: 14, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[T.lab, { color: C.accent }]}>Sem rede</Text>
              <Mini label="Tentar" onPress={home.reload} />
            </View>
            {pending ? <Text style={[T.small, { color: C.paper }]}>{`${pending} corrida${pending > 1 ? 's' : ''} por sincronizar. Enviam-se sozinhas quando a rede voltar.`}</Text> : null}
            <Text style={[T.small, { color: C.dkMuted }]}>Pagamentos, carteira, desafios ao vivo e salas: indisponíveis sem rede. Mensagens enviam-se depois.</Text>
            <Text style={[T.small, { color: C.paper }]}>A gravação por GPS funciona sem rede. A corrida conta depois de validada.</Text>
          </View>
        ) : home.error ? (
          <Problem error={home.error} onRetry={home.reload} what="o início" />
        ) : null}
        {pending ? <Press href="/sincronizar"><Note tone="a">{`${pending} corrida${pending > 1 ? 's' : ''} por enviar · Sincronizar`}</Note></Press> : null}
        <Up>
          <Card tone="orange" href="/nova-corrida" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Lab color={C.ink}>{`Semana · objectivo ${goal} dias`}</Lab>
              <Big n={String(Math.min(done, 99))} unit={`de ${goal} feitos`} size={44} />
              <Bar pct={Math.min(100, (done / goal) * 100)} />
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, lineHeight: 16, color: C.ink }}>{!h ? ' ' : done >= goal ? `Semana cumprida · ${h.semanasSeguidas} seguidas` : goal - done === 1 && h.semanasSeguidas ? `Uma corrida hoje mantém as ${h.semanasSeguidas} semanas seguidas` : h.semanasSeguidas ? `Faltam ${goal - done} para manter as ${h.semanasSeguidas} semanas seguidas` : `Faltam ${goal - done} para a primeira semana cumprida`}</Text>
            </View>
            <View style={{ backgroundColor: C.ink, paddingHorizontal: 11, height: 44, justifyContent: 'center' }}>
              <Text style={[T.mini, { color: C.paper }]}>Correr</Text>
            </View>
          </Card>
        </Up>
        <Up delay={80}>
          <Press href={near && near.m < 1000 ? '/territorio/disputa' : '/territorio'} scaleTo={0.985} feedback={false}>
            <RealMap height={176} center={here ?? LUANDA} zoom={14} me={here === LUANDA ? null : here} territory={terr.data} interactive={false} />
            {/* Painel por cima do mapa (canto superior esquerdo), como no desenho. */}
            <View pointerEvents="none" style={{ position: 'absolute', left: 10, top: 10, backgroundColor: C.paper, paddingVertical: 8, paddingHorizontal: 10, gap: 3 }}>
              <Lab color={C.ink}>O teu território</Lab>
              <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 16 }}>{h ? `${dec(h.territorio.km2, 2)} km² · ${near && near.m < 1000 ? 'em disputa' : 'este mês'}` : '…'}</Txt>
              {near ? <St t={`${first(near.nome)} a ${near.m < 1000 ? `${Math.round(near.m / 50) * 50} m` : `${dec(near.m / 1000, 1)} km`}`} tone={near.m < 1000 ? 'r' : 'm'} /> : null}
            </View>
          </Press>
        </Up>
        <Up delay={160}>
          {open.map((r, i) => (
            <Row key={r.id} first={i === 0} left={<Av t={weekday(r.segundosParaFechar)} />} title={/\d\s*km/.test(r.nome) ? r.nome : `${r.nome} · ${Math.round(r.distanciaM / 1000)} km`} sub={`${r.inscritos} inscritos · já correram ${r.jaCorreram}`} right={<Mini label={r.jaCorri ? 'Ver' : r.inscrito ? 'Correr' : 'Abrir'} filled={r.inscrito && !r.jaCorri} href={`/race?id=${r.id}`} />} />
          ))}
          {(feed.data?.lista ?? []).filter((f: any) => f.desporto === 'corrida').slice(0, 2).map((f: any) => (
            <Row key={f.actividadeId} left={<Av t={initials(f.nome)} color={f.cor} />} title={`${first(f.nome)} · ${SPORT[f.desporto]} ${km(f.distanciaM, 1)} km`} sub={`${when(f.inicio)} · ${pace(f.ritmoSKm)} /km`} href={`/actividade?id=${f.actividadeId}`} />
          ))}
        </Up>
        <Up delay={240}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[
              ['Percursos', 'Desenhar', 'Traça a volta', '/desenhar-corrida'],
              ['Desafio', best5 ? `Bate ${dur(best5)}` : 'Sombra', 'Sombra 5 km', '/shadow'],
              ['Ranking', rank.data?.eu?.posicao ? `${rank.data.eu.posicao}.º lugar` : '–', 'Maior evolução', '/rankings'],
            ].map(([l, t, s, hh]) => (
              <Press key={l} href={hh} style={({ hovered }) => ({ flex: 1, backgroundColor: hovered ? C.sandHover : C.sand, padding: 12, gap: 4 })}>
                <Lab color={C.ink}>{l}</Lab>
                <Txt style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 14 }} numberOfLines={1}>
                  {t}
                </Txt>
                <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: C.grey }} numberOfLines={1}>
                  {s}
                </Text>
              </Press>
            ))}
          </View>
        </Up>
      </View>
    </Screen>
  );
}

/* ═════════════ N2 · Correr ═════════════ */
/** Mosaico grande (.bt): fundo areia, grafite ou laranja, ícone em cima e título em baixo. */
function BigTile({ icon, t, s, href, tone = 'sand', h = 118, w = 2, badge }: { icon: IconName; t: string; s?: string; href: string; tone?: 'sand' | 'ink' | 'orange'; h?: number; w?: 2 | 3; badge?: string }) {
  const bg = tone === 'ink' ? C.ink : tone === 'orange' ? C.accent : C.sand;
  const fg = tone === 'ink' ? C.paper : C.ink;
  // O título nunca parte uma palavra a meio: a letra encolhe até a palavra mais longa caber no mosaico.
  const fit = fitCaps(w === 3 && t.length <= 10 ? 'TERRITÓRIO' : t, useCellW(w), w === 3 ? 12.5 : 15, w === 3 ? 1 : 1.5); // mesmo tamanho em toda a grelha
  return (
    <Press href={href} scaleTo={0.965} style={({ hovered }) => ({ ...cell(w), height: h, padding: 11, justifyContent: 'space-between', backgroundColor: hovered ? (tone === 'ink' ? C.dk2 : tone === 'orange' ? C.accentHover : C.sandHover) : bg })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Icon name={icon} size={22} color={tone === 'ink' ? C.accent : C.ink} />
        {badge ? (
          <View style={{ backgroundColor: tone === 'orange' ? C.ink : C.accent, paddingHorizontal: 5, paddingVertical: 2 }}>
            <Text style={[T.tab, { fontSize: 8, color: tone === 'orange' ? C.paper : C.ink }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: 'Outfit_600SemiBold', ...fit, textTransform: 'uppercase', color: fg }} numberOfLines={2}>
          {t}
        </Text>
        {s ? (
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, lineHeight: 14, color: fg, opacity: 0.78 }} numberOfLines={2}>
            {s}
          </Text>
        ) : null}
      </View>
    </Press>
  );
}
const Grid = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{children}</View>;
/** Linha com ícone em quadrado de areia (lista do N2). */
function IconRow({ icon, t, s, href, first: f, right }: { icon: IconName; t: string; s?: string; href: string; first?: boolean; right?: React.ReactNode }) {
  return <Row first={f} left={<View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} /></View>} title={t} sub={s} right={right} href={href} />;
}

export function TreinarScreen() {
  const ev = useApi<any>('/evolucao', { refocus: false });
  const e = ev.data;
  const day = nowLabel().split(' · ')[0];
  return (
    <Screen eyebrow={e ? `${day} · ${dec(e.estaSemanaKm, 1)} km esta semana` : day} title="Correr">
      <Up style={{ flexDirection: 'row', gap: 6 }}>
        <Press href="/nova-corrida" scaleTo={0.97} style={({ hovered }) => ({ flex: 1, minHeight: 150, paddingVertical: 16, paddingHorizontal: 18, justifyContent: 'space-between', backgroundColor: hovered ? C.accentHover : C.accent })}>
          <Icon name="run" size={32} />
          <View>
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 19, letterSpacing: 1.6, textTransform: 'uppercase', color: C.ink }} numberOfLines={1} adjustsFontSizeToFit>Individual</Text>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.ink }}>Planear a corrida</Text>
          </View>
        </Press>
        <Press href="/corrida-grupo" scaleTo={0.97} style={({ hovered }) => ({ flex: 1, minHeight: 150, paddingVertical: 16, paddingHorizontal: 18, justifyContent: 'space-between', backgroundColor: hovered ? C.dk2 : C.ink })}>
          <Icon name="community" size={32} color={C.accent} />
          <View>
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 19, letterSpacing: 1.6, textTransform: 'uppercase', color: C.paper }} numberOfLines={1} adjustsFontSizeToFit>Em grupo</Text>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.dkMuted }}>Salas e convites</Text>
          </View>
        </Press>
      </Up>
      <Up delay={80}>
        <IconRow first icon="run" t="Corrida livre" s="Gravar agora com GPS" href="/correr" />
        <IconRow icon="route" t="Percursos" s="Os teus, guardados e perto de ti" href="/percursos" />
        <IconRow icon="clock" t="Intervalos" s="Alterna corrida e recuperação" href="/temporizadores" />
        <IconRow icon="flame" t="Recuperação" s={e ? `${e.recuperacao} de 100` : 'Estimativa a partir das corridas'} href="/recuperacao" />
        <IconRow icon="chart" t="Evolução" s={e?.corridasSemana != null ? `${e.corridasSemana} corrida${e.corridasSemana === 1 ? '' : 's'} esta semana` : 'Distâncias e recordes'} href="/evolucao" />
        <IconRow icon="list" t="Histórico" s="Corridas recentes e recordes" href="/publicacoes" />
        {ev.error ? <Problem error={ev.error} onRetry={ev.reload} /> : null}
      </Up>
    </Screen>
  );
}

/* ═════════════ N3 · Competir ═════════════ */
export function CompetirScreen() {
  const hub = useApi<any>('/competir');
  const here = useHere();
  const open = useApi<any[]>(`/desafios/abertos?km=10${here ? `&lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : ''}`);
  const me = useApi<any>('/eu', { refocus: false });
  const home = useApi<any>('/eu/inicio', { refocus: false });
  const pos = useApi<any>('/rankings?tipo=evolucao', { refocus: false });
  const h = hub.data;
  const nx = h?.proximo;
  const despiques = (open.data ?? []).filter((x) => ['corrida', 'percurso'].includes(x.jogo)).length;
  const best10 = me.data?.marcas?.['10k'];
  const km2 = home.data?.territorio?.km2;
  const rank = pos.data?.eu?.posicao;
  const lugar = useApi<any>(here ? `/lugar?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : null, { refocus: false }).data;
  return (
    <Screen
      eyebrow="Escolhe como queres ganhar"
      title="Competir"
      right={
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Mini label="Assistir" dot={C.badDk} href={h?.aoVivoId ? `/desafio/espectador?id=${h.aoVivoId}` : '/desafios/abertos'} />
          <Mini label={`A organizar${h?.organizar ? ` · ${h.organizar}` : ''}`} href="/organizar" />
        </View>
      }
    >
      {hub.error ? <Problem error={hub.error} onRetry={hub.reload} what="o Competir" /> : null}
      {nx ? (
        <Up>
          <Card href={`/desafio/convites?id=${nx.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Faces people={nx.pessoas} />
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }} numberOfLines={1}>{nx.linha}</Txt>
              <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.grey }} numberOfLines={1}>{nx.sub}</Text>
            </View>
            {nx.dia ? <St t={nx.dia} tone="o" /> : null}
          </Card>
        </Up>
      ) : null}
      <Up delay={40}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <ModeButton icon="pin" t="Presencial" s="Todos no mesmo sítio" href="/desafio?onde=presencial" />
          <ModeButton icon="globe" t="À distância" s="Cada um onde está" href="/desafio?onde=distancia" tone="ink" />
        </View>
      </Up>
      <Up delay={80}>
        <Lab>Desafios de corrida</Lab>
        <View style={{ height: 12 }} />
        <TileGrid>
          <GameTile icon="run" t="Foge!" s="Perseguição · 1 contra 3" href="/desafio?jogo=foge" tone="ink" badge="Novo" />
          <GameTile icon="flag" t="Despique" s={despiques ? `${despiques} aberto${despiques === 1 ? '' : 's'} perto de ti` : 'Contra amigos'} href="/desafios/abertos" />
          <GameTile icon="relay" t="Revezamento" s="Equipas · presencial" href="/desafio?jogo=revezamento" />
          <GameTile icon="clock" t="Race" s="Corre dentro do prazo" href="/race" />
        </TileGrid>
      </Up>
      <Up delay={120}>
        <Lab>Contra ti</Lab>
        <View style={{ height: 12 }} />
        <TileGrid>
          <GameTile icon="ghost" t="Sombra" s={best10 ? `Contra o teu ${dur(best10)}` : 'Contra o teu melhor'} href="/shadow" />
          <GameTile icon="route" t="Correr" s="Individual ou em grupo" href="/nova-corrida" />
        </TileGrid>
      </Up>
      <Up delay={160}>
        <Lab>Equipas e território</Lab>
        <View style={{ height: 12 }} />
        <TileGrid>
          <GameTile icon="territory" t="Território" s={km2 ? `${dec(km2, 2)} km² teus` : 'Fecha o círculo'} href="/territorio" />
          <GameTile icon="community" t="Grupo vs Grupo" s="Liga entre grupos" href="/gvg" />
        </TileGrid>
      </Up>
      <Up delay={200}>
        <Lab>Prémios e rankings</Lab>
        <View style={{ height: 12 }} />
        <TileGrid>
          <GameTile icon="gift" t="Marcas" s={h?.marcas ? `${h.marcas} desafio${h.marcas === 1 ? '' : 's'} com prémio` : 'Desafios com prémio'} href="/patrocinado" tone="orange" />
          <GameTile icon="trophy" t="Rankings" s={rank ? `${rank}.º em ${lugar?.zona ?? lugar?.cidade ?? me.data?.cidade ?? 'Luanda'}` : 'Velocidade e evolução'} href="/rankings" />
        </TileGrid>
      </Up>
    </Screen>
  );
}

/* ═════════════ N4 · Comunidade ═════════════ */
export function ComunidadeScreen() {
  const groups = useApi<any[]>('/grupos');
  const home = useApi<any>('/eu/inicio', { refocus: false });
  const unread = home.data?.avisosPorLer ?? 0;
  const msgs = useApi<{ porLer: number }>('/conversas/por-ler');
  return (
    <Screen eyebrow="Amigos, grupos e eventos" title="Comunidade">
      <Up>
        <Grid>
          <BigTile icon="list" t="Feed" s="O que os amigos fizeram" href="/feed" />
          <BigTile icon="message" t="Mensagens" s={msgs.data?.porLer ? `${msgs.data.porLer} por ler` : 'Conversas e grupos'} href="/mensagens" tone="ink" badge={msgs.data?.porLer ? String(msgs.data.porLer) : undefined} />
          <BigTile icon="community" t="Amigos" s="Seguir e desafiar" href="/atleta" />
          <BigTile icon="calendar" t="Eventos" s="Corridas da cidade" href="/eventos" />
          <BigTile icon="bell" t="Notificações" s={unread ? `${unread} por ler` : 'Tudo lido'} href="/notificacoes" />
          <BigTile icon="pin" t="Perto de ti" s="Percursos próximos" href="/perto" tone="orange" />
        </Grid>
      </Up>
      <Up delay={80}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab>Os teus grupos</Lab>
          <Mini label="Explorar grupos ›" href="/grupos-explorar" />
        </View>
        {groups.data ? (
          groups.data.length ? (
            groups.data.map((g, i) => <IconRow key={g.id} first={i === 0} icon="community" t={g.nome} s={`${g.membros} membro${g.membros === 1 ? '' : 's'}${g.estado !== 'activo' ? ' · pedido pendente' : ''}`} href={`/grupo?id=${g.id}`} right={g.estado !== 'activo' ? <St t="Pendente" tone="a" /> : undefined} />)
          ) : (
            <Empty title="Ainda não estás num grupo" sub="Os grupos combinam corridas, dividem inscrições e têm chat." action={<Two><Btn2 label="Explorar grupos" href="/grupos-explorar" /><Btn label="Criar grupo" href="/grupo-novo" /></Two>} />
          )
        ) : groups.error ? (
          <Problem error={groups.error} onRetry={groups.reload} />
        ) : (
          <Loading />
        )}
      </Up>
      <Up delay={140}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn2 label="Convidar por QR" href="/convidar" style={{ flex: 1 }} />
          <View style={{ flex: 1 }}>
            <Btn label="Criar grupo" href="/grupo-novo" />
          </View>
        </View>
      </Up>
    </Screen>
  );
}

/* ═════════════ N5 · Perfil ═════════════ */
export function PerfilScreen() {
  const statW = useCellW(3);
  const me = useApi<any>('/eu');
  const home = useApi<any>('/eu/inicio');
  const ach = useApi<any>('/conquistas');
  const pub = useApi<any>(me.data ? `/atletas/${me.data.id}` : null);
  const groups = useApi<any[]>('/grupos');
  const { sound, haptics, voice, setSound, setHaptics, setVoice } = useTreino();
  const clear = useSession((s) => s.clear);
  const refresh = useSession((s) => s.refreshToken);
  const ins = useSafeAreaInsets();
  const u = me.data;
  const h = home.data;
  const W = 3 as const;
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ height: 120 + ins.top, backgroundColor: u?.cor ?? C.sand, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -40, top: ins.top - 30, opacity: 0.25 }}>
            <Mark size={200} color={C.ink} />
          </View>
          <View style={{ position: 'absolute', right: 16, top: ins.top + 10 }}>
            <Press href="/editar-perfil" style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, backgroundColor: hovered ? C.ink : C.paper })}>
              {({ hovered }) => (
                <>
                  <Icon name="edit" size={14} color={hovered ? C.paper : C.ink} />
                  <Text style={[T.mini, { color: hovered ? C.paper : C.ink }]}>Editar</Text>
                </>
              )}
            </Press>
          </View>
        </View>
        <View style={{ paddingHorizontal: 24, marginTop: -48, gap: 12 }}>
          <Press href="/editar-perfil" feedback="select" style={{ alignSelf: 'flex-start', borderRadius: 52, backgroundColor: C.paper, padding: 4 }}>
            <Face uri={u?.foto} name={u?.nome} color={u?.cor} size={96} ring />
          </Press>
          <View style={{ gap: 3 }}>
            <Txt style={T.title}>{u?.nome ?? '…'}</Txt>
            <Text style={[T.small, { color: C.muted }]}>{[u?.utilizador && `@${u.utilizador}`, u?.cidade, h && `nível ${h.pontos.nivel}`].filter(Boolean).join(' · ') || ' '}</Text>
          </View>
          {me.error ? <Problem error={me.error} onRetry={me.reload} /> : null}
          <Up>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {(
                [
                  [pub.data ? num(pub.data.seguidores) : '–', 'Seguidores'],
                  [h ? dec(h.territorio.km2, 2) : '–', 'km²'],
                  [u?.marcas?.['10k'] ? dur(u.marcas['10k']) : u?.marcas?.['5k'] ? dur(u.marcas['5k']) : '–', u?.marcas?.['10k'] ? '10 km' : '5 km'],
                ] as [string, string][]
              ).map(([v, k], i) => (
                <View key={i} style={{ flex: 1, backgroundColor: i === 1 ? C.accent : C.sand, padding: 11, gap: 3 }}>
                  <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 26, color: C.ink }} numberOfLines={1}>
                    {v}
                  </Text>
                  <Text style={[T.tab, fitCaps(k, statW, 10, 1.2), { color: i === 1 ? C.ink : C.grey }]} numberOfLines={1}>{k}</Text>
                </View>
              ))}
            </View>
          </Up>
          {groups.data?.length ? (
            <Up delay={60}>
              <Lab>Grupos</Lab>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginHorizontal: -24 }}>
                <View style={{ width: 18 }} />
                {groups.data.map((g, i) => (
                  <Press key={g.id} href={`/grupo?id=${g.id}`} scaleTo={0.97} style={{ width: 150, height: 92, padding: 11, justifyContent: 'space-between', backgroundColor: i === 0 ? C.ink : i === 1 ? C.accent : C.sand }}>
                    <Icon name="community" size={18} color={i === 0 ? C.accent : C.ink} />
                    <View>
                      <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, color: i === 0 ? C.paper : C.ink }} numberOfLines={1}>
                        {g.nome}
                      </Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 11, color: i === 0 ? C.paper : C.ink, opacity: 0.8 }}>{`${g.membros} membros`}</Text>
                    </View>
                  </Press>
                ))}
                <View style={{ width: 18 }} />
              </ScrollView>
            </Up>
          ) : null}
          <Up delay={100}>
            <Grid>
              <BigTile w={W} h={92} icon="chart" t="Evolução" href="/evolucao" />
              <BigTile w={W} h={92} icon="bell" t="Avisos" s={h?.avisosPorLer ? `${h.avisosPorLer} por ler` : undefined} href="/avisos" />
              <BigTile w={W} h={92} icon="territory" t="Território" href="/territorio/meu" tone="orange" />
              <BigTile w={W} h={92} icon="trophy" t="Conquistas" s={ach.data ? `${ach.data.feitas} de ${ach.data.total}` : undefined} href="/conquistas" />
              <BigTile w={W} h={92} icon="gift" t="Prémios" s={h ? `${num(h.pontos.pontos)} pts` : undefined} href="/recompensas" />
              <BigTile w={W} h={92} icon="share" t="Convidar" href="/convidar" />
            </Grid>
          </Up>
          <Up delay={120}>
            <Lab>Comunidade e marcas</Lab>
            <IconRow first icon="image" t="Histórico" s="Corridas recentes e recordes" href="/publicacoes" />
            <IconRow icon="message" t="Mensagens" s="Conversas, grupos e salas" href="/mensagens" />
            <IconRow icon="trophy" t="Patrocina-me" s="Mostra-te às marcas" href="/patrocina-me" />
            <IconRow icon="list" t="Propostas" s="Acordos com marcas" href="/propostas" />
            <IconRow icon="gift" t="Pagamentos" s="Onde recebes (IBAN)" href="/pagamentos" />
            <IconRow icon="device" t="Sincronizar" s="Corridas gravadas sem rede" href="/sincronizar" />
          </Up>
          <Up delay={140}>
            <Lab>Definições</Lab>
            <IconRow first icon="lock" t="Privacidade e localização" s={u ? `Corridas · ${u.privacidade.actividades} · casa ${u.privacidade.zonaPrivada ? 'escondida' : 'visível'}` : '…'} href="/privacidade" />
            <IconRow icon="settings" t="Acessos do telemóvel" s="Localização, movimento, câmara, contactos…" href="/permissoes" />
            <IconRow icon="device" t="Dispositivos" s="GPS do telefone" href="/dispositivos" />
            <IconRow icon="warn" t="Corridas em revisão" s="Pedir revisão de troços do GPS" href="/revisao" />
            <IconRow icon="route" t="Servidor" s="Ligação à API" href="/servidor" />
          </Up>
          <Up delay={180}>
            <Lab>Som e vibração</Lab>
            <Toggle title="Sons" sub="Cada km, fases do temporizador, recordes" value={sound} onChange={setSound} />
            <Toggle title="Voz" sub="Diz o km, o ritmo, a sombra e as fases, com o teu nome" value={voice} onChange={setVoice} />
            {voice ? <VoiceName /> : null}
            <Toggle title="Vibração" sub="Nos botões e nos momentos que contam" value={haptics} onChange={setHaptics} />
          </Up>
          <Up delay={200}>
            <Btn2
              label="Sair da conta"
              onPress={async () => {
                if (refresh) await api('/auth/sair', { method: 'POST', body: { refreshToken: refresh }, auth: false }).catch(() => {});
                clear();
                router.replace('/conta/numero?entrar=1');
              }}
            />
          </Up>
        </View>
      </ScrollView>
    </View>
  );
}

/** Como se diz o nome da pessoa (só para a voz): ouvir, corrigir e voltar a ouvir. */
function VoiceName() {
  const n = useApi<{ nome: string; nomeFalado: string | null }>('/voz/nome', { refocus: false });
  const [txt, setTxt] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const value = txt ?? n.data?.nomeFalado ?? '';
  const listen = () => say({ chave: 'nome-teste' }, { now: true });
  const keep = async () => {
    setMsg(null);
    try {
      await api('/voz/nome', { method: 'PUT', body: { nomeFalado: value.trim() || null } });
      await forgetVoice();
      haptic('success');
      setMsg('Guardado. Ouve outra vez.');
      listen();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <View style={{ gap: 8, paddingVertical: 8 }}>
      <Input label="Como se diz o teu nome" hint="Se a voz disser mal, escreve como se pronuncia (ex.: Nzínga)." placeholder={n.data?.nome?.split(' ')[0] ?? ''} value={value} onChangeText={setTxt} autoCapitalize="words" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Mini label="Ouvir" onPress={listen} />
        <Mini label="Guardar" filled onPress={keep} />
      </View>
      {msg ? <Text style={[T.small, { color: C.muted }]}>{msg}</Text> : null}
    </View>
  );
}

/* ═════════════ PF1 · Editar perfil ═════════════ */
export function EditarPerfilScreen() {
  const me = useApi<any>('/eu', { refocus: false });
  const [f, setF] = useState<{ nome: string; utilizador: string; cidade: string; foto: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (me.data && !f) setF({ nome: me.data.nome ?? '', utilizador: me.data.utilizador ?? '', cidade: me.data.cidade ?? '', foto: me.data.foto ?? null });
  }, [me.data]);
  const photo = async (from: 'camara' | 'galeria') => {
    try {
      const uri = await pickPhoto(from);
      if (uri && f) setF({ ...f, foto: uri });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const save = async () => {
    if (!f) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api('/eu/perfil', { method: 'PATCH', body: { nome: f.nome.trim(), utilizador: f.utilizador || null, cidade: f.cidade.trim() || null, foto: f.foto } });
      const tel = useSession.getState().telefone;
      if (tel) useSession.getState().set({ ultimo: { telefone: tel, nome: r.nome, foto: r.foto ?? null } });
      haptic('success');
      router.back();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen back eyebrow="Perfil público" title="Editar perfil" footer={<Btn label={busy ? 'A guardar…' : 'Guardar'} disabled={!f || f.nome.trim().length < 2 || busy} onPress={save} />}>
      {!f ? (
        me.error ? <Problem error={me.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Face uri={f.foto} name={f.nome} color={me.data?.cor} size={96} ring />
              <View style={{ flex: 1, gap: 8 }}>
                <Btn2 label="Tirar foto" onPress={() => photo('camara')} />
                <Btn2 label="Da galeria" onPress={() => photo('galeria')} />
              </View>
            </View>
          </Up>
          {f.foto ? <Mini label="Tirar a foto" onPress={() => setF({ ...f, foto: null })} /> : null}
          <Up delay={60}>
            <Input label="Nome" value={f.nome} onChangeText={(nome) => setF({ ...f, nome })} maxLength={60} autoCapitalize="words" />
          </Up>
          <Up delay={100}>
            <Input label="Nome de utilizador" value={`@${f.utilizador}`} onChangeText={(t) => setF({ ...f, utilizador: t.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '') })} autoCapitalize="none" autoCorrect={false} maxLength={25} />
          </Up>
          <Up delay={140}>
            <Input label="Cidade" value={f.cidade} onChangeText={(cidade) => setF({ ...f, cidade })} maxLength={40} autoCapitalize="words" />
          </Up>
        </>
      )}
      <Problem error={err} />
    </Screen>
  );
}
