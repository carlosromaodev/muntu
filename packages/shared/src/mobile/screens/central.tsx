import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type Role, ST } from '../../data/mobile';
import { useMuntu } from '../../store/useMuntu';
import { C, type } from '../../theme/tokens';
import { Badge, Button, ChipGroup, Dot, Press, Progress, Reveal, TextArea, Txt, useToast } from '../../ui';
import { Section, StackScreen, TabScreen } from '../Layout';
import { home } from '../nav';
import { RefreshAction } from '../RefreshPage';
import { identity, mark, noticesFor, reload, unavailable, useInbox } from '../noticeFeed';
import { destination, destinations, filtered, receives, targets, team,
  type Context, type Draft, type Filter, type Notice, type Sent, type Target } from '../notices';

const line = { borderBottomWidth: 1, borderBottomColor: C.line };
const row = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 } as const;
const fmt = (s: string) => {
  if (!/^\d{4}-/.test(s)) return s;
  const d = new Date(s);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('pt-PT', {day:'numeric', month:'short'}) + ' · ' +
    d.toLocaleTimeString('pt-PT', {hour:'2-digit', minute:'2-digit'});
};
function Loading() {
  return <ActivityIndicator accessibilityLabel="A carregar avisos" color={C.ink} style={{ marginVertical: 36 }} />;
}
function Failure({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <View style={{ paddingVertical: 18, gap: 14 }}>
      <Txt accessibilityRole="alert" c={C.bad}>{message}</Txt>
      {retry ? <Button kind="outline" label="Tentar novamente" onPress={retry} /> : null}
    </View>
  );
}
function Local({ demo, compose = false }: { demo: boolean; compose?: boolean }) {
  return demo ? (
    <Txt v="small" c={C.muted} style={{ lineHeight: 18 }}>
      {compose ? 'Demonstração local · um utilizador por perfil. Sem SMS ou push.' : 'Demonstração local · só neste dispositivo'}
    </Txt>
  ) : null;
}

export function Central() {
  const role = useMuntu(s => s.role);
  return role ? <InboxView key={role} role={role} /> : <Redirect href="/" />;
}
export function AvisosRecebidos({ role }: { role: Role }) {
  const active = useMuntu(s => s.role);
  if (role !== active || !team.includes(role)) return <Redirect href={active ? home(active) : '/'} />;
  return <InboxView key={role} role={role} tab />;
}

function InboxView({ role, tab = false }: { role: Role; tab?: boolean }) {
  const router = useRouter();
  const feed = useInbox(role);
  const [filter, setFilter] = useState<Filter>('todos');
  const list = filtered(feed.items, filter);
  const summary = feed.error && !feed.loaded ? 'Indisponível' : !feed.loaded ? 'A carregar' :
    feed.count === 0 ? 'Tudo lido' : feed.count + ' por ler';
  const contents = (
    <Section first>
      <View style={{ gap: 14, paddingBottom: 14, ...line }}>
        <Local demo={feed.demo} />
        <ChipGroup<Filter> options={[['todos', 'Todos'], ['novos', 'Por ler'], ['urgentes', 'Urgentes']]}
          value={filter} onChange={setFilter} />
        {role !== 'membro' || feed.count > 0 ? <View style={{ ...row, flexWrap: 'wrap' }}>
          {role === 'dono' ? (
            <Button label="Enviar aviso" onPress={() => router.push('/avisos-equipa')} />
          ) : team.includes(role) ? (
            <Button kind="outline" label="+ Ocorrência" onPress={() => router.push('/ocorrencia')} />
          ) : null}
          {feed.count > 0 ? (
            <Button label="Marcar todos como lidos" size="sm" style={{ minHeight: 44 }}
              kind="ghost" disabled={feed.busy} onPress={() => void mark(role)} />
          ) : null}
        </View> : null}
      </View>
      {feed.error ? <Failure message={feed.error} retry={reload} /> : null}
      {!feed.loaded && !feed.error ? <Loading /> : null}
      {!list.length && feed.loaded && !feed.error ? (
        <View style={{ gap: 10, alignItems: 'center', paddingVertical: 42 }}>
          <Txt v="h2">{filter === 'novos' ? 'Tudo em dia' : filter === 'urgentes' ? 'Sem avisos urgentes' : 'Ainda sem avisos'}</Txt>
          <Txt v="body" align="center" c={C.muted}>{filter === 'todos' ? 'Quando receberes um aviso, vais encontrá-lo aqui.' : 'Não há avisos neste filtro.'}</Txt>
          {filter !== 'todos' ? <Button label="Ver todos" kind="outline" onPress={() => setFilter('todos')} /> : null}
        </View>
      ) : null}
      {list.map((n, i) => (
        <Reveal key={n.id} i={Math.min(i, 4)}>
          <View style={{ ...line, paddingBottom: 10 }}>
            <Press scaleTo={0.99} accessibilityHint="Abrir detalhe do aviso"
              accessibilityLabel={[n.lidoEm ? 'Lido' : 'Por ler', ST[n.prioridade][0], n.autor, n.texto].join('. ')}
              onPress={() => router.push({ pathname: '/notificacao', params: { id: n.id } })}
              style={{ gap: 10, paddingTop: 18, paddingBottom: 8 }}>
              <View style={row}>
                <View style={{ flexDirection:'row', alignItems:'center', gap: 9 }}>
                  {!n.lidoEm ? <Dot color={C.accent} size={8} /> : null}
                  <Badge label={ST[n.prioridade][0]} tone={ST[n.prioridade][1]} />
                </View>
                <Txt v="small" c={C.muted}>{fmt(n.criadoEm)}</Txt>
              </View>
              <View style={row}>
                <Txt numberOfLines={3} style={[type(15, n.lidoEm ? 400 : 500), { flex: 1, lineHeight: 22, color: n.lidoEm ? C.grey : C.ink }]}>{n.texto}</Txt>
                <Txt size={18} c={C.muted}>→</Txt>
              </View>
            </Press>
            <View style={{ ...row, minHeight: 42 }}>
              <Txt v="small" c={C.muted} style={{ flex: 1 }}>{n.autor} · {targets[n.destino]}</Txt>
              {n.lidoEm ? <Txt v="small" c={C.ok}>Lido ✓</Txt> :
                <Button label="Marcar como lido" size="sm" style={{ minHeight: 44 }} accessibilityLabel={'Marcar como lido. ' + n.texto.slice(0, 54)}
                  kind="ghost" disabled={feed.busy} onPress={() => void mark(role, n.id)} />}
            </View>
          </View>
        </Reveal>
      ))}
    </Section>
  );
  return (
    <RefreshAction.Provider value={reload}>
      {tab ? <TabScreen role={role} eyebrow={summary} title="Avisos">{contents}</TabScreen> :
        <StackScreen back="Voltar" title="Notificações" eyebrow={summary} size={24}
          onBack={() => router.canGoBack() ? router.back() : router.replace(home(role))}>{contents}</StackScreen>}
    </RefreshAction.Provider>
  );
}

