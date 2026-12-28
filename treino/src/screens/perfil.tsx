import React, { useEffect, useState } from 'react';
import { Text, TextInput, View, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Bar, Btn, Btn2, Card, Chips, Empty, Input, KV, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, St, Stats, Toggle, Two, Txt, Up } from '../ui';
import { Choices, Composer, Done, IconBox, InkHero, KAV, kz, MessageList, Person, Progress, SegSimple, shareText, Summary, type Msg } from '../kit';
import { api, useSession } from '../lib/api';
import { useApi } from '../lib/query';
import { createRoom, dmKey, patchMember, patchRoom, sendMessage, useMessages, useRoom, useRooms } from '../lib/rooms';
import { flush, pendingList } from '../lib/pending';
import { dayMonth, dur, first, km, num, pace, toDate, when } from '../lib/fmt';

/* Histórico de corridas. A rota original /publicacoes mantém os links guardados. */
export function PublicacoesScreen() {
  const acts = useApi<any[]>('/actividades');
  const [f, setF] = useState(0);
  const runs = (acts.data ?? []).filter((a) => a.desporto === 'corrida');
  const list = f === 1 ? runs.filter((a) => a.recorde === true) : runs;
  const tones = [C.ink, C.sand, C.accent, C.sand, C.ink, C.dk2];
  return (
    <Screen back eyebrow="Corridas recentes" title="Histórico" footer={list.length ? <Two><Btn2 label="Cartão" href={`/cartao?id=${list[0].id}`} /><Btn label="Nova corrida" href="/nova-corrida" /></Two> : undefined}>
      <SegSimple options={['Todas', 'Recordes']} value={f} onChange={setF} />
      {acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : null}
      {acts.data && !list.length ? (
        f && runs.length
          ? <Empty title="Ainda sem recordes" sub="As corridas com recordes oficiais ficam aqui." action={<Mini label="Ver todas" onPress={() => setF(0)} />} />
          : <Empty title="Ainda sem corridas" sub="Grava a primeira corrida com o GPS do telefone." action={<Mini label="Nova corrida" href="/nova-corrida" />} />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {list.map((a, i) => {
          const bg = tones[i % tones.length]!;
          const dark = bg === C.ink || bg === C.dk2;
          const fg = dark ? C.paper : C.ink;
          return (
            <Up key={a.id} delay={Math.min(i * 30, 240)} style={{ width: '32.4%' }}>
              <Press href={`/actividade?id=${a.id}`} scaleTo={0.96} style={{ aspectRatio: 1, backgroundColor: bg, padding: 8, justifyContent: 'flex-end' }}>
                {i % 3 === 2 ? (
                  <>
                    <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 24, color: fg }}>{dur(a.tempoMovimentoS)}</Text>
                    <Text style={[T.tab, { color: fg }]}>{`${km(a.distanciaM, 1)} km`}</Text>
                  </>
                ) : (
                  <Text style={[T.small, { color: fg, fontFamily: 'Outfit_500Medium' }]} numberOfLines={2}>{`${km(a.distanciaM, 1)} km · ${dayMonth(a.inicio)}`}</Text>
                )}
              </Press>
            </Up>
          );
        })}
      </View>
      {acts.loading && !acts.data ? <Loading /> : null}
    </Screen>
  );
}

