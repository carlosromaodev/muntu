import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T, TERRITORY } from '../theme';
import { haptic } from '../motion';
import { RealMap } from '../realmap';
import type { TerritoryFC } from '../realmap.types';
import { Btn, Btn2, Card, Empty, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Two, Txt, Up } from '../ui';
import { BigStat, IconBox, Person, Progress, SegSimple, ShareScreen, Summary } from '../kit';
import { useHere } from './tabs';
import { api } from '../lib/api';
import { useApi } from '../lib/query';
import { dayMonth, dec, first, km } from '../lib/fmt';

/* Território: TE5 disputa, TE6 o meu território, TE7 a tua cor, TE10 histórico, TE11 partilhar. */

// Marcos de área da temporada. Não há resgate de prémios por tamanho na API.
const AREAS = [0.5, 1, 2];
type Mine = { temporada: string; km2: number; circulos: number; cor: string; nome: string | null; desde: string | null; zonas: number; defesas: number };

/* ═════════════ TE6 · O meu território ═════════════ */
export function MeuTerritorioScreen() {
  const q = useApi<Mine>('/territorio/meu');
  const here = useHere();
  const map = useApi<TerritoryFC>(here ? `/territorio?lat=${here.latitude.toFixed(4)}&lng=${here.longitude.toFixed(4)}` : null);
  const [edit, setEdit] = useState<string | null>(null);
  const m = q.data;
  const next = AREAS.find((km2) => (m?.km2 ?? 0) < km2);
  const days = m?.desde ? Math.max(1, Math.round((Date.now() - +new Date(m.desde)) / 86_400_000)) : 0;
  const mineOnly = map.data ? { ...map.data, features: map.data.features.filter((f) => f.properties.eu) } : null;
  const save = async () => {
    if (!edit || edit.trim().length < 2) return;
    await api('/territorio/nome', { method: 'PUT', body: { nome: edit.trim() } }).catch(() => {});
    haptic('success');
    setEdit(null);
    q.reload();
  };
  return (
    <Screen back eyebrow="Nome do teu território" title={m?.nome ?? 'O meu território'} footer={<Two><Btn2 label="Partilhar" href="/territorio/partilhar" /><Btn label="Aumentar" href="/territorio/fechar" /></Two>}>
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {!m && !q.error ? <Loading /> : null}
      {m ? (
        <>
          {here ? <RealMap height={220} center={here} zoom={14} territory={mineOnly} /> : null}
          {edit !== null ? (
            <View style={{ gap: 8 }}>
              <Input label="Nome" value={edit} onChangeText={setEdit} maxLength={40} placeholder="Recanto 6AM" />
              <Two>
                <Btn2 label="Cancelar" onPress={() => setEdit(null)} />
                <Btn label="Guardar nome" onPress={save} />
              </Two>
            </View>
          ) : (
            <Mini label={m.nome ? 'Mudar o nome' : 'Dar um nome'} onPress={() => setEdit(m.nome ?? '')} />
          )}
          <Stats items={[[dec(m.km2, 2), 'km²'], [days ? `${days} dia${days === 1 ? '' : 's'}` : '–', 'Posse'], [String(m.defesas), 'Defesas']]} />
          <Lab>Área conquistada este mês</Lab>
          {next ? (
            <Progress left={`${dec(m.km2, 2)} de ${dec(next, 1)} km²`} right={`Faltam ${dec(next - m.km2, 2)} km²`} pct={100 * m.km2 / next} />
          ) : <P>Já conquistaste pelo menos 2 km² nesta temporada.</P>}
          <Row left={<IconBox name="list" />} title="Histórico" sub="Ganhos, perdas e defesas" href="/territorio/historico" />
          <Row left={<View style={{ width: 34, height: 34, backgroundColor: m.cor }} />} title="A tua cor" sub="Única no teu bairro" href="/territorio/cor" />
          <Row left={<IconBox name="lock" />} title="Segurança" sub="Zona de casa escondida e horários" href="/territorio/regras" />
        </>
      ) : null}
    </Screen>
  );
}

