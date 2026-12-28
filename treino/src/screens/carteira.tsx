import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { Icon } from '../brand';
import { Btn, Btn2, Card, Empty, Input, Lab, Loading, Mini, Note, P, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up } from '../ui';
import { Choice, kz, shareText, Summary } from '../kit';
import { methodLabel, PayFlow, PayMethods, useQuote, type PayMethod } from '../pay';
import { api } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { dayMonth, hhmm } from '../lib/fmt';

/* ═════════════ Carteira e pagamentos: saldo, cativo, carregar, levantar, recibos e contestações ═════════════ */

const when = (s?: string | null) => (s ? `${dayMonth(s)} · ${hhmm(s)}` : '');
const sign = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${kz(Math.abs(v)).replace(' Kz', '')}`;

/* ═════════════ CT1 · Carteira ═════════════ */
export function CarteiraScreen() {
  const [f, setF] = useState(0);
  const q = useApi<any>(`/carteira?filtro=${['tudo', 'entradas', 'saidas'][f]}`);
  const w = q.data;
  return (
    <Screen back eyebrow="Perfil · definições" title="Carteira" footer={<Two><Btn2 label="Levantar" href="/carteira/levantar" /><Btn label="Carregar" href="/carteira/carregar" /></Two>}>
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      <Up>
        <Card tone="ink">
          <Lab color={C.accent}>Disponível</Lab>
          <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 40, color: C.paper, fontVariant: ['tabular-nums'] }}>{w ? kz(w.disponivel) : '…'}</Text>
          <Text style={[T.small, { color: C.dkMuted }]}>{w ? `Cativo · ${kz(w.cativo)}` : ''}</Text>
        </Card>
      </Up>
      {w?.cativos.length ? (
        <>
          <Lab>Cativo</Lab>
          {w.cativos.map((c: any, i: number) => (
            <Row key={c.id} first={i === 0} left={<Icon name={c.tipo === 'premio' ? 'trophy' : 'lock'} />} title={`${c.titulo}`} sub={`${c.sub}${c.livreEm ? ` · livre a ${when(c.livreEm)}` : ''}`} right={<Txt style={T.bodyStrong}>{kz(c.montante)}</Txt>} />
          ))}
        </>
      ) : null}
      <Lab>Movimentos</Lab>
      <Seg options={['Tudo', 'Entradas', 'Saídas']} value={f} onChange={setF} />
      {(w?.movimentos ?? []).map((m: any, i: number) => (
        <Row key={m.id} first={i === 0} title={m.titulo} sub={`${m.sub}${m.sub ? ' · ' : ''}${when(m.em)}`} right={<Txt style={[T.bodyStrong, { color: m.montante > 0 ? C.ok : C.ink }]}>{sign(m.montante)}</Txt>} href={`/carteira/recibo?id=${m.id}`} />
      ))}
      {w && !w.movimentos.length ? <Empty title="Sem movimentos" sub="Carrega a carteira para pagar entradas, quotas e compras do grupo." /> : null}
      {!w && !q.error ? <Loading /> : null}
      <Row title="Métodos de pagamento" sub="Express e IBAN" href="/metodos" left={<Icon name="wallet" />} />
    </Screen>
  );
}

/* ═════════════ CT5 · Carregar carteira (CT5·X, CT5·R) ═════════════ */
export function CarregarScreen() {
  const [v, setV] = useState(20000);
  const [m, setM] = useState<PayMethod>('express');
  const [open, setOpen] = useState(false);
  const w = useApi<any>('/carteira');
  const { q } = useQuote({ para: 'carregamento', extra: { valor: v } });
  return (
    <Screen back eyebrow={`Carteira · ${w.data ? kz(w.data.disponivel) : '…'}`} title="Carregar" footer={<Btn label={`Carregar ${kz(v)} · ${methodLabel(m, q)}`} onPress={() => setOpen(true)} />}>
      <Lab>Valor</Lab>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 40 }}>{kz(v)}</Txt>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[5000, 10000, 20000, 50000].map((x) => (
          <Choice key={x} t={kz(x).replace(' Kz', '')} on={v === x} onPress={() => setV(x)} />
        ))}
      </View>
      <Lab>De onde</Lab>
      <PayMethods q={q} value={m} onChange={setM} only={['express', 'referencia']} />
      <Summary rows={[['Taxa', '0 Kz'], ['Fica disponível', 'Na hora'], ['Limite sem BI', `${kz(w.data?.limiteSemBi ?? 200000)} por mês`]]} />
      <PayFlow open={open} target={{ para: 'carregamento', extra: { valor: v } }} titulo="Carregar carteira" method={m} onClose={() => setOpen(false)} onPaid={() => router.replace('/carteira')} />
    </Screen>
  );
}

/* ═════════════ CT2 · Levantar (com código SMS) ═════════════ */
export function LevantarScreen() {
  const w = useApi<any>('/carteira');
  const mt = useApi<any>('/eu/metodos');
  const [v, setV] = useState<number | null>(null);
  const [dest, setDest] = useState<'express' | 'iban'>('express');
  const [pend, setPend] = useState<any>(null);
  const [code, setCode] = useState('');
  const disp = w.data?.disponivel ?? 0;
  const value = v ?? Math.min(40000, disp);
  const fee = dest === 'iban' ? Math.ceil(value * 0.005) : 0;
  const ask = useAction(async () => setPend(await api('/carteira/levantar', { method: 'POST', body: { valor: value, destino: dest } })));
  const confirm = useAction(async () => {
    const r = await api<any>(`/carteira/levantar/${pend.id}/confirmar`, { method: 'POST', body: { codigo: code } });
    router.replace(`/carteira/recibo?id=${r.id}`);
  });
  const iban = mt.data?.iban?.[0];
  return (
    <Screen back eyebrow={`Carteira · disponível ${kz(disp)}`} title="Levantar" footer={pend ? <Btn label={confirm.busy ? 'A confirmar…' : 'Confirmar'} disabled={code.length !== 6} onPress={confirm.run} /> : <Btn label={ask.busy ? 'A pedir…' : `Levantar ${kz(value)}`} disabled={value < 1000 || value + fee > disp} onPress={ask.run} />}>
      {!pend ? (
        <>
          <Lab>Valor</Lab>
          <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 40 }}>{kz(value)}</Txt>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[10000, 20000, 40000].map((x) => (
              <Choice key={x} t={kz(x).replace(' Kz', '')} on={value === x} onPress={() => setV(x)} />
            ))}
            <Choice t="Tudo" on={value === disp} onPress={() => setV(disp)} />
          </View>
          <Lab>Para onde</Lab>
          <Choice t="Multicaixa Express" s={`${mt.data?.express?.[0]?.telefone ?? ''} · na hora · grátis`} on={dest === 'express'} onPress={() => setDest('express')} />
          <Choice t="Conta bancária" s={iban ? `IBAN ${iban.iban} · 1 dia útil · 0,5%` : 'Adiciona um IBAN em Métodos'} on={dest === 'iban'} onPress={() => (iban ? setDest('iban') : router.push('/metodos/iban'))} />
          <Summary rows={[['Valor', kz(value)], ['Taxa', kz(fee)], ['Recebes', kz(value)], ['Chega', dest === 'express' ? 'Agora' : '1 dia útil']]} />
          <P>Confirmas com o código SMS. Acima de 200 000 Kz por mês pedimos o BI validado.</P>
          <Row title="O teu BI" sub={mt.data?.bi?.estado === 'validado' ? 'Validado · sem limite' : 'Por validar · limite de 200 000 Kz por mês'} href="/definicoes/bi" left={<Icon name="shield" />} />
          {ask.error ? <Note tone="r">{ask.error}</Note> : null}
        </>
      ) : (
        <>
          <Note>{`Enviámos um código por SMS para confirmar ${kz(pend.valor)} para ${pend.destino}.`}</Note>
          {pend.codigoDev ? <Note tone="a">{`Em desenvolvimento não se envia SMS. Código: ${pend.codigoDev}`}</Note> : null}
          <Input label="Código SMS" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" big />
          {confirm.error ? <Note tone="r">{confirm.error}</Note> : null}
        </>
      )}
    </Screen>
  );
}

/* ═════════════ CT3 · Recibo ═════════════ */
export function ReciboScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/carteira/movimentos/${id}`);
  const m = q.data;
  if (!m) return <Screen back eyebrow="Movimento" title="Recibo">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  return (
    <Screen back eyebrow={`Movimento · ${when(m.em)}`} title="Recibo" footer={<Two><Btn2 label="Reclamar" href={`/carteira/contestar?mov=${id}`} /><Btn label="Partilhar" onPress={() => shareText(`MUNTU RUN · Recibo ${m.ref}\n${m.titulo}: ${kz(m.montante)}\n${when(m.em)}${m.recibo ? `\nFactura ${m.recibo}` : ''}`)} /></Two>}>
      <Lab>{m.titulo}</Lab>
      <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 40, color: m.montante > 0 ? C.ok : C.ink }}>{`${m.montante > 0 ? '+' : '−'}${kz(Math.abs(m.montante))}`}</Txt>
      {m.destino ? <P>{`Para ${m.destino}`}</P> : null}
      <Summary rows={[['Estado', m.estado], ['Referência', m.ref], ['Data', when(m.em)], ['Taxa', kz(m.taxa)], ['Saldo depois', kz(m.saldoDepois)], ['Comprovativo', m.recibo ? `${m.recibo} · enviado por SMS` : 'Enviado por SMS']]} />
      <Note>Algo errado? Tens 30 dias para abrir uma reclamação. Respondemos em 48 h.</Note>
    </Screen>
  );
}