/* ═════════════ PF3 · Mensagens ═════════════ */
export function MensagensScreen() {
  const { com } = useLocalSearchParams<{ com?: string }>();
  if (com) return <Conversa com={com} />;
  return <Conversas />;
}
function Conversas() {
  const list = useApi<any[]>('/conversas');
  const [q, setQ] = useState('');
  const people = useApi<any[]>(q.trim().length >= 2 ? `/atletas?q=${encodeURIComponent(q.trim())}` : null);
  const unread = (list.data ?? []).reduce((s, c) => s + c.porLer, 0);
  const href = (c: any) => (c.tipo === 'dm' ? `/mensagens?com=${c.atletaId}` : c.tipo === 'grupo' ? `/grupo-chat?id=${c.chave.slice(6)}` : `/sala?id=${c.chave.slice(5)}`);
  return (
    <Screen back eyebrow={unread ? `${unread} por ler` : 'Tudo lido'} title="Mensagens">
      <TextInput value={q} onChangeText={setQ} placeholder="Procurar pessoas ou marcas" placeholderTextColor={C.faint} style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }]} />
      {q.trim().length >= 2 ? (
        (people.data ?? []).map((a, i) => <Person key={a.id} first={i === 0} name={a.nome} sub={a.utilizador ? `@${a.utilizador}` : undefined} color={a.cor} photo={a.foto} onPress={() => router.push(`/mensagens?com=${a.id}`)} right={<Mini label="Escrever" />} />)
      ) : list.error ? (
        <Problem error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <Loading />
      ) : list.data.length ? (
        list.data.map((c, i) => (
          <Row
            key={c.chave}
            first={i === 0}
            left={c.tipo === 'dm' ? <View style={{ width: 34, height: 34, backgroundColor: c.cor ?? C.sand, alignItems: 'center', justifyContent: 'center' }}><Text style={[T.mini, { color: C.paper }]}>{c.titulo.split(' ').map((w: string) => w[0]).slice(0, 2).join('')}</Text></View> : <IconBox name={c.tipo === 'grupo' ? 'community' : c.tipo === 'act' ? 'message' : 'flag'} />}
            title={c.titulo}
            sub={`${c.tipo === 'dm' ? '' : `${first(c.autor)}: `}${c.ultima}`}
            right={c.porLer ? <St t={String(c.porLer)} tone="o" /> : <Text style={[T.tab, { color: C.muted }]}>{c.em ? when(c.em) : ''}</Text>}
            href={href(c)}
          />
        ))
      ) : (
        <Empty title="Sem conversas" sub="Procura alguém pelo nome para escrever. O chat dos teus grupos e salas também aparece aqui." />
      )}
    </Screen>
  );
}
function Conversa({ com }: { com: string }) {
  const me = useSession((s) => s.userId);
  const other = useApi<any>(`/atletas/${com}`);
  const key = me ? dmKey(me, com) : null;
  const m = useMessages(key);
  return (
    <Screen back eyebrow={other.data?.utilizador ? `@${other.data.utilizador}` : 'Mensagem'} title={other.data?.nome ?? '…'} scroll={false} flush right={<Mini label="Perfil" href={`/atleta?id=${com}`} />}>
      <KAV>
        {m.error ? <View style={{ padding: 16 }}><Problem error={m.error} /></View> : <MessageList items={(m.data ?? []) as Msg[]} empty="Escreve a primeira mensagem." />}
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: C.line }}>
          <Composer onSend={async (t) => (key ? (await sendMessage(key, { texto: t }).catch(() => {}), m.reload()) : undefined)} />
        </View>
      </KAV>
    </Screen>
  );
}

