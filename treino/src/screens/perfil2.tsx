import React, { useState } from 'react';
import { Image, Platform, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { Icon } from '../brand';
import { Btn, Btn2, Card, Chips, Empty, Face, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up, useInk } from '../ui';
import { Check, Choice, Composer, ini, kz, MessageList, Person, shareText, Summary } from '../kit';
import { Sheet } from '../pay';
import { AtletaScreen as ProcurarAtletas } from './social';
import { api, apiUrl, useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { pickMedia } from '../lib/access';
import { dayMonth, dur, first, hhmm, km, pace, when } from '../lib/fmt';
import {NoticeAvatar,toneFor,relativeTime,destination,actionLabel,type Notice} from './home-notice-island';

/* ═════════════ Perfil e publicações, perfil de outro atleta, patrocínios e notificações ═════════════ */

const mil = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')} mil` : String(n));
const media = (u: string) => (u.startsWith('/v1/') ? `${apiUrl().replace(/\/v1$/, '')}${u}` : u);

function StatsRow({ items }: { items: [string, string, string?][] }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {items.map(([n, l, href]) => (
        <Press key={l} href={href} style={{ flex: 1, backgroundColor: C.sand, padding: 10 }}>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 22 }}>{n}</Txt>
          <Lab>{l}</Lab>
        </Press>
      ))}
    </View>
  );
}