/* ═════════════ CT4 · Contestar resultado ═════════════ */
export function ContestarScreen() {
  const p = useLocalSearchParams<{ id?: string; mov?: string }>();
  const room = useApi<any>(p.id ? `/salas/${p.id}/resultados` : null);
  const [motivo, setMotivo] = useState(0);
  const [texto, setTexto] = useState('');
  const [gps, setGps] = useState(true);
  const [done, setDone] = useState<any>(null);
  const reasons: [string, string, string][] = [
    ['captura', 'Captura inválida', 'Não houve contacto a menos de 10 m'],
    ['gps', 'GPS errado', 'Troço mal medido ou cortado'],
    ['batota', 'Batota', 'Veículo, atalho ou outra pessoa'],
    ['outro', 'Outro', 'Explica no texto'],
  ];
  const left = room.data?.contestarAte ? Math.max(0, new Date(room.data.contestarAte).getTime() - Date.now()) : 24 * 3600_000;
  const hh = `${String(Math.floor(left / 3600_000)).padStart(2, '0')}:${String(Math.floor((left % 3600_000) / 60_000)).padStart(2, '0')}`;
  const me = (room.data?.classificacao ?? []).find((x: any) => x.eu);
  const send = useAction(async () => {
    if (!p.id) {
      setDone({ reclamacao: true });
      return;
    }
    setDone(await api(`/salas/${p.id}/contestacoes`, { method: 'POST', body: { motivo: reasons[motivo]![0], texto, anexarGps: gps } }));
  });
  if (done)
    return (
      <Screen back eyebrow="Contestar" title="Enviada" footer={<Btn label="Voltar" onPress={() => router.back()} />}>
        <Note tone="g">{done.reclamacao ? 'Reclamação registada. Respondemos em 48 h.' : 'Contestação enviada. Ninguém recebe o prémio enquanto estiver aberta.'}</Note>
        {done.decideAte ? <Summary rows={[['Decisão até', when(done.decideAte)]]} /> : null}
      </Screen>
    );
  return (
    <Screen back eyebrow={room.data?.titulo ?? 'Movimento'} title={p.id ? 'Contestar' : 'Reclamar'} footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : p.id ? 'Enviar contestação' : 'Enviar reclamação'} onPress={send.run} /></View>}>
      {p.id ? <Summary rows={[['Tempo para contestar', `${hh} de 24 h`]]} /> : null}
      <Lab>Motivo</Lab>
      {reasons.map(([k, t, s], i) => (
        <Choice key={k} t={t} s={s} on={motivo === i} onPress={() => setMotivo(i)} />
      ))}
      <Input label="O que aconteceu" value={texto} onChangeText={setTexto} multiline placeholder="A Ana estava do outro lado da rua, a 25 m." />
      {p.id ? <Toggle title="Anexar o meu registo GPS" sub="Ponto a ponto, com precisão" value={gps} onChange={setGps} /> : null}
      {p.id ? <Summary rows={[['Prémio em jogo', me?.premio ? `${kz(me.premio)} · continua cativo` : 'Cativo até decidir'], ['Quem decide', 'Quem organiza, ou o fiscal MUNTU RUN em 48 h']]} /> : null}
      <Note>Ninguém recebe o prémio enquanto a contestação estiver aberta.</Note>
    </Screen>
  );
}