/* ═════════════ TE7 · A tua cor ═════════════ */
export function TerritorioCorScreen() {
  const mine = useApi<Mine>('/territorio/meu');
  const used = useApi<{ ocupadas: string[] }>('/territorio/cores');
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cur = sel ?? mine.data?.cor ?? TERRITORY[0].hex;
  const taken = new Set((used.data?.ocupadas ?? []).map((x) => x.toLowerCase()));
  const save = async () => {
    setErr(null);
    try {
      await api('/eu/perfil', { method: 'PATCH', body: { cor: cur } });
      haptic('success');
      router.back();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const name = TERRITORY.find((x) => x.hex === cur)?.name ?? 'A tua cor';
  return (
    <Screen back eyebrow="Cada atleta tem uma cor única na cidade" title="A tua cor" footer={<Btn label="Guardar cor" onPress={save} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {TERRITORY.map((c) => {
          const occ = taken.has(c.hex.toLowerCase()) && c.hex !== mine.data?.cor;
          return (
            <Press key={c.hex} onPress={occ ? undefined : () => (setSel(c.hex), haptic('select'))} style={{ width: '22%', minWidth: 70, gap: 6, opacity: occ ? 0.35 : 1 }}>
              <View style={{ height: 56, backgroundColor: c.hex, borderWidth: cur === c.hex ? 3 : 0, borderColor: C.ink }} />
              <Text style={T.mini}>{`${c.name}${occ ? ' · ocupada' : ''}`}</Text>
            </Press>
          );
        })}
      </View>
      <P>As cores com pouca opacidade já pertencem a outros atletas do teu bairro. A tua aparece em todos os mapas e no cartão de resultado.</P>
      <Lab>Pré-visualização</Lab>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: cur, opacity: 0.85 }} />
          <View>
            <Txt style={T.bodyStrong}>{name}</Txt>
            <Lab>{`${mine.data?.nome ?? 'O teu território'} · ${dec(mine.data?.km2 ?? 0, 2)} km²`}</Lab>
          </View>
        </View>
      </Card>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ TE10 · Histórico ═════════════ */
type Hist = { ganhos: number; perdidos: number; maiorKm2: number; lista: any[] };
export function TerritorioHistoricoScreen() {
  const q = useApi<Hist>('/territorio/historico');
  const mine = useApi<Mine>('/territorio/meu');
  const [f, setF] = useState(0);
  const items = (q.data?.lista ?? []).filter((x) => f === 0 || (f === 1 ? x.tipo === 'ganho' : x.tipo === 'perdido'));
  const days = mine.data?.desde ? Math.max(1, Math.round((Date.now() - +new Date(mine.data.desde)) / 86_400_000)) : 0;
  return (
    <Screen back eyebrow={`${mine.data?.nome ?? 'O teu território'} e anteriores`} title="Histórico">
      {q.data ? <Stats items={[[String(q.data.ganhos), 'Ganhos'], [String(q.data.perdidos), 'Perdidos'], [dec(q.data.maiorKm2, 2), 'Maior km²'], [String(days), 'Dias de posse']]} /> : <Loading />}
      <SegSimple options={['Tudo', 'Ganhos', 'Perdidos']} value={f} onChange={setF} />
      {items.map((x, i) => (
        <Up key={x.id + x.tipo} delay={Math.min(i * 30, 200)}>
          {x.tipo === 'ganho' ? (
            <Row first={i === 0} left={<IconBox name="territory" tone="orange" />} title={`Fechaste um círculo de ${dec(x.km2, 2)} km²`} sub={`${dayMonth(x.em)} · ${km(x.perimetroM, 1)} km${x.tiraste.length ? ` · tiraste a ${x.tiraste.map((t: any) => first(t.nome)).join(', ')}` : ''}`} right={<St t="Ganho" tone="g" />} href={x.actividadeId ? `/actividade?id=${x.actividadeId}` : undefined} />
          ) : (
            <Row first={i === 0} left={<View style={{ width: 34, height: 34, backgroundColor: x.por.cor }} />} title={`${first(x.por.nome)} tirou-te ${dec(x.km2, 2)} km²`} sub={dayMonth(x.em)} right={<St t="Perdido" tone="r" />} href={`/territorio/disputa?atleta=${x.por.atletaId}&km2=${x.km2}`} />
          )}
        </Up>
      ))}
      {q.data && !items.length ? (
        q.data.lista.length ? <Empty title={f === 2 ? 'Ainda não perdeste território' : 'Ainda não ganhaste território'} /> :
          <Empty title="Ainda sem histórico" sub="Fecha o teu primeiro círculo a correr." action={<Mini label="Fechar um círculo" href="/territorio/fechar" />} />
      ) : null}
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
    </Screen>
  );
}

/* ═════════════ TE5 · Território em disputa ═════════════ */
export function TerritorioDisputaScreen() {
  const { atleta, km2 } = useLocalSearchParams<{ atleta: string; km2?: string }>();
  const p = useApi<any>(atleta ? `/atletas/${atleta}` : null);
  const a = p.data;
  const name = a?.nome ?? 'Este atleta';
  return (
    <Screen back eyebrow="Território em disputa" title={first(name)} footer={<Two><Btn2 label={`Desafiar ${first(name)}`} href={`/chase?adversario=${atleta}`} /><Btn label="Defender agora" href="/territorio/fechar" /></Two>}>
      {a ? <Person first name={a.nome} color={a.cor} photo={a.foto} sub={[a.nivel ? `Nível ${a.nivel}` : null, a.grupo ?? null].filter(Boolean).join(' · ') || 'Atleta'} right={<Mini label="Perfil" href={`/atleta?id=${atleta}`} />} /> : p.error ? <Problem error={p.error} /> : <Loading />}
      <Summary rows={[['Ficou com', km2 ? `${dec(Number(km2), 2)} km² teus` : 'parte do teu território'], ['Para recuperar', 'Fecha um círculo novo por cima'], ['Horário', 'Entre 22:00 e 05:00 nada muda de dono']]} />
      <Note>Defendes o teu território voltando a correr à volta dele. Quem fecha o último círculo fica com a parte em comum.</Note>
    </Screen>
  );
}

/* ═════════════ TE11 · Partilhar território ═════════════ */
export function TerritorioPartilharScreen() {
  const m = useApi<Mine>('/territorio/meu').data;
  const lb = useApi<any>('/territorio/classificacao');
  const pos = lb.data?.lista?.findIndex((x: any) => x.eu);
  return (
    <ShareScreen kicker={`Território${pos != null && pos >= 0 ? ` · ${pos + 1}.º` : ''}`} title={m?.nome ? `O meu território · ${m.nome}` : 'O meu território no MUNTU RUN'} sub={m ? `${dec(m.km2, 2)} km² · ${m.circulos} círculo${m.circulos === 1 ? '' : 's'} este mês` : ''}>
      {m ? <BigStat n={dec(m.km2, 2)} l="km²" color={m.cor} /> : null}
    </ShareScreen>
  );
}