/* ═════════════ FU7 · Aplausos e comentários ═════════════ */
export function ComentariosScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const a = useApi<any>(`/actividades/${id}`);
  const m = useMessages(a.data?.desporto === 'corrida' ? `act:${id}` : null, 8000);
  const owner = useApi<any>(a.data?.desporto === 'corrida' && !a.data.eu ? `/atletas/${a.data.atletaId}` : null);
  const me = useSession((s) => s.userId);
  const d = a.data;
  const mine = d?.atletaId === me;
  const clap = async () => {
    if (!d) return;
    await api(`/actividades/${id}/aplausos`, { method: d.aplausos?.meu ? 'DELETE' : 'POST' }).catch(() => {});
    haptic('success');
    a.reload();
  };
  const [writing, setWriting] = useState(false);
  return (
    <Screen back eyebrow={d ? `${mine ? 'Tu' : owner.data?.nome ?? '…'} · ${when(d.inicio)}` : 'Corrida'} title={d ? `${km(d.distanciaM, 1)} km · ${dur(d.tempoMovimentoS)}` : '…'} footer={d ? <Btn2 label={mine ? 'Ver a corrida' : 'Ver cartão'} href={mine ? `/actividade?id=${id}` : `/cartao?id=${id}`} /> : undefined}>
      {!d ? (
        a.error ? <Problem error={a.error} /> : <Loading />
      ) : (
        <>
          <Up>
            <Stats items={[[pace(d.ritmoSKm), 'Ritmo'], [d.fcMedia ? String(d.fcMedia) : '–', 'FC média'], [km(d.distanciaM, 1), 'Km']]} />
          </Up>
          <Up delay={60}>
            <Two>
              <Btn label={`${d.aplausos?.meu ? 'Aplaudiste' : 'Aplaudir'} · ${d.aplausos?.total ?? 0}`} onPress={clap} />
              <Btn2 label="Comentar" onPress={() => setWriting(true)} />
            </Two>
          </Up>
          {writing ? (
            <Up>
              <Composer placeholder="Escreve um comentário" onSend={async (t) => (await sendMessage(`act:${id}`, { texto: t }).catch(() => {}), m.reload(), setWriting(false))} />
            </Up>
          ) : null}
          <Up delay={120}>
            <Lab>{`Comentários · ${m.data?.length ?? 0}`}</Lab>
            {(m.data ?? []).map((c: any, i: number) => (
              <Person key={c.id} first={i === 0} name={c.eu ? 'Tu' : c.nome} me={c.eu} color={c.cor} photo={c.foto} sub={c.texto} />
            ))}
            {m.data && !m.data.length ? <P>Ainda sem comentários.</P> : null}
          </Up>
        </>
      )}
    </Screen>
  );
}