/** Grelha de publicações (fotos, vídeos, corridas, desafios). */
function PostGrid({ atleta }: { atleta: string }) {
  const [tab, setTab] = useState(0);
  const tipos = [undefined, 'video', 'corrida'];
  const q = useApi<any[]>(tab < 3 ? `/publicacoes?atleta=${atleta}${tipos[tab] ? `&tipo=${tipos[tab]}` : ''}` : null);
  const acts = useApi<any>(tab === 3 ? `/atletas/${atleta}/perfil` : null);
  return (
    <View style={{ gap: 8 }}>
      <Seg options={['Publicações', 'Vídeos', 'Corridas', 'Desafios']} value={tab} onChange={setTab} />
      {tab < 3 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {q.error ? <Problem error={q.error} onRetry={q.reload} /> : !q.data ? <Loading /> : null}
          {(q.data ?? []).map((p) => (
            <Press key={p.id} href={`/publicacao?id=${p.id}`} style={{ width: '32%', aspectRatio: 1, backgroundColor: C.ink, justifyContent: 'flex-end', padding: 6 }}>
              {p.media[0]?.tipo === 'foto' ? <Image source={{ uri: media(p.media[0].url) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
              <Text style={[T.tab, { color: C.paper }]}>{p.media[0]?.tipo === 'video' ? `▶ ${p.media[0].duracaoS ? dur(p.media[0].duracaoS) : ''}` : p.actividade ? `${km(p.actividade.distanciaM, 1)} km` : ''}</Text>
              <Text style={[T.tab, { color: C.accent }]}>{`♥ ${p.aplausos.total}`}</Text>
            </Press>
          ))}
          {q.data && !q.data.length ? <P>Ainda sem publicações.</P> : null}
        </View>
      ) : (
        acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : acts.data ? <P>{`Desafios este mês · ${acts.data.mes.desafios} · Vitórias · ${acts.data.vitorias}`}</P> : <Loading />
      )}
    </View>
  );
}

/* ═════════════ N5 · Perfil (N5a · a carregar) ═════════════ */
export function PerfilScreen() {
  const me = useSession((s) => s.userId);
  const q = useApi<any>(me ? `/atletas/${me}/perfil` : null);
  const p = q.data;
  if (!p)
    return (
      <Screen eyebrow="Perfil" title="Perfil">
        {q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading label="A carregar o perfil MUNTU RUN…" />}
      </Screen>
    );
  return (
    <Screen flush>
      <View style={{ backgroundColor: C.ink, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Mini label="Editar perfil" href="/editar-perfil" />
          <Press href="/definicoes" accessibilityLabel="Definições" hitSlop={10}><Icon name="settings" color={C.paper} /></Press>
        </View>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Face uri={p.foto} name={p.nome} color={p.cor} size={64} ring />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 22, color: C.paper }}>{p.nome}</Text>
            <Press href="/recompensas"><Text style={[T.lab, { color: C.accent }]}>{`Nível ${p.nivel} ›`}</Text></Press>
            <Text style={[T.small, { color: C.dkMuted }]}>{`${p.utilizador ? `@${p.utilizador} · ` : ''}${p.cidade ?? ''}`}</Text>
          </View>
        </View>
        {p.bio ? <Text style={[T.p, { color: C.paper }]}>{p.bio}</Text> : null}
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <StatsRow items={[[mil(p.seguidores), 'Seguidores', `/seguidores?id=${p.id}`], [mil(p.aSeguir), 'A seguir', `/seguidores?id=${p.id}&lista=seguindo`], [String(p.kmAno), `Km ${new Date().getFullYear()}`], [p.melhor10k ? dur(p.melhor10k) : '—', 'Melhor 10 km']]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Mini label={`Grupos · ${p.grupos}`} href={`/grupos-de?id=${p.id}`} />
          <Mini label="Marcas" href="/patrocina-me" />
          <Mini label={`Contratos · ${p.contratos}`} href="/propostas" />
          <Mini label="Território" href="/territorio/meu" />
          <Mini label="Prémios" href="/recompensas" />
          <Mini label="Carteira" href="/carteira" />
        </View>
        <Lab>Este mês até agora</Lab>
        <StatsRow items={[[String(p.mes.km), 'Km', '/evolucao'], [String(p.mes.corridas), 'Corridas', '/publicacoes'], [pace(p.mes.ritmoSKm), '/km', '/evolucao'], [String(p.mes.desafios), 'Desafios', '/competir']]} />
        <Row first title="Histórico de corridas" href="/publicacoes" left={<Icon name="run" />} />
        <Row title="Conquistas" href="/conquistas" left={<Icon name="trophy" />} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Lab>Publicações</Lab>
          <Mini label="+ Nova" filled href="/publicar" />
        </View>
        <PostGrid atleta={p.id} />
        <Row title="Mensagens" href="/mensagens" left={<Icon name="message" />} />
        <Row title="Estatísticas e saúde" href="/evolucao" left={<Icon name="chart" />} />
      </View>
    </Screen>
  );
}

/* ═════════════ AP1 · Perfil de outro atleta (AP1B, AP1D, RP0) ═════════════ */
export function AtletaScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useSession((s) => s.userId);
  if (!id) return <ProcurarAtletas />;
  if (id === me) return <PerfilScreen />;
  return <Atleta id={id} />;
}
function Atleta({ id }: { id: string }) {
  const q = useApi<any>(`/atletas/${id}/perfil`);
  const [dare, setDare] = useState(false);
  const [more, setMore] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const follow = useAction(async () => {
    const on = !q.data?.relacao?.aSeguir;
    await api(`/atletas/${id}/seguir`, { method: on ? 'POST' : 'DELETE' });
    haptic('select');
    setToast(on ? `Segues ${first(q.data.nome)} · avisamos quando correr` : null);
    q.reload();
  });
  const p = q.data;
  if (!p) return <Screen back eyebrow="Perfil" title="…">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : <Loading />}</Screen>;
  const r = p.relacao ?? {};
  return (
    <Screen flush>
      <View style={{ backgroundColor: C.ink, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/comunidade'))} hitSlop={10}><Text style={{ color: C.paper, fontSize: 20 }}>‹</Text></Press>
          {p.aCorrerAgoraKm != null ? <St t={`A correr agora · ${km(p.aCorrerAgoraKm * 1000, 1)} km`} tone="o" /> : <View />}
          <Press onPress={() => setMore(true)} hitSlop={10}><Icon name="more" color={C.paper} /></Press>
        </View>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Face uri={p.foto} name={p.nome} color={p.cor} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: 'Outfit_500Medium', fontSize: 22, color: C.paper }}>{p.nome}</Text>
            <Text style={[T.lab, { color: C.accent }]}>{`Nível ${p.nivel}${p.utilizador ? ` · @${p.utilizador}` : ''}`}</Text>
            <Text style={[T.small, { color: C.dkMuted }]}>{[p.cidade, p.grupoPrincipal].filter(Boolean).join(' · ')}</Text>
          </View>
        </View>
        <Two>
          <Btn2 label={r.aSeguir ? 'A seguir' : 'Seguir'} onPress={follow.run} />
          <Btn label="Desafiar" onPress={() => setDare(true)} />
        </Two>
        <Text style={[T.small, { color: C.dkMuted }]}>{[r.segueTe ? 'Segue-te' : null, r.amigos ? 'Agora são amigos' : null, r.emComum ? `${r.emComum} amigos em comum` : null].filter(Boolean).join(' · ')}</Text>
        {p.aceitaPatrocinios ? (
          <Press href={`/media-kit?id=${id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.dk2, padding: 10 }}>
            <Text style={[T.small, { color: C.paper }]}>Aceita patrocínios · media kit</Text>
            <Text style={[T.mini, { color: C.accent }]}>Patrocinar</Text>
          </Press>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        {toast ? <Note tone="g">{toast}</Note> : null}
        <StatsRow items={[[mil(p.seguidores), 'Seguidores'], [mil(p.aSeguir), 'A seguir'], [String(p.kmAno), `Km ${new Date().getFullYear()}`], [String(p.vitorias), 'Vitórias']]} />
        <Card tone="sand">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Lab>{`Tu vs ${first(p.nome)}`}</Lab>
            <Txt style={T.value}>{r.frenteAFrente ?? '0–0'}</Txt>
          </View>
          <Summary rows={[['5 km', p.marcas['5k'] ? dur(p.marcas['5k']) : '—'], ['10 km', p.marcas['10k'] ? dur(p.marcas['10k']) : '—'], ['21 km', p.marcas['21k'] ? dur(p.marcas['21k']) : '—']]} />
        </Card>
        <Row title="Mensagem" href={`/mensagens?com=${id}`} left={<Icon name="message" />} />
        <PostGrid atleta={id} />
      </View>
      <Sheet open={dare} onClose={() => setDare(false)}>
        <Lab>{`Desafiar ${first(p.nome)}`}</Lab>
        <Txt style={T.h3}>{`${r.frenteAFrente ?? '0–0'} no histórico`}</Txt>
        <Choice t="Revanche" s="Mesmas regras do último" on={false} onPress={() => (setDare(false), router.push(`/desafio?contra=${id}&jogo=corrida`))} />
        <Lab>Ou um desafio novo · onde?</Lab>
        <Choice t="Presencial" s="Juntos no mesmo sítio" on={false} onPress={() => (setDare(false), router.push(`/desafio?contra=${id}&onde=presencial`))} />
        <Choice t="À distância" s="Cada um onde está" on={false} onPress={() => (setDare(false), router.push(`/desafio?contra=${id}&onde=distancia`))} />
        <Btn2 label="Cancelar" onPress={() => setDare(false)} />
      </Sheet>
      <MaisOpcoes open={more} onClose={() => setMore(false)} p={p} onDone={setToast} />
    </Screen>
  );
}

/* ═════════════ RP0 · Mais opções ═════════════ */
function MaisOpcoes({ open, onClose, p, onDone }: { open: boolean; onClose: () => void; p: any; onDone: (t: string) => void }) {
  const block = async (tipo: 'bloqueio' | 'silencio') => {
    await api(`/bloqueios/${p.id}`, { method: 'POST', body: { tipo } }).catch(() => {});
    onClose();
    onDone(tipo === 'silencio' ? `Já não vês as corridas de ${first(p.nome)} no feed.` : `${first(p.nome)} foi bloqueado.`);
  };
  return (
    <Sheet open={open} onClose={onClose}>
      <Person first name={p.nome} sub={p.utilizador ? `@${p.utilizador}` : undefined} color={p.cor} photo={p.foto} />
      <Row first title="Partilhar perfil" sub="Link ou QR" onPress={() => shareText(`${p.nome} no MUNTU RUN`)} left={<Icon name="share" />} />
      <Row title="Silenciar" sub="Deixas de ver as corridas dele no feed" onPress={() => block('silencio')} left={<Icon name="eye" />} />
      <Row title="Só amigos me escrevem" sub="Restringe mensagens de quem não segues" onPress={async () => (await api('/eu/mensagens', { method: 'PATCH', body: { soAmigos: true } }).catch(() => {}), onClose(), onDone('Só amigos te podem escrever.'))} left={<Icon name="message" />} />
      <Row title="Bloquear" sub="Ele deixa de te ver e de te escrever" onPress={() => block('bloqueio')} left={<Icon name="lock" />} />
      <Row title="Denunciar" sub="Assédio, batota, conta falsa…" onPress={() => (onClose(), router.push(`/denunciar?id=${p.id}`))} left={<Icon name="shield" color={C.bad} />} />
      <Btn2 label="Cancelar" onPress={onClose} />
    </Sheet>
  );
}

/* ═════════════ RP1 · Denunciar / RP2 · Denúncia enviada ═════════════ */
export function DenunciarScreen() {
  const p = useLocalSearchParams<{ id: string; alvo?: string; msg?: string }>();
  const who = useApi<any>(p.id ? `/atletas/${p.id}/perfil` : null);
  const [motivo, setMotivo] = useState(0);
  const [texto, setTexto] = useState('');
  const [anexar, setAnexar] = useState(true);
  const [bloq, setBloq] = useState(true);
  const [done, setDone] = useState<any>(null);
  const reasons: [string, string, string][] = [
    ['assedio', 'Assédio ou insultos', 'Mensagens ou comentários'],
    ['batota', 'Batota', 'GPS falso, veículo, atalho'],
    ['conta_falsa', 'Conta falsa', 'Faz-se passar por alguém'],
    ['fraude', 'Fraude', 'Pedidos de dinheiro, spam'],
    ['improprio', 'Conteúdo impróprio', 'Fotos ou vídeos'],
    ['outro', 'Outro', 'Explica no texto'],
  ];
  const send = useAction(async () => setDone(await api('/denuncias', { method: 'POST', body: { alvo: p.alvo ?? 'atleta', id: p.msg ?? p.id, motivo: reasons[motivo]![0], texto, anexarMensagens: anexar, bloquear: bloq } })));
  const name = first(who.data?.nome ?? '');
  if (done)
    return (
      <Screen eyebrow="Em análise" title="Denúncia enviada" footer={<Two><Btn2 label="Desbloquear" onPress={async () => (await api(`/bloqueios/${p.id}`, { method: 'DELETE' }).catch(() => {}), router.back())} /><Btn label="Voltar à Comunidade" onPress={() => router.replace('/comunidade')} /></Two>}>
        {done.bloqueado ? <Note tone="g">{`${name} foi bloqueado.`}</Note> : null}
        <Summary rows={[['Referência', done.ref], ['Resposta', 'Até 24 h, por notificação'], ...(done.bloqueado ? [['Bloqueio', 'Ele deixa de te ver e de te escrever'] as [string, string]] : []), ...(done.desafiosSuspensos ? [['Desafios entre os dois', 'Suspensos · entradas devolvidas'] as [string, string]] : [])]} />
      </Screen>
    );
  return (
    <Screen back eyebrow={who.data?.nome ?? ''} title="Denunciar" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : 'Enviar denúncia'} onPress={send.run} /></View>}>
      <Lab>Motivo</Lab>
      {reasons.map(([k, t, s], i) => (
        <Choice key={k} t={t} s={s} on={motivo === i} onPress={() => setMotivo(i)} />
      ))}
      <Input label="O que aconteceu" value={texto} onChangeText={setTexto} multiline placeholder="Mensagens ofensivas depois do desafio" />
      <Toggle title="Anexar as últimas mensagens" sub="Só as que ele te enviou" value={anexar} onChange={setAnexar} />
      <Toggle title="Bloquear também" sub="Podes desbloquear depois" value={bloq} onChange={setBloq} />
      <Note>{`A denúncia é anónima. ${name || 'A pessoa'} não sabe quem denunciou. Respondemos em 24 h.`}</Note>
    </Screen>
  );
}

/* ═════════════ SG1 · Seguidores ═════════════ */
export function SeguidoresScreen() {
  const p = useLocalSearchParams<{ id: string; lista?: string }>();
  const lists = ['seguidores', 'seguindo', 'pedidos'];
  const [tab, setTab] = useState(Math.max(0, lists.indexOf(p.lista ?? 'seguidores')));
  const [qq, setQq] = useState('');
  const q = useApi<any>(`/atletas/${p.id}/seguidores?lista=${lists[tab]}&q=${encodeURIComponent(qq)}`);
  const who = useApi<any>(`/atletas/${p.id}/perfil`, { refocus: false });
  const toggle = async (a: any) => {
    await api(`/atletas/${a.atletaId}/seguir`, { method: a.segues ? 'DELETE' : 'POST' }).catch(() => {});
    q.reload();
  };
  const d = q.data;
  const row = (a: any, i: number) => <Person key={a.atletaId} first={i === 0} name={a.nome} color={a.cor} photo={a.foto} sub={a.sub} onPress={() => router.push(`/atleta?id=${a.atletaId}`)} right={a.eu ? undefined : <Mini label={a.segues ? 'A seguir' : 'Seguir'} filled={!a.segues} onPress={() => toggle(a)} />} />;
  return (
    <Screen back eyebrow={who.data?.nome ?? ''} title={['Seguidores', 'A seguir', 'Pedidos'][tab]!}>
      <Seg options={[`Seguidores ${d ? mil(d.contagem.seguidores) : ''}`, `A seguir ${d ? mil(d.contagem.seguindo) : ''}`, `Pedidos ${d?.contagem.pedidos ?? ''}`]} value={tab} onChange={setTab} />
      <TextInput value={qq} onChangeText={setQq} placeholder="Procurar" placeholderTextColor={C.faint} style={{ height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }} />
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {d && tab === 0 ? (
        <>
          {d.seguesDeVolta.length ? <Lab>{`Segues de volta · ${d.seguesDeVolta.length}`}</Lab> : null}
          {d.seguesDeVolta.map(row)}
          {d.aindaNao.length ? <Lab>Ainda não segues</Lab> : null}
          {d.aindaNao.map(row)}
        </>
      ) : (
        (d?.lista ?? []).map(row)
      )}
      {d && !d.lista.length ? <Empty title="Ninguém aqui ainda" sub="Segue amigos para veres aqui as corridas deles." /> : null}
      {!d && !q.error ? <Loading /> : null}
    </Screen>
  );
}

/* ═════════════ GL1 · Grupos ═════════════ */
export function GruposDeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/atletas/${id}/grupos`);
  const who = useApi<any>(`/atletas/${id}/perfil`, { refocus: false });
  const d = q.data;
  return (
    <Screen back eyebrow={who.data?.nome ?? ''} title="Grupos" footer={<Btn2 label="Explorar grupos" href="/grupos-explorar" />}>
      {q.error ? <Problem error={q.error} /> : null}
      {(d?.grupos ?? []).map((g: any, i: number) => (
        <Row key={g.id} first={i === 0} left={<Icon name="community" />} title={g.nome} sub={`${g.papel !== 'membro' ? `${g.papel === 'dono' ? 'Admin' : g.papel} · ` : ''}${g.membros} membros${g.porLer ? ` · ${g.porLer} mensagens` : ''}`} right={g.aoVivo ? <St t="Ao vivo" tone="o" /> : g.porLer ? <St t={String(g.porLer)} tone="o" /> : undefined} href={`/grupo?id=${g.id}`} />
      ))}
      {d && !d.grupos.length ? <Empty title="Sem grupos visíveis" sub="Encontra outros corredores e combina a próxima corrida." action={<Btn label="Criar grupo" href="/grupo-novo" />} /> : null}
      <P>Quem visita o teu perfil vê estes grupos, excepto os privados.</P>
    </Screen>
  );
}

/* ═════════════ PF9 · Nova publicação ═════════════ */
export function PublicarScreen() {
  const [tipo, setTipo] = useState(0);
  const [file, setFile] = useState<{ dados: string; duracaoS?: number } | null>(null);
  const [legenda, setLegenda] = useState('');
  const [act, setAct] = useState<string | null>(null);
  const [overlay, setOverlay] = useState(true);
  const [ends, setEnds] = useState(true);
  const [vis, setVis] = useState(1);
  const acts = useApi<any[]>('/actividades');
  const runs = (acts.data ?? []).filter((a) => a.desporto === 'corrida').slice(0, 5);
  const pick = useAction(async () => setFile(await pickMedia(tipo === 1 ? 'video' : 'foto')));
  const pub = useAction(async () => {
    let m: any[] = [];
    if (tipo < 2 && file) {
      const up = await api<any>('/media', { method: 'POST', body: { dados: file.dados }, timeoutMs: 120000 });
      m = [{ url: up.url, tipo: up.tipo, duracaoS: file.duracaoS }];
    }
    const r = await api<any>('/publicacoes', { method: 'POST', body: { tipo: ['foto', 'video', 'corrida'][tipo], legenda, media: m, actividadeId: act ?? undefined, sobreposicao: overlay, esconderPontas: ends, visibilidade: ['todos', 'seguidores', 'amigos'][vis] } });
    router.replace(`/publicacao?id=${r.id}`);
  });
  return (
    <Screen back eyebrow="Publicações" title="Nova" footer={<View style={{ gap: 6 }}>{pub.error || pick.error ? <Note tone="r">{pub.error ?? pick.error}</Note> : null}<Btn label={pub.busy ? 'A publicar…' : 'Publicar'} disabled={pub.busy || (tipo < 2 ? !file : !act)} onPress={pub.run} /></View>}>
      <Seg options={['Foto', 'Vídeo', 'Corrida']} value={tipo} onChange={(i) => (setTipo(i), setFile(null))} />
      {tipo < 2 ? (
        <Press onPress={pick.run} style={{ height: 200, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
          {file && tipo === 0 ? <Image source={{ uri: file.dados }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null}
          <Icon name={file ? 'check' : tipo ? 'camera' : 'image'} color={C.accent} size={30} />
          <Text style={[T.mini, { color: C.paper, marginTop: 6 }]}>{pick.busy ? 'A abrir…' : file ? (tipo ? `Vídeo · ${file.duracaoS ? dur(file.duracaoS) : ''}` : 'Mudar foto') : tipo ? 'Escolher vídeo' : 'Escolher foto'}</Text>
        </Press>
      ) : null}
      <Input label="Legenda" value={legenda} onChangeText={setLegenda} placeholder="Marginal ao nascer. Recorde dos 10 km." multiline />
      <Lab>Ligar a uma corrida</Lab>
      {acts.error ? <Problem error={acts.error} onRetry={acts.reload} /> : !acts.data ? <Loading /> : !runs.length ? <Empty title="Ainda sem corridas" sub="Grava uma corrida para a poderes partilhar." action={<Mini label="Nova corrida" href="/nova-corrida" />} /> : null}
      {runs.map((a, i) => (
        <Person key={a.id} first={i === 0} name={`${km(a.distanciaM, 1)} km · ${dur(a.tempoMovimentoS)}`} sub={`${when(a.inicio)} · ${pace(a.distanciaM > 0 ? a.tempoMovimentoS * 1000 / a.distanciaM : null)} /km`} onPress={() => setAct(act === a.id ? null : a.id)} right={<Check on={act === a.id} onPress={() => setAct(act === a.id ? null : a.id)} />} />
      ))}
      {act && tipo < 2 ? <Toggle title="Mapa e ritmo por cima" sub={tipo === 1 ? 'Por cima do vídeo' : 'Por cima da foto'} value={overlay} onChange={setOverlay} /> : null}
      {act ? <Toggle title="Esconder início e fim" sub="Os primeiros e últimos 200 m" value={ends} onChange={setEnds} /> : null}
      <Lab>Quem vê</Lab>
      <Seg options={['Todos', 'Seguidores', 'Amigos']} value={vis} onChange={setVis} />
    </Screen>
  );
}

/* ═════════════ PF10 · Publicação ═════════════ */
export function PublicacaoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/publicacoes/${id}`);
  const c = useApi<any[]>(`/conversas/pub:${id}/mensagens`);
  const clap = async () => {
    haptic('tap');
    const r = await api<any>(`/publicacoes/${id}/aplausos`, { method: q.data?.aplausos.meu ? 'DELETE' : 'POST' }).catch(() => null);
    if (r && q.data) q.setData({ ...q.data, aplausos: r });
  };
  const p = q.data;
  if (!p) return <Screen back eyebrow="Publicação" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const m = p.media[0];
  return (
    <Screen flush>
      <View style={{ height: 300, backgroundColor: C.ink, justifyContent: 'flex-end', padding: 16 }}>
        {m?.tipo === 'foto' ? <Image source={{ uri: media(m.url) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : null}
        {m?.tipo === 'video' && Platform.OS === 'web' ? React.createElement('video', { src: media(m.url), controls: true, style: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' } }) : null}
        {m?.tipo === 'video' && Platform.OS !== 'web' ? <Text style={[T.lab, { color: C.paper, position: 'absolute', top: 16, left: 16 }]}>{`▶ Vídeo ${m.duracaoS ? dur(m.duracaoS) : ''}`}</Text> : null}
        <Press onPress={() => (router.canGoBack() ? router.back() : router.replace('/perfil'))} style={{ position: 'absolute', top: 12, left: 12, width: 32, height: 32, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 18 }}>‹</Text></Press>
        {p.actividade && p.sobreposicao ? (
          <View style={{ flexDirection: 'row', gap: 14 }}>
            {[`${km(p.actividade.distanciaM, 0)} KM`, dur(p.actividade.tempoS ?? 0), `${pace(p.actividade.ritmoSKm)} /KM`].map((t) => (
              <Text key={t} style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 16, color: C.paper, letterSpacing: 1.5 }}>{t}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 24, paddingVertical: 14, gap: 12 }}>
        <Person first name={p.nome} color={p.cor} photo={p.foto} sub={`${when(p.em)}${p.actividade?.recorde ? ' · Recorde' : ''}`} onPress={() => router.push(`/atleta?id=${p.atletaId}`)} />
        {p.legenda ? <P>{p.legenda}</P> : null}
        <Two>
          <Btn2 label={`Aplaudir · ${p.aplausos.total}`} onPress={clap} />
          {p.actividade && !p.eu ? <Btn label="Desafiar no percurso" href={`/desafio?contra=${p.atletaId}&jogo=percurso`} /> : <Btn2 label="Partilhar" onPress={() => shareText(`${p.nome} no MUNTU: ${p.legenda}`)} />}
        </Two>
        <Lab>{`Comentários · ${(c.data ?? []).length}`}</Lab>
        <MessageList items={(c.data ?? []) as any} empty="Sê o primeiro a comentar." />
        <Composer onSend={async (t) => (await api(`/conversas/pub:${id}/mensagens`, { method: 'POST', body: { texto: t } }), c.reload())} placeholder="Comentar" />
        {!p.eu ? <Mini label="Denunciar" href={`/denunciar?id=${p.atletaId}&alvo=publicacao&msg=${p.id}`} /> : <Mini label="Apagar" onPress={async () => (await api(`/publicacoes/${id}`, { method: 'DELETE' }).catch(() => {}), router.back())} />}
      </View>
    </Screen>
  );
}

/* ═════════════ PB0 · Media kit (pré-visualização) / PB1 · Media kit (marca) ═════════════ */
export function MediaKitScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useSession((s) => s.userId);
  const mine = !id || id === me;
  const q = useApi<any>(`/atletas/${id ?? me}/media-kit`);
  const k = q.data;
  if (!k) return <Screen back eyebrow="Media kit" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={mine ? 'Assim te vêem as marcas' : 'Patrocínio'} title={k.nome} footer={mine ? <Btn2 label="Voltar ao meu kit" href="/patrocina-me" /> : <Btn label="Propor patrocínio" href={`/proposta-patrocinio?id=${k.atletaId}`} />}>
      {mine ? <Note tone="a">Pré-visualização. Só tu vês esta faixa.</Note> : null}
      <Person first name={k.nome} color={k.cor} photo={k.foto} sub={`${k.aceita ? 'Aceita patrocínios' : 'Não aceita patrocínios agora'} · ${k.cidade ?? 'Luanda'}`} />
      <StatsRow items={[[mil(k.seguidores), 'Seguidores'], [String(k.corridasMes), 'Corridas/mês'], [mine ? String(k.eventosAno) : String(k.vitorias), mine ? 'Eventos' : 'Vitórias']]} />
      <Lab>Pacotes</Lab>
      {k.pacotes.map((p: any, i: number) => (
        <Row key={i} first={i === 0} title={p.t} sub={p.s} right={<Txt style={T.bodyStrong}>{kz(p.valorKz)}</Txt>} />
      ))}
      {!k.pacotes.length ? <P>Ainda sem pacotes.</P> : null}
      <Summary rows={[...(k.publicoLuandaPct != null ? [['Público em Luanda', `${k.publicoLuandaPct}%`] as [string, string]] : []), ['Entregas', k.entregas]]} />
      <Note>A marca paga directamente ao atleta. O MUNTU verifica as entregas e não recebe comissão.</Note>
    </Screen>
  );
}

/* ═════════════ PB2 · Proposta de patrocínio ═════════════ */
export function PropostaPatrocinioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const k = useApi<any>(`/atletas/${id}/media-kit`).data;
  const [pick, setPick] = useState<number[]>([0]);
  const [meses, setMeses] = useState(1);
  const [gps, setGps] = useState(true);
  const [two, setTwo] = useState(true);
  const [marca, setMarca] = useState('');
  const total = (k?.pacotes ?? []).filter((_: any, i: number) => pick.includes(i)).reduce((s: number, p: any) => s + p.valorKz, 0) * meses;
  const send = useAction(async () => {
    const r = await api<any>('/salas', { method: 'POST', body: { tipo: 'proposta', titulo: `${marca || 'Marca'} → ${k.nome}`.slice(0, 80), convidados: [id], dados: { marca, pacotes: (k.pacotes ?? []).filter((_: any, i: number) => pick.includes(i)), valorKz: total, meses, verificarGps: gps, duasPartes: two, comissao: 0 } } });
    router.replace(`/acordo?id=${r.id}`);
  });
  if (!k) return <Screen back eyebrow="Proposta" title="…"><Loading /></Screen>;
  return (
    <Screen back eyebrow={`${marca || 'A tua marca'} → ${k.nome}`} title="Proposta" footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : 'Enviar proposta'} disabled={!pick.length || !marca.trim()} onPress={send.run} /></View>}>
      <Input label="Marca" value={marca} onChangeText={setMarca} placeholder="SportZone" />
      <Lab>Pacotes</Lab>
      <Chips multi options={k.pacotes.map((p: any) => p.t)} value={pick} onChange={setPick} />
      <Lab>Duração</Lab>
      <Seg options={['1 mês', '3 meses', '6 meses']} value={[1, 3, 6].indexOf(meses)} onChange={(i) => setMeses([1, 3, 6][i]!)} />
      <Toggle title="Verificar por GPS" sub="Cada corrida conta como entrega" value={gps} onChange={setGps} />
      <Toggle title="Pagar em 2 partes" sub="50% ao aceitar, 50% no fim" value={two} onChange={setTwo} />
      <Summary rows={[['Valor total', kz(total)], ['Quem paga', 'A marca, directamente ao atleta'], ['Comissão MUNTU', '0 Kz']]} />
    </Screen>
  );
}

/* ═════════════ NT1 · Notificações ═════════════ */
export function NotificacoesScreen() {
 const [tab,setTab]=useState(0),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
 const q=useApi<Notice[]>('/avisos'),all=q.data??[],unread=all.filter(n=>!n.lido).length;
 const list=all.filter(n=>tab===0||tab===1&&!n.lido||tab===2&&n.categoria==='desafios'||tab===3&&n.categoria==='grupo'||tab===4&&n.categoria==='dinheiro');
 const mark=async(n?:Notice,open=false)=>{
  if(busy)return;setBusy(n?.id??'all');setError('');
  try{if(!n||!n.lido){await api(n?'/avisos/'+encodeURIComponent(n.id)+'/lido':'/avisos/lidos',{method:'POST'});q.setData(old=>old?.map(x=>!n||x.id===n.id?{...x,lido:true}:x)??null);}
   const link=n&&destination(n);if(open&&link){const match=link.match(/^\/desafio\/convites?\?id=([0-9a-f-]{36})$/i);if(match)router.navigate(('/competir?convite='+match[1]) as never);else router.push(link as never);}
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível atualizar.');}
  finally{setBusy(null);}
 };
 const follow=async(n:Notice)=>{if(busy||!n.quem)return;setBusy(n.id);setError('');try{await api('/atletas/'+encodeURIComponent(n.quem.atletaId)+'/seguir',{method:'POST'});if(!n.lido)await api('/avisos/'+encodeURIComponent(n.id)+'/lido',{method:'POST'});q.reload();}catch(e){setError(e instanceof Error?e.message:'Não foi possível seguir.');}finally{setBusy(null);}};
 const today=new Date().toDateString(),week=Date.now()-7*86400000;
 const blocks=[['Hoje',list.filter(n=>new Date(n.quando).toDateString()===today)],['Esta semana',list.filter(n=>new Date(n.quando).toDateString()!==today&&Date.parse(n.quando)>=week)],['Antes',list.filter(n=>Date.parse(n.quando)<week)]] as const;
 return <Screen back eyebrow={unread?unread+' por ler':'Estás em dia'} title="Notificações" right={<Mini label="Preferências" href="/avisos"/>}>
 <Seg options={['Tudo','Por ler','Desafios','Grupo','Dinheiro']} value={tab} onChange={setTab}/>
 {unread>0?<Mini label="Marcar tudo como lido" onPress={()=>void mark()}/>:null}
 {q.error?<Problem error={q.error} onRetry={q.reload}/>:null}
 {error?<Note tone="r">{error}</Note>:null}
 {blocks.map(([label,rows])=>rows.length?<View key={label} style={{gap:10}}><Lab>{label} · {rows.length}</Lab>{rows.map(n=>{
 const tone=toneFor(n);
 return <View key={n.id} style={{borderWidth:1,borderColor:n.lido?C.line:tone.line,backgroundColor:n.lido?C.paper:tone.bg,borderRadius:20,padding:13,gap:12}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:10}}><NoticeAvatar n={n} size={44}/><View style={{flex:1,minWidth:0,gap:4}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={{...T.tab,flex:1,color:n.lido?C.muted:tone.accent}}>{tone.label}</Text><Text style={{...T.small,color:n.lido?C.muted:tone.muted}}>{relativeTime(n.quando)}</Text></View><Text style={{...T.bodyStrong,color:n.lido?C.ink:C.paper}}>{n.titulo}</Text>{n.texto?<Text style={{...T.small,color:n.lido?C.muted:tone.muted}}>{n.texto}</Text>:null}</View></View>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{n.tipo==='seguidor'&&n.quem&&!n.quem.segues?<Press accessibilityRole="button" onPress={()=>void follow(n)} style={{flexGrow:1,minHeight:42,borderRadius:22,backgroundColor:C.accent,alignItems:"center",justifyContent:"center",paddingHorizontal:12}}><Text style={{...T.small,color:C.ink}}>Seguir</Text></Press>:null}{destination(n)?<Press accessibilityRole="button" onPress={()=>void mark(n,true)} style={{flexGrow:1,minHeight:42,borderRadius:22,backgroundColor:n.lido?C.sand:tone.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:12}}><Text style={{...T.small,color:C.ink}}>{actionLabel(n)}</Text></Press>:null}{!n.lido?<Press accessibilityRole="button" onPress={()=>void mark(n)} style={{minHeight:42,flexGrow:1,borderRadius:22,borderWidth:1,borderColor:tone.line,alignItems:'center',justifyContent:'center',paddingHorizontal:12}}><Text style={{...T.small,color:tone.muted}}>Marcar como lido</Text></Press>:null}</View>
 </View>})}</View>:null)}
 {q.data&&!list.length?<Empty title="Sem notificações" sub="Os teus convites e novidades aparecem aqui."/>:null}
 {!q.data&&!q.error?<Loading/>:null}
 </Screen>;
}