export function DetalheAviso() {
  const role = useMuntu(s => s.role);
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  if (!role) return <Redirect href="/" />;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id)) return <Redirect href="/notificacoes" />;
  return <Detail key={role + id} role={role} id={id} />;
}
function Detail({ role, id }: { role: Role; id: string }) {
  const router = useRouter();
  const [item, setItem] = useState<Notice | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const feed = useInbox(role, false);
  const retry = () => setVersion(v => v + 1);
  useFocusEffect(useCallback(() => {
    let alive = true;
    const session = identity();
    setFailed(false);
    setItem(null);
    (async () => {
      try {
        const n = await noticesFor(role).detail(role, id);
        if (n.id !== id || !receives(role, n.destino)) throw new Error();
        if (alive && session === identity()) setItem(n);
      } catch { if (alive && session === identity()) setFailed(true); }
    })();
    return () => { alive = false; };
  }, [role, id, version]));
  const link = item && destination(role, item);
  const back = () => router.canGoBack() ? router.back() : router.replace('/notificacoes');
  return (
    <RefreshAction.Provider value={retry}>
      <StackScreen title="Aviso" back="Notificações" onBack={back}>
        <Section first style={{ gap: 16 }}>
          <Local demo={feed.demo} />
          {failed ? <Failure message="Não foi possível abrir este aviso para a tua conta." retry={retry} /> : !item ? <Loading /> : (
            <>
              <View style={row}>
                <Badge label={ST[item.prioridade][0]} tone={ST[item.prioridade][1]} />
                <Txt v="small" c={item.lidoEm ? C.ok : C.accentDeep}>{item.lidoEm ? 'Lido ✓' : 'Por ler'}</Txt>
              </View>
              <View style={{ gap: 5 }}>
                <Txt v="h2">{item.autor}</Txt>
                <Txt v="small" c={C.muted}>{targets[item.destino]} · {fmt(item.criadoEm)}</Txt>
              </View>
              <Txt selectable style={[type(17, 400), { lineHeight: 26, ...line, paddingBottom: 22 }]}>{item.texto}</Txt>
              {feed.error ? <Failure message={feed.error} retry={reload} /> : null}
              {!item.lidoEm ? (
                <Button label="Marcar como lido" kind={link ? 'outline' : 'solid'} loading={feed.busy}
                  onPress={async () => { if (await mark(role, item.id)) retry(); }} />
              ) : null}
              {link ? <Button label={link.label} onPress={() => {
                if (useMuntu.getState().role === role) router.navigate(link.route);
              }} /> : null}
            </>
          )}
        </Section>
      </StackScreen>
    </RefreshAction.Provider>
  );
}

export function EnviarAviso() {
  const active = useMuntu(s => s.role);
  if (active !== 'dono') return <Redirect href={active ? home(active) : '/'} />;
  return <Composer />;
}