/* ═════════════ FU13 · Sincronização (actividades gravadas sem rede) ═════════════ */
export function SincronizarScreen() {
  const [items, setItems] = useState<{ id: string; desporto: string; inicio: string; distanciaM: number; pontos: number; enviada: boolean }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const recent = useApi<any[]>('/actividades', { refocus: false });
  const run = async () => {
    setBusy(true);
    setErr(null);
    try {
      for (let i = 0; i < 10; i++) {
        const sent = await flush();
        if (!sent) break;
        const remaining = new Set((await pendingList()).map((x) => x.id));
        setItems((cur) => (cur ?? []).map((x) => ({ ...x, enviada: !remaining.has(x.id) })));
        haptic('success');
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    pendingList().then((l) => {
      setItems(l.map((x) => ({ ...x, enviada: false })));
      if (l.length) run();
    }).catch((e) => { setItems([]); setErr((e as Error).message); });
  }, []);
  const left = (items ?? []).filter((x) => !x.enviada).length;
  const done = (items ?? []).length - left;
  // Sem nada por enviar: as últimas actividades, já no servidor.
  const rows = items?.length ? items : (recent.data ?? []).filter((a) => a.desporto === 'corrida').slice(0, 3).map((a) => ({ id: a.id, desporto: a.desporto, inicio: a.inicio, distanciaM: a.distanciaM, pontos: -1, enviada: true }));
  return (
    <Screen back eyebrow={left ? 'Corridas por enviar' : 'Corridas'} title={busy ? 'A sincronizar' : 'Sincronização'} footer={left ? <Btn label={busy ? 'A enviar…' : 'Tentar de novo'} disabled={busy} onPress={run} /> : <Btn label="Ver histórico" href="/publicacoes" />}>
      {items === null ? (
        <Loading />
      ) : (
        <>
          <View>
            {rows.map((x, i) => (
              <Row key={x.id} first={i === 0} title={`Corrida${x.distanciaM ? ` · ${km(x.distanciaM, 1)} km` : ''} · ${when(x.inicio)}`} sub={x.pontos >= 0 ? `${num(x.pontos)} pontos GPS` : 'No servidor'} right={<St t={x.enviada ? 'Enviada' : busy ? 'A enviar' : 'Pendente'} tone={x.enviada ? 'g' : 'a'} />} />
            ))}
          </View>
          {items.length ? <Bar pct={(done / items.length) * 100} /> : null}
          {!items.length && recent.error ? <Problem error={recent.error} onRetry={recent.reload} /> : null}
          {!items.length && !recent.data && !recent.error ? <Loading /> : null}
          {!rows.length && recent.data ? <Empty title="Sem corridas por enviar" sub="As corridas gravadas sem rede ficam aqui até serem sincronizadas." /> : null}
          {left ? <Note tone="k">Mantém a ligação à rede até ao fim do envio.</Note> : null}
          {err ? <Problem error={err} /> : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ A8b · Receber prémios (conta para transferências) ═════════════ */
const BANKS = ['BAI', 'BFA', 'BIC', 'BPC', 'Atlântico', 'Sol', 'Keve', 'Outro'];
export function PagamentosScreen() {
  const { conta } = useLocalSearchParams<{ conta?: string }>();
  const cur = useApi<any>('/eu/pagamentos');
  const [iban, setIban] = useState('');
  const [titular, setTitular] = useState('');
  const [banco, setBanco] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!cur.data) return;
    setIban(cur.data.iban ?? '');
    setTitular(cur.data.titular ?? '');
    const i = BANKS.indexOf(cur.data.banco);
    setBanco(i >= 0 ? i : null);
  }, [cur.data]);
  const next = () => (conta ? router.push('/conta/jogos') : router.canGoBack() ? router.back() : router.replace('/perfil'));
  const save = async () => {
    setErr(null);
    try {
      await api('/eu/pagamentos', { method: 'PUT', body: { iban, titular, banco: banco === null ? '' : BANKS[banco] } });
      haptic('success');
      setOk(true);
      setTimeout(next, 500);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const fmtIban = iban.replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
  return (
    <Screen back eyebrow={conta ? 'Opcional' : 'Perfil · pagamentos'} title="Receber prémios" step={conta ? 3 : undefined} footer={<Two><Btn2 label="Mais tarde" onPress={next} /><Btn label="Guardar" disabled={iban.replace(/\s/g, '').length < 25 || titular.trim().length < 3 || banco === null} onPress={save} /></Two>}>
      <Up>
        <Card tone="orange">
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name="gift" size={20} />
            <P color={C.ink} style={{ flex: 1 }}>Bolsas e prémios de marcas são transferidos para esta conta.</P>
          </View>
        </Card>
      </Up>
      <Up delay={60}>
        <Input label="IBAN" value={fmtIban} onChangeText={(t) => setIban(t.replace(/\s/g, ''))} placeholder="AO06 ____ ____ ____ ____ ____ _" autoCapitalize="characters" maxLength={33} />
      </Up>
      <Up delay={100}>
        <Input label="Titular" value={titular} onChangeText={setTitular} maxLength={80} />
      </Up>
      <Up delay={140} style={{ gap: 6 }}>
        <Lab>Banco</Lab>
        <Chips options={BANKS} value={banco === null ? [] : [banco]} onChange={(v) => setBanco(v[0] ?? null)} />
      </Up>
      {ok ? <Note tone="g">Guardado.</Note> : <Note tone="g">Podes adicionar ou mudar depois em Perfil · Pagamentos.</Note>}
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ PF4 · Patrocina-me (media kit) ═════════════ */
const OFFERS: [string, string, string][] = [
  ['Camisola ou equipamento', 'Visto em todas as corridas do mês', 'run'],
  ['Boné, garrafa ou acessório', 'Nas corridas em grupo', 'gift'],
  ['Fotos e vídeos com o material', 'Instagram e TikTok', 'camera'],
];
export function PatrocinaMeScreen() {
  const me = useApi<any>('/eu');
  const pub = useApi<any>(me.data ? `/atletas/${me.data.id}` : null);
  const acts = useApi<any[]>('/actividades');
  const month = (acts.data ?? []).filter((a) => a.desporto === 'corrida' && Date.now() - +toDate(a.inicio) < 30 * 86_400_000).length;
  const kit = useApi<any>(me.data ? `/atletas/${me.data.id}/media-kit` : null);
  const [prices, setPrices] = useState(['25000', '10000', '15000']);
  const [aceita, setAceita] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (kit.data?.pacotes?.length === 3) setPrices(kit.data.pacotes.map((p: any) => String(p.valorKz)));
  }, [kit.data]);
  const on = aceita ?? !!kit.data?.aceita;
  const save = async (a = on) => {
    await api('/eu/media-kit', { method: 'PUT', body: { aceita: a, pacotes: OFFERS.map(([t, sub], i) => ({ t, s: sub, valorKz: Number(prices[i]) || 0 })) } }).catch(() => {});
    setSaved(true);
  };
  const text = me.data ? `${me.data.nome} no MUNTU RUN: ${pub.data?.seguidores ?? 0} seguidores, ${month} corridas no último mês. Patrocina-me: camisola ${kz(+prices[0]!)}, acessório ${kz(+prices[1]!)}, conteúdo ${kz(+prices[2]!)}. treinos.muntu.ao/@${me.data.utilizador ?? ''}` : '';
  return (
    <Screen flush footer={<View style={{ gap: 6 }}><Two><Btn2 label="Pré-visualizar" onPress={async () => (await save(), router.push('/media-kit'))} /><Btn label="Guardar" onPress={() => save()} /></Two><Two><Btn2 label="Propostas" href="/propostas" /><Btn2 label="Partilhar media kit" onPress={() => shareText(text)} /></Two></View>}>
      <InkHero back eyebrow="Disponível para marcas" title="Leva a tua marca nas minhas corridas" sub="Uso o material da tua marca nas corridas, despiques e eventos." />
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Up>
          <Stats items={[[String(pub.data?.seguidores ?? '–'), 'Seguidores'], [String(month), 'Corridas/mês'], [String(pub.data?.corridas ?? '–'), 'Corridas']]} />
        </Up>
        <Up delay={80}>
          <Lab>O que uso da marca · preço</Lab>
          {OFFERS.map(([t, s, ic], i) => (
            <Row key={t} first={i === 0} left={<IconBox name={ic as never} />} title={t} sub={s} right={<TextInput value={prices[i]} onChangeText={(v) => setPrices(prices.map((p, j) => (j === i ? v.replace(/\D/g, '') : p)))} keyboardType="number-pad" style={[Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, { width: 90, textAlign: 'right', fontFamily: 'Outfit_500Medium', fontSize: 15, color: C.ink, borderBottomWidth: 1, borderColor: C.lineStrong }]} />} />
          ))}
        </Up>
        <Toggle title="Aceito patrocínios" sub="O botão Patrocinar aparece no teu perfil" value={on} onChange={(v) => (setAceita(v), save(v))} />
        {saved ? <Note tone="g">Media kit guardado.</Note> : null}
        <Up delay={140}>
          <Note tone="g">A marca combina contigo no chat e paga-te directamente. O MUNTU não fica com nada.</Note>
        </Up>
      </View>
    </Screen>
  );
}

/* ═════════════ PF5 · Propostas ═════════════ */
export function PropostasScreen() {
  const list = useRooms('proposta');
  const [t, setT] = useState(0);
  const groups = [(r: any) => r.estado === 'aberta' && r.euEstado === 'convidado', (r: any) => r.estado === 'a_decorrer' || (r.estado === 'aberta' && r.euEstado !== 'convidado'), (r: any) => r.estado === 'terminada'];
  const items = (list.data ?? []).filter(groups[t]!);
  const counts = groups.map((g) => (list.data ?? []).filter(g).length);
  return (
    <Screen back eyebrow="Patrocínios" title="Propostas" footer={<Two><Btn2 label="Media kit" href="/patrocina-me" /><Btn label="Receber pagamentos" href="/pagamentos" /></Two>}>
      <SegSimple options={[`Novas ${counts[0]}`, `Activas ${counts[1]}`, `Concluídas ${counts[2]}`]} value={t} onChange={setT} />
      {list.error ? <Problem error={list.error} onRetry={list.reload} /> : null}
      {items.map((r, i) => (
        <Up key={r.id} delay={i * 60}>
          <Card tone={t === 0 ? 'ink' : 'sand'} href={`/acordo?id=${r.id}`}>
            <Lab color={t === 0 ? C.accent : undefined}>{t === 0 ? 'Nova proposta · abre o chat' : r.estado === 'terminada' ? 'Concluída' : 'Activa'}</Lab>
            <Txt style={T.h3}>{r.dados.marca ?? r.titulo}</Txt>
            <P>{r.titulo}</P>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Lab>{kz(r.dados.valorKz ?? 0)}</Lab>
              <Lab>{r.dados.responderAte ? `Responder até ${r.dados.responderAte}` : `${(r.dados.entregas ?? []).filter((e: any) => e.feito).length} de ${(r.dados.entregas ?? []).length} entregas`}</Lab>
            </View>
          </Card>
        </Up>
      ))}
      {list.data && !items.length ? <Empty title={['Sem propostas novas', 'Sem acordos activos', 'Ainda nada concluído'][t]!} sub="Partilha o teu media kit: as marcas propõem-te um acordo e falam contigo no chat." action={<Mini label="Media kit" href="/patrocina-me" />} /> : null}
      <Note>Cada proposta abre uma conversa com a marca. O pagamento é feito pela marca para o teu IBAN.</Note>
    </Screen>
  );
}

/* ═════════════ PA4/PF5 · Propor um patrocínio a um atleta (quem representa a marca) ═════════════ */
export function ProporScreen() {
  const { atleta } = useLocalSearchParams<{ atleta: string }>();
  const a = useApi<any>(atleta ? `/atletas/${atleta}` : null);
  const [marca, setMarca] = useState('');
  const [o, setO] = useState('');
  const [valor, setValor] = useState('');
  const [entregas, setEntregas] = useState('Despique de 10 km com a camisola\n2 publicações no Instagram');
  const [ate, setAte] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setErr(null);
    try {
      const r = await createRoom({ tipo: 'proposta', titulo: o.trim(), convidados: [atleta], dados: { marca: marca.trim(), valorKz: Number(valor.replace(/\D/g, '')), entregas: entregas.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ t, feito: false })), responderAte: ate.trim(), transferencias: [] } });
      await sendMessage(`sala:${r.id}`, { tipo: 'proposta', texto: o.trim(), dados: { detalhe: `${kz(Number(valor.replace(/\D/g, '')))} · ${marca.trim()}` } });
      haptic('success');
      router.replace(`/acordo?id=${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Screen back eyebrow={a.data ? `Para ${a.data.nome}` : 'Patrocínio'} title="Propor acordo" footer={<Btn label="Enviar proposta" disabled={marca.trim().length < 2 || o.trim().length < 3 || !Number(valor.replace(/\D/g, ''))} onPress={send} />}>
      <Input label="Marca" value={marca} onChangeText={setMarca} placeholder="SportZone Luanda" maxLength={40} />
      <Input label="O que propões" value={o} onChangeText={setO} placeholder="Camisola SportZone em 4 corridas" maxLength={80} />
      <Two>
        <Input label="Valor" value={valor} onChangeText={setValor} keyboardType="number-pad" placeholder="120 000 Kz" />
        <Input label="Responder até" value={ate} onChangeText={setAte} placeholder="8 Nov" maxLength={20} />
      </Two>
      <Input label="Entregas (uma por linha)" value={entregas} onChangeText={setEntregas} multiline style={{ minHeight: 80 }} />
      <Note>O atleta aceita ou faz uma contraproposta no chat. Pagas tu directamente para o IBAN do atleta.</Note>
      {err ? <Problem error={err} /> : null}
    </Screen>
  );
}

/* ═════════════ PF6 · Acordo e pagamento ═════════════ */
export function AcordoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const r = q.data;
  const pay = useApi<any>('/eu/pagamentos');
  if (!r) return <Screen back eyebrow="Patrocínio" title="Acordo">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const brandSide = r.gerir;
  const athlete = r.membros.find((m) => !m.eu && m.papel !== 'organizador') ?? r.membros.find((m) => m.papel !== 'organizador');
  const accepted = r.estado !== 'aberta' || r.membros.some((m) => m.papel !== 'organizador' && m.estado === 'pronto');
  const entregas: { t: string; feito: boolean; quando?: string }[] = r.dados.entregas ?? [];
  const transf: { valorKz: number; em: string }[] = r.dados.transferencias ?? [];
  const accept = async () => {
    await patchMember(r.id, athlete!.atletaId, { estado: 'pronto' });
    await sendMessage(`sala:${r.id}`, { texto: 'Aceito a proposta.' });
    haptic('success');
    q.reload();
  };
  const toggle = async (i: number) => {
    if (!brandSide && !r.eu) return;
    const n = entregas.map((e, j) => (j === i ? { ...e, feito: !e.feito, quando: new Date().toISOString() } : e));
    await patchRoom(r.id, { dados: { entregas: n }, estado: r.estado === 'aberta' ? 'a_decorrer' : r.estado }).catch(() => {});
    q.reload();
  };
  const transfer = async () => {
    const half = Math.round((r.dados.valorKz ?? 0) / 2);
    await patchRoom(r.id, { dados: { transferencias: [...transf, { valorKz: transf.length ? (r.dados.valorKz ?? 0) - half : half, em: new Date().toISOString() }] }, estado: 'a_decorrer' });
    await sendMessage(`sala:${r.id}`, { texto: `Transferência enviada para o teu IBAN.` });
    q.reload();
  };
  const got: number[] = athlete?.dados.recebidas ?? [];
  const received = async (i: number) => {
    const me = r.membros.find((m) => m.eu);
    if (!me) return;
    await patchMember(r.id, me.atletaId, { dados: { recebidas: [...got, i] } });
    await sendMessage(`sala:${r.id}`, { texto: `Recebi ${kz(transf[i]!.valorKz)}. Obrigado!` }).catch(() => {});
    router.push(`/pagamento-recebido?id=${r.id}&i=${i}`);
  };
  return (
    <Screen
      back
      eyebrow={`${r.dados.marca ?? 'Marca'} · ${accepted ? 'acordo aceite' : 'proposta'}`}
      title="Acordo"
      footer={
        <Two>
          <Btn2 label="Abrir chat" href={`/sala-chat?id=${r.id}`} />
          {!accepted && !brandSide ? <Btn label="Aceitar" onPress={accept} /> : brandSide ? <Btn label="Transferi" disabled={transf.length >= 2} onPress={transfer} /> : <Btn label="Ver propostas" href="/propostas" />}
        </Two>
      }
    >
      <Summary rows={[['Valor', kz(r.dados.valorKz ?? 0)], ['Paga', `${r.dados.marca ?? 'A marca'}, directamente para ti`], ['Para', brandSide ? athlete?.nome ?? '–' : pay.data?.iban ? `${pay.data.iban.slice(0, 8)} **** ${pay.data.iban.slice(-4)} · ${pay.data.banco}` : 'Falta o IBAN']]} />
      {!brandSide && !pay.data?.iban ? <Mini label="Adicionar IBAN" href="/pagamentos" /> : null}
      <Lab>Entregas</Lab>
      {entregas.map((e, i) => (
        <Row key={e.t} first={i === 0} left={<IconBox name={e.feito ? 'check' : 'timer'} />} title={e.t} sub={e.feito && e.quando ? `Feito ${dayMonth(e.quando)}` : 'Por fazer'} right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><St t={e.feito ? 'Feito' : 'Por fazer'} tone={e.feito ? 'g' : 'a'} />{accepted ? <Mini label={e.feito ? 'Desfazer' : 'Feito'} onPress={() => toggle(i)} /> : null}</View>} />
      ))}
      {transf.map((t, i) => (
        <Card key={i}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt style={T.bodyStrong}>{`${i + 1}.ª transferência · ${kz(t.valorKz)}`}</Txt>
            <St t={got.includes(i) ? 'Recebida' : 'A caminho'} tone={got.includes(i) ? 'g' : 'a'} />
          </View>
          <P>A marca confirmou o envio. O MUNTU não recebe este valor.</P>
          {!brandSide && !got.includes(i) ? <Mini label="Recebi" filled onPress={() => received(i)} /> : null}
        </Card>
      ))}
      {!accepted && !brandSide ? <Note>Se quiseres outro valor ou outras entregas, responde no chat com a tua contraproposta.</Note> : null}
    </Screen>
  );
}

/* ═════════════ PF7 · Chat de uma sala (marca, despique, Foge!, corrida em grupo) ═════════════ */
export function SalaChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = useRoom(id);
  const m = useMessages(`sala:${id}`);
  const accept = async (_: Msg, a: string) => {
    if (a === 'Aceitar' && r.data) {
      const me = r.data.membros.find((x) => x.eu);
      if (me) await patchMember(id, me.atletaId, { estado: 'pronto' }).catch(() => {});
      await sendMessage(`sala:${id}`, { texto: 'Aceito.' }).catch(() => {});
      m.reload();
      r.reload();
    }
  };
  const items: Msg[] = (m.data ?? []).map((x: any) => (x.tipo === 'proposta' && !r.data?.gerir && r.data?.estado === 'aberta' ? { ...x, dados: { ...x.dados, accoes: ['Aceitar'] } } : x));
  return (
    <Screen back eyebrow={r.data ? `${r.data.dados.marca ?? r.data.titulo} · ${r.data.membros.length} na sala` : 'Chat'} title={r.data?.dados.marca ?? r.data?.titulo ?? 'Chat'} scroll={false} flush>
      <KAV>
        {m.error ? <View style={{ padding: 16 }}><Problem error={m.error} /></View> : <MessageList items={items} onAction={accept} />}
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: C.line }}>
          <Composer onSend={async (t) => (await sendMessage(`sala:${id}`, { texto: t }).catch(() => {}), m.reload())} />
        </View>
      </KAV>
    </Screen>
  );
}

/* ═════════════ PF8 · Pagamento recebido ═════════════ */
export function PagamentoRecebidoScreen() {
  const { id, i } = useLocalSearchParams<{ id: string; i?: string }>();
  const r = useRoom(id);
  const n = Number(i ?? 0);
  const t = r.data?.dados.transferencias?.[n];
  return (
    <Done
      kicker={`${r.data?.dados.marca ?? 'A marca'} transferiu`}
      title={t ? kz(t.valorKz) : '…'}
      text={`Para o teu IBAN · ${n + 1}.ª de ${r.data?.dados.transferencias?.length ?? 1} transferências`}
      footer={
        <Two>
          <Btn2 label="Ver acordo" onPress={() => router.replace(`/acordo?id=${id}`)} />
          <Btn label="Agradecer no chat" onPress={async () => (await sendMessage(`sala:${id}`, { texto: 'Obrigado! 🙌' }).catch(() => {}), router.replace(`/sala-chat?id=${id}`))} />
        </Two>
      }
    />
  );
}