/* ═════════════ MP1 · Métodos de pagamento ═════════════ */
export function MetodosScreen() {
  const q = useApi<any>('/eu/metodos');
  const [tel, setTel] = useState('');
  const [pend, setPend] = useState<any>(null);
  const [code, setCode] = useState('');
  const add = useAction(async () => setPend(await api('/eu/metodos/express', { method: 'POST', body: { telefone: tel } })));
  const conf = useAction(async () => {
    q.setData(await api(`/eu/metodos/express/${pend.id}/confirmar`, { method: 'POST', body: { codigo: code } }));
    setPend(null);
    setTel('');
  });
  const rm = async (id: string) => q.setData(await api(`/eu/metodos/${id}`, { method: 'DELETE' }).catch(() => q.data));
  const d = q.data;
  return (
    <Screen back eyebrow="Definições · dinheiro" title="Métodos">
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      <Lab>Para pagar</Lab>
      <Row first title="Carteira MUNTU RUN" sub={d ? `${kz(d.carteira)} disponível` : '…'} href="/carteira" left={<Icon name="wallet" />} />
      {(d?.express ?? []).map((e: any) => (
        <Row key={e.id} title="Multicaixa Express" sub={`${e.telefone}${e.daConta ? ' · o número da conta' : ''}`} left={<Icon name="phone" />} right={e.principal ? <St t="Principal" tone="g" /> : !e.daConta ? <Mini label="Remover" onPress={() => rm(e.id)} /> : undefined} />
      ))}
      {!pend ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={tel} onChangeText={setTel} keyboardType="phone-pad" placeholder="Outro número Express" placeholderTextColor={C.faint} style={{ flex: 1, height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }} />
          <Mini label="Adicionar" filled onPress={add.run} />
        </View>
      ) : (
        <>
          <Note>Confirmas com o código SMS.</Note>
          {pend.codigoDev ? <Note tone="a">{`Código de desenvolvimento: ${pend.codigoDev}`}</Note> : null}
          <Input label="Código SMS" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
          <Btn label="Confirmar número" onPress={conf.run} />
        </>
      )}
      {add.error || conf.error ? <Note tone="r">{add.error ?? conf.error}</Note> : null}
      <Lab>Para receber prémios e levantar</Lab>
      {(d?.iban ?? []).map((i: any) => (
        <Row key={i.id} title={`IBAN · ${i.banco ?? ''}`} sub={`${i.iban} · ${i.titular ?? ''}`} left={<Icon name="wallet" />} right={i.verificado ? <St t="Verificado" tone="g" /> : i.id !== 'conta' ? <Mini label="Remover" onPress={() => rm(i.id)} /> : undefined} />
      ))}
      <Row title="Adicionar IBAN" sub="Em nome do titular da conta" href="/metodos/iban" left={<Icon name="plus" />} />
      <Summary rows={[['Limite sem BI', '200 000 Kz por mês']]} />
      <Row title="O teu BI" sub={d?.bi?.estado === 'validado' ? 'Validado' : 'Por validar'} href="/definicoes/bi" left={<Icon name="shield" />} />
      <Note>Os patrocínios não passam pela carteira: a marca paga-te directamente.</Note>
    </Screen>
  );
}

