import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { C, T } from './theme';
import { haptic } from './motion';
import { Icon, type IconName } from './brand';
import { RealMap } from './realmap';
import { Btn, Lab, Mini, Note, P, Press, Row, Screen, Seg, Stats, Txt, useInk } from './ui';
import { router } from 'expo-router';
import { useHere } from './screens/tabs';
import { loopKm2, SugestaoLista, SUG_CORES, toCoords, usePlano, useSugestoes } from './sugestoes';
import { useApi } from './lib/query';
import { api } from './lib/api';
import { dist, LUANDA, toLL, type LL } from './lib/geo';
import { dayMonth, km } from './lib/fmt';

/** Um percurso escolhido: sugerido, desenhado ou um dos meus. */
export type Rota = { nome: string; distanciaM: number; pontos: [number, number][]; obrigatorios?: [number, number][]; local?: { nome: string; lat: number; lng: number } };

export const rotaLen = (pts: [number, number][]) => pts.reduce((s, p, i) => (i ? s + dist(toLL(pts[i - 1]!), toLL(p)) : 0), 0);
/** Reduz um traçado a ~150 pontos (cabe nos dados da sala). */
export const thin = (pts: [number, number][], max = 150) => pts.filter((_, i, all) => i % Math.max(1, Math.ceil(all.length / max)) === 0 || i === all.length - 1);

/**
 * Desenhar com lápis (RC1b, CG0b, DV2, GV4): mexe o mapa até a mira estar no sítio e marca
 * a partida, os pontos do caminho, os pontos obrigatórios e a meta. Desfazer tira o último.
 */