function Composer() {
  const toast = useToast();
  const router = useRouter();
  const feed = useInbox('dono', false);
  const [to, setTo] = useState<Target>('equipa');
  const [priority, setPriority] = useState<Draft['prioridade']>('normal');
  const [text, setText] = useState('');
  const [context, setContext] = useState<Context | 'nenhum'>('nenhum');
  const [history, setHistory] = useState<Sent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [revision, setRevision] = useState(0);
  const retry = () => setRevision(i => i + 1);
  const options = (Object.keys(destinations) as Context[]).filter(k => destinations[k][0] === to);
  useFocusEffect(useCallback(() => {
    let alive = true;
    const session = identity();
    setFailed(false);
    (async () => {
      try {
        const messages = await noticesFor('dono').sent('dono');
        if (alive && session === identity()) setHistory(messages);
      } catch { if (alive && session === identity()) { setHistory(null); setFailed(true); } }
    })();
    return () => { alive = false; };
  }, [revision]));
  async function send() {
    if (sending.current || !text.trim()) return;
    const session = identity();
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const client = noticesFor('dono');
      const sent = await client.send('dono', {
        destino: to, texto: text, prioridade: priority, contexto: context === 'nenhum' ? null : context,
      });
      if (session !== identity()) return;
      setText('');
      setContext('nenhum');
      setPriority('normal');
      setHistory(h => [sent, ...(h ?? []).filter(n => n.id !== sent.id)]);
      retry();
      void reload();
      toast(client.demo ? 'Aviso criado na demonstração' : 'Aviso enviado na app');
    } catch (e) {
      if (session === identity()) setError(e instanceof Error && e.message === 'SEM_DESTINATARIOS'
        ? 'Não há destinatários activos neste grupo.' : 'Não foi possível confirmar o envio. Confere o histórico antes de repetir.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <RefreshAction.Provider value={retry}>
      <StackScreen title="Enviar aviso" size={24} back="Voltar" eyebrow="Na aplicação"
        onBack={() => router.canGoBack() ? router.back() : router.replace('/dono/equipa')}>
        <Section first><Local demo={feed.demo} compose /></Section>
        <View pointerEvents={busy ? 'none' : 'auto'}>
          <Section title="Para">
            <ChipGroup<Target> options={(Object.keys(targets) as Target[]).map(t => [t, targets[t]] as const)}
              value={to} onChange={v => { setTo(v); setContext('nenhum'); setError(''); }} />
            {to === 'equipa' ? <Txt v="small" c={C.muted} style={{ marginTop: 10 }}>Recepção, finanças, PT e direcção técnica.</Txt> : null}
          </Section>
          <Section title="Prioridade">
            <ChipGroup<Draft['prioridade']> value={priority} onChange={setPriority}
              options={[['normal', 'Informação'], ['urgente', 'Urgente']]} />
          </Section>
          {options.length ? (
            <Section title="Ligação no aviso">
              <ChipGroup<Context | 'nenhum'> value={context} onChange={setContext}
                options={[['nenhum', 'Nenhuma'], ...options.map(k => [k, destinations[k][2]] as const)]} />
            </Section>
          ) : null}
          <Section title="Mensagem" right={<Txt v="small" c={C.muted}>{text.length}/1000</Txt>}>
            <TextArea accessibilityLabel="Mensagem do aviso" value={text} maxLength={1000} editable={!busy}
              onChangeText={setText} placeholder="Escreve o aviso…" />
            {error ? <Failure message={error} /> : null}
            <Button full size="lg" label={feed.demo ? 'Simular envio' : 'Enviar aviso'}
              disabled={!text.trim() || failed || !history} loading={busy} style={{ marginTop: 14 }} onPress={send} />
          </Section>
        </View>
        <Section title="Enviados">
          {failed ? <Failure message={feed.demo ? 'Não foi possível carregar os envios.' : unavailable} retry={retry} /> :
            !history ? <Loading /> : !history.length ? <Txt c={C.muted}>Ainda não enviaste avisos.</Txt> :
            history.map(n => (
              <View key={n.id} style={{ ...line, gap: 10, paddingVertical: 18 }}>
                <View style={row}>
                  <Badge label={ST[n.prioridade][0]} tone={ST[n.prioridade][1]} />
                  <Txt v="small" c={C.muted}>{fmt(n.criadoEm)}</Txt>
                </View>
                <Txt v="small" c={C.muted}>{n.autor} · {targets[n.destino]}</Txt>
                <Txt style={{ lineHeight: 21 }}>{n.texto}</Txt>
                <View style={row}>
                  <Progress value={n.total > 0 ? n.lidos / n.total : 0} color={C.ok} style={{ flex: 1 }} />
                  <Txt v="small" c={C.muted}>Lido por {n.lidos} de {n.total}</Txt>
                </View>
              </View>
            ))}
        </Section>
      </StackScreen>
    </RefreshAction.Provider>
  );
}