/* ═════════════ MP2 · Adicionar IBAN ═════════════ */
export function IbanScreen() {
  const me = useApi<any>('/eu', { refocus: false });
  const [iban, setIban] = useState('AO06 ');
  const [titular, setTitular] = useState('');
  const [banco, setBanco] = useState(0);
  const banks = ['BAI', 'BFA', 'BIC', 'BPC', 'Atlântico', 'Sol', 'Keve', 'Yetu'];
  const save = useAction(async () => {
    await api('/eu/metodos/iban', { method: 'POST', body: { iban, titular: titular || me.data?.nome, banco: banks[banco] } });
    router.back();
  });
  return (
    <Screen back eyebrow="Métodos · receber" title="Receber prémios" footer={<View style={{ gap: 6 }}>{save.error ? <Note tone="r">{save.error}</Note> : null}<Two><Btn2 label="Mais tarde" onPress={() => router.back()} /><Btn label={save.busy ? 'A guardar…' : 'Guardar'} onPress={save.run} /></Two></View>}>
      <P>Bolsas e prémios de marcas são transferidos para esta conta.</P>
      <Input label="IBAN" value={iban} onChangeText={(t) => setIban(t.toUpperCase())} autoCapitalize="characters" />
      <Input label="Titular" value={titular} placeholder={me.data?.nome} onChangeText={setTitular} />
      <Lab>Banco</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {banks.map((b, i) => (
          <Choice key={b} t={b} on={banco === i} onPress={() => setBanco(i)} style={{ flexBasis: '22%' }} />
        ))}
      </View>
      <P>Fica em Definições · Métodos de pagamento.</P>
    </Screen>
  );
}