export function RouteDrawer({ value, onChange, center, height = 300, etapas, onBack }: { value: Rota | null; onChange: (r: Rota | null) => void; center?: LL | null; height?: number; etapas?: number; /** ‹ por cima do mapa (RC1b, sem cabeçalho). */ onBack?: () => void }) {
  const [aim, setAim] = useState<LL>(center ?? LUANDA);
  const [mode, setMode] = useState<'partida' | 'desenhar' | 'pontos' | 'meta'>(value?.pontos.length ? 'desenhar' : 'partida');
  const pts = value?.pontos ?? [];
  const must = value?.obrigatorios ?? [];
  const len = rotaLen(pts);
  const set = (p: [number, number][], m: [number, number][] = must) => onChange(p.length ? { nome: value?.nome || 'Percurso desenhado', distanciaM: Math.round(rotaLen(p)), pontos: p, obrigatorios: m, local: { nome: value?.local?.nome ?? 'Partida', lat: p[0]![0], lng: p[0]![1] } } : null);
  const here: [number, number] = [aim.latitude, aim.longitude];
  const act = () => {
    haptic('select');
    if (mode === 'partida') {
      set([here, ...pts.slice(1)]);
      setMode('desenhar');
    } else if (mode === 'desenhar') set([...pts, here]);
    else if (mode === 'pontos') set([...pts, here], [...must, here]);
    else set([...pts, here]);
  };
  const undo = () => {
    haptic('tap');
    const last = pts[pts.length - 1];
    set(pts.slice(0, -1), last ? must.filter((m) => m[0] !== last[0] || m[1] !== last[1]) : must);
  };
  // Divisão em etapas iguais (Revezamento).
  const stages = etapas && len ? Array.from({ length: etapas }, (_, i) => Math.round(((i + 1) * len) / etapas)) : [];
  const route = pts.map(toLL);
  return (
    <View style={{ gap: 8 }}>
      <View>
        <RealMap height={height} center={center ?? (route[0] ?? LUANDA)} zoom={15} route={route.length > 1 ? route : undefined} start={route[0] ?? null} me={center ?? null} onRegion={setAim} />
        {/* Mira no centro: o ponto que se marca. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 4, height: 4, backgroundColor: C.accent }} />
          </View>
        </View>
        {onBack ? (
          <Press onPress={onBack} accessibilityLabel="Voltar" style={{ position: 'absolute', left: 16, top: 12, width: 26, height: 26, borderWidth: 1, borderColor: C.ink, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.ink, fontSize: 17, lineHeight: 19, marginTop: -2 }}>‹</Text>
          </Press>
        ) : null}
        <Press onPress={act} style={{ position: 'absolute', right: 10, bottom: 74, backgroundColor: C.accent, paddingHorizontal: 12, height: 36, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={mode === 'pontos' ? 'target' : mode === 'meta' ? 'crown' : 'pencil'} size={16} color={C.ink} />
          <Text style={[T.mini, { color: C.ink }]}>{mode === 'partida' ? 'Marcar partida' : mode === 'desenhar' ? 'Juntar ponto' : mode === 'pontos' ? 'Ponto obrigatório' : 'Marcar meta'}</Text>
        </Press>
        {/* Ferramentas por cima do mapa, em baixo: partida, desenhar, pontos, meta e desfazer. */}
        <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', gap: 4 }}>
          {([['partida', 'flag', 'Partida'], ['desenhar', 'pencil', 'Desenhar'], ['pontos', 'target', 'Pontos'], ['meta', 'crown', 'Meta']] as const).map(([m, ic, t]) => (
            <Press key={m} feedback="select" onPress={() => setMode(m)} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: mode === m ? C.ink : 'rgba(251,250,247,.94)' }}>
              <Icon name={ic} size={18} color={mode === m ? C.paper : C.ink} />
              <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.08, textTransform: 'uppercase', color: mode === m ? C.paper : C.ink }}>{t}</Text>
            </Press>
          ))}
          <Press onPress={undo} disabled={!pts.length} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(251,250,247,.94)', opacity: pts.length ? 1 : 0.5 }}>
            <Icon name="reply" size={18} />
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 9, letterSpacing: 1.08, textTransform: 'uppercase', color: C.ink }}>Desfazer</Text>
          </Press>
        </View>
      </View>
      <View style={{ paddingHorizontal: onBack ? 24 : 0 }}>
        <Stats items={[[`${km(len, 1)} km`, 'Distância'], [String(pts.length), 'Pontos'], [String(must.length), 'Obrigatórios']]} />
      </View>
      {stages.length ? (
        <View style={{ gap: 4 }}>
          {stages.map((m, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <Txt style={T.bodyStrong}>{`Etapa ${i + 1} · ${km(len / etapas!, 1)} km`}</Txt>
              <Text style={[T.small, { color: C.muted }]}>{i === stages.length - 1 ? `Corredor ${i + 1} · meta` : `Corredor ${i + 1} · passa em T${i + 1}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * "Onde se corre" com os três separadores do desenho: Sugeridos, Desenhar e Os meus
 * (CR1, CG0, CP4, CP4D, GV4, CO1).
 */
export function RouteSource({ value, onChange, here, alvoKm = 5, sugeridosTitulo = 'Sugeridos', nota,hideMap=false,onDraw }: { value: Rota | null; onChange: (r: Rota | null) => void; here: LL | null; alvoKm?: number; sugeridosTitulo?: string; nota?: string;hideMap?:boolean;onDraw?:()=>void }) {
  const [tab, setTab] = useState(0);
  const sug = useSugestoes(tab === 0 ? here : null, alvoKm);
  const mine = useApi<any[]>(tab === 2 ? '/actividades' : null);
  const vol = sug.data?.sugestoes ?? [];
  const [pick, setPick] = useState(-1);
  useEffect(() => setPick(-1), [alvoKm]);
  const runs = useMemo(() => (mine.data ?? []).filter((a) => a.desporto === 'corrida' && (a.percurso?.length ?? 0) > 2).slice(0, 8), [mine.data]);
  const { sub } = useInk();
  const place = useApi<any>(value?.local ? `/lugar?lat=${value.local.lat.toFixed(4)}&lng=${value.local.lng.toFixed(4)}` : null, { refocus: false }).data;
  const route = value?.pontos?.map(toLL) ?? null;
  const pickSug = (i: number) => {
    setPick(i);
    const s = vol[i]!;
    onChange({ nome: `Volta ${i + 1} · ${km(s.distanciaM, 1)} km`, distanciaM: s.distanciaM, pontos: thin(s.pontos), local: { nome: 'Partida aqui', lat: s.pontos[0]![0], lng: s.pontos[0]![1] } });
  };
  const tabs: [string, IconName][] = [['Sugeridos', 'star'], ['Desenhar', 'edit'], ['Os meus', 'folder']];
  return (
    <View style={{ gap: 12 }}>
      {/* Mapa com a partida, o sítio escolhido num cartão de areia (alfinete laranja) e de onde vem o percurso. */}
      {!hideMap?<RealMap height={140} center={value?.local ? { latitude: value.local.lat, longitude: value.local.lng } : here ?? LUANDA} zoom={14} me={here} route={route ?? undefined} start={route?.[0] ?? null} fit={route ?? (vol.length ? vol.flatMap(toCoords) : undefined)} routes={!route ? vol.map((x, i) => ({ coords: toCoords(x), color: SUG_CORES[i % SUG_CORES.length]! + '88' })) : undefined} interactive={false} />:null}
      <Lab>Onde se corre</Lab>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 15, backgroundColor: C.sand }}>
        <View style={{ width: 34, height: 34, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="pin" size={18} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{value ? `${place?.zona ?? place?.cidade ?? value.local?.nome ?? value.nome}${value.local?.nome && place?.zona && !/partida/i.test(value.local.nome) ? ` · ${value.local.nome}` : ''}` : 'Ainda por escolher'}</Txt>
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: sub }}>{value ? `Ponto de partida e check-in · ${km(value.distanciaM, 1)} km` : 'Escolhe um percurso em baixo'}</Text>
        </View>
        {value ? <Mini label="Mudar" onPress={() => onChange(null)} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 4, padding: 4, backgroundColor: C.sand }}>
        {tabs.map(([t, ic], i) => (
          <Press key={t} feedback="select" scaleTo={1} onPress={() => i===1&&onDraw?onDraw():setTab(i)} style={{ flex: 1, height: 32, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === i ? C.paper : 'transparent' }}>
            <Icon name={ic} size={13} />
            <Text style={T.chip}>{t}</Text>
          </Press>
        ))}
      </View>
      {tab === 0 ? (
        <View style={{ gap: 12 }}>
          <Lab>{sugeridosTitulo}</Lab>
          {!here ? <Note tone="a">Liga a localização para veres voltas perto de ti.</Note> : null}
          {vol.length ? (
            <View>
              {vol.map((x, i) => {
                const area = loopKm2(x.pontos);
                return (
                  <Press key={x.id} onPress={() => pickSug(i)} scaleTo={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line }}>
                    <View style={{ width: 20, height: 20, borderWidth: 1.5, borderColor: C.ink, backgroundColor: pick === i ? C.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      {pick === i ? <Icon name="check" size={14} color={C.accent} stroke={2} /> : null}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{`Volta ${i + 1} · ${km(x.distanciaM, 1)} km`}</Txt>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: sub }}>{area > 0.05 ? `Fecha ${String(Math.round(area * 10) / 10).replace('.', ',')} km² · começa e acaba aqui` : 'Começa e acaba aqui'}</Text>
                      <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.earth }}>{area > 0.4 ? 'Ideal para Foge!' : 'Ideal para corrida e percurso'}</Text>
                    </View>
                  </Press>
                );
              })}
            </View>
          ) : here ? (
            <P>{sug.loading ? 'A procurar voltas pelas ruas à tua volta…' : 'Sem voltas sugeridas aqui. Desenha uma.'}</P>
          ) : null}
          <Row left={<View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}><Icon name="edit" size={18} /></View>} title="Desenhar com lápis" sub="Traças no mapa · partida, pontos e meta" onPress={() => onDraw?onDraw():setTab(1)} right={<Icon name="chevron" size={18} />} />
        </View>
      ) : null}
      {tab === 1 ? <RouteDrawer value={value} onChange={onChange} center={here} /> : null}
      {tab === 2 ? (
        <View style={{ gap: 6 }}>
          {runs.map((a, i) => (
            <Press
              key={a.id}
              onPress={() => {
                const p = (a.percurso as number[][]).map((x) => [x[0]!, x[1]!] as [number, number]);
                onChange({ nome: `${a.titulo ?? 'Corrida'} · ${dayMonth(a.inicio)}`, distanciaM: a.distanciaM, pontos: thin(p), local: { nome: 'Partida do teu percurso', lat: p[0]![0], lng: p[0]![1] } });
              }}
              style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderWidth: 1, borderColor: hovered ? C.ink : C.line })}
            >
              <Icon name="route" size={18} />
              <View style={{ flex: 1 }}>
                <Txt style={T.bodyStrong}>{`${km(a.distanciaM, 1)} km · ${dayMonth(a.inicio)}`}</Txt>
                <Text style={[T.small, { color: sub }]}>{i === 0 ? 'O mais recente' : 'Já corrido por ti'}</Text>
              </View>
              <Mini label="Usar" />
            </Press>
          ))}
          {mine.data && !runs.length ? <P>Ainda não tens corridas com percurso gravado.</P> : null}
        </View>
      ) : null}
      {nota ? <P>{nota}</P> : null}
    </View>
  );
}

/** CR1 · Desenhar com lápis: traças a volta e segues para o percurso (CR2). */
export function DesenharCorridaScreen() {
  const here = useHere();
  const [r, setR] = useState<Rota | null>(null);
  const setPlano = usePlano((p) => p.setPlano);
  return (
    <Screen back eyebrow="Nova corrida" title="Desenhar" footer={<Btn label="Ver percurso laranja" disabled={!r || r.pontos.length < 2} onPress={() => (setPlano({ pontos: r!.pontos.map(toLL), distanciaM: r!.distanciaM, titulo: 'Percurso desenhado' }), api('/percursos/guardados', { method: 'POST', body: { nome: r!.local?.nome && r!.local.nome !== 'Partida' ? `Desenhado · ${r!.local.nome}` : 'Percurso desenhado', distanciaM: Math.round(r!.distanciaM), pontos: r!.pontos } }).catch(() => {}), router.push(`/percurso?sug=1&alvo=${Math.max(1, Math.round(r!.distanciaM / 1000))}`))} />}>
      <RouteDrawer value={r} onChange={setR} center={here} height={360} />
    </Screen>
  );
}