/* ═════════════ PG2 · Pagamento confirmado / PG3 · Pagar por referência / PG4 · recusado ═════════════ */
export function PagamentoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<any>(`/pagamentos/${id}`);
  const [retry, setRetry] = useState(false);
  const p = q.data;
  if (!p) return <Screen back eyebrow="Pagamento" title="…">{q.error ? <Problem error={q.error} /> : <Loading />}</Screen>;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/carteira'));
  if (p.estado === 'pendente' && p.metodo === 'referencia')
    return (
      <Screen back eyebrow="Pagar no ATM ou no banco" title="Referência" footer={<Two><Btn2 label="Partilhar" onPress={() => shareText(`Entidade ${p.entidade}\nReferência ${p.referencia}\nMontante ${kz(p.montante)}`)} /><Btn label="Já paguei" onPress={q.reload} /></Two>}>
        <Summary rows={[['Entidade', p.entidade], ['Referência', (p.referencia ?? '').replace(/(\d{3})(?=\d)/g, '$1 ')], ['Montante', `${kz(p.montante)}`], ['Válida até', p.expira ? `hoje às ${hhmm(p.expira)}` : '—']]} />
        <P>Paga em qualquer ATM Multicaixa ou no banco online, em Pagamentos · Por referência. Confirmamos em até 10 min.</P>
      </Screen>
    );
  if (p.estado === 'recusado' || p.estado === 'expirado')
    return (
      <Screen back eyebrow={p.descricao} title="Não foi pago" footer={<Btn label="Pagar de outra forma" onPress={() => setRetry(true)} />}>
        <Note tone="r">{p.motivo ?? 'O pagamento não foi concluído.'}</Note>
        <Summary rows={[['Valor', kz(p.montante)], ['Cobrado', '0 Kz · nada saiu da conta'], ['Tentativas', `${p.tentativasHoje} de ${p.maxTentativas} hoje`]]} />
        <PayFlow open={retry} target={p.alvo ? { para: p.para, alvo: p.alvo } : null} titulo={p.descricao} onClose={() => setRetry(false)} onPaid={(x) => router.replace(`/pagamento?id=${x.id}`)} />
      </Screen>
    );
  return (
    <Screen back eyebrow={p.estado === 'confirmado' ? 'Pago' : p.estado} title={kz(p.montante)} footer={<Two><Btn2 label="Partilhar" onPress={() => shareText(`MUNTU RUN · Pago ${kz(p.montante)} · ${p.descricao}${p.recibo ? ` · ${p.recibo}` : ''}`)} /><Btn label="Voltar" onPress={back} /></Two>}>
      {p.confirmadoEm ? <P>{`Confirmado pelo servidor às ${hhmm(p.confirmadoEm)}.`}</P> : null}
      <Summary rows={[['Para', p.descricao], ['Método', `${p.metodo === 'express' ? 'Express' : p.metodo}${p.telefone ? ` · ${p.telefone}` : ''}`], ['Referência', p.movimento ?? '—'], ['Factura', p.recibo ? `${p.recibo} · por SMS` : '—']]} />
    </Screen>
  );
}
