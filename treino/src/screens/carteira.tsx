import {canonicalIban,ibanError} from '../lib/ux-rules';
import React, { useState, useEffect } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { C, T } from '../theme';
import { Icon } from '../brand';
import { Btn, Btn2, Card, Empty, Input, Lab, Loading, Mini, Note, P, Problem, Row, Screen, Seg, St, Toggle, Two, Txt, Up } from '../ui';
import { Choice, kz, shareText, Summary } from '../kit';
import { methodLabel, PayFlow, PayMethods, useQuote, useLeft, type PayMethod } from '../pay';
import { api } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { dayMonth, hhmm } from '../lib/fmt';
import { GroupMetric,GroupPanel,GroupDetails,GroupAction,GroupChoice,GroupSection,groupText } from './group-design';
import * as Clipboard from 'expo-clipboard';
import { DEMO_WORLD } from '../lib/demo-config';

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
        <GroupMetric title="Saldo disponível" value={w?kz(w.disponivel):'—'} detail={w?`Cativo · ${kz(w.cativo)}`:undefined}/>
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
      <GroupAction title="Métodos de pagamento" subtitle="Express e IBAN" href="/metodos" icon="wallet"/>
    </Screen>
  );
}

/* ═════════════ CT5 · Carregar carteira (CT5·X, CT5·R) ═════════════ */
export function CarregarScreen() {
  const [v, setV] = useState(20000);
  const [m, setM] = useState<PayMethod>('express');
  const [open, setOpen] = useState(false);
  const w = useApi<any>('/carteira');
  const { q,error:quoteError } = useQuote({ para: 'carregamento', extra: { valor: v } });
  return (
    <Screen back eyebrow={`Carteira · ${w.data ? kz(w.data.disponivel) : '…'}`} title="Carregar" footer={<Btn label={`Carregar ${kz(v)} · ${methodLabel(m, q)}`} disabled={!q||!q.metodos.includes(m)} onPress={() => setOpen(true)} />}>
      <GroupMetric title="Montante do carregamento" value={kz(v)}/>
      <GroupSection title="Escolher montante"><View style={{ flexWrap:"wrap",flexDirection:"row",gap:8 }}>
        {[5000, 10000, 20000, 50000].map((x) => (
          <GroupChoice key={x} t={kz(x).replace(' Kz', '')} on={v === x} onPress={() => setV(x)} />
        ))}
      </View></GroupSection>
      <Lab>De onde</Lab>
      {quoteError?<Problem error={quoteError}/>:null}
      <PayMethods q={q} value={m} onChange={setM} only={['express', 'referencia']} />
      <GroupDetails rows={[['Taxa', '0 Kz'], ['Fica disponível', 'Na hora'], ['Limite sem BI', `${kz(w.data?.limiteSemBi ?? 200000)} por mês`]]} />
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
    <Screen back eyebrow={`Carteira · disponível ${kz(disp)}`} title="Levantar" footer={pend ? <Btn label={confirm.busy ? 'A confirmar…' : 'Confirmar'} disabled={code.length !== 6||confirm.busy} onPress={confirm.run} /> : <Btn label={ask.busy ? 'A pedir…' : `Levantar ${kz(value)}`} disabled={DEMO_WORLD||ask.busy||value<1000||value+fee>disp||(dest==='express'&&!mt.data?.express?.length)||(dest==='iban'&&!iban)} onPress={ask.run} />}>
      {DEMO_WORLD?<Note tone="a">Simulação: nenhum levantamento ou transferência real será realizado. A ação está desativada nesta demonstração.</Note>:null}
      {!pend ? (
        <>
          <GroupMetric title="Valor a levantar" value={kz(value)} icon="bank"/>
          <View style={{ flexDirection: 'row', flexWrap:"wrap",gap:8 }}>
            {[10000, 20000, 40000].map((x) => (
              <GroupChoice key={x} t={kz(x).replace(' Kz', '')} on={value === x} onPress={() => setV(x)} />
            ))}
            <GroupChoice t="Tudo" on={value === disp} onPress={() => setV(disp)} />
          </View>
          <Lab>Para onde</Lab>
          <GroupChoice t="Multicaixa Express" s={`${mt.data?.express?.[0]?.telefone ?? ''} · na hora · grátis`} on={dest === 'express'} onPress={() => setDest('express')} />
          <GroupChoice t="Conta bancária" s={iban ? `IBAN ${iban.iban} · 1 dia útil · 0,5%` : 'Adiciona um IBAN em Métodos'} on={dest === 'iban'} onPress={() => (iban ? setDest('iban') : router.push('/metodos/iban'))} />
          <GroupDetails rows={[['Valor', kz(value)], ['Taxa', kz(fee)], ['Recebes', kz(value)], ['Chega', dest === 'express' ? 'Agora' : '1 dia útil']]} />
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
    <Screen back eyebrow={`Movimento · ${when(m.em)}`} title="Recibo" footer={<Two><Btn2 label="Reclamar" href={`/carteira/contestar?mov=${id}`} /><Btn label="Partilhar" onPress={() => shareText(`${DEMO_WORLD?"SIMULAÇÃO · ":""}MUNTU RUN · Recibo ${m.ref}\n${m.titulo}: ${kz(m.montante)}\n${when(m.em)}${m.recibo ? `\nFactura ${m.recibo}` : ''}`)} /></Two>}>
      <GroupMetric title={m.titulo} value={`${m.montante>0?'+':'−'}${kz(Math.abs(m.montante))}`} detail={DEMO_WORLD?"Recibo fictício · nenhum dinheiro movimentado":m.estado} icon="doc"/>
      {m.destino ? <P>{`Para ${m.destino}`}</P> : null}
      <GroupDetails rows={[['Estado', m.estado], ['Referência', m.ref], ['Data', when(m.em)], ['Taxa', kz(m.taxa)], ['Saldo depois', kz(m.saldoDepois)], ['Comprovativo', DEMO_WORLD?'Fictício · sem SMS':m.recibo??'—']]} />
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
      throw new Error('A reclamação de movimentos ainda não está disponível nesta versão.');
    }
    setDone(await api(`/salas/${p.id}/contestacoes`, { method: 'POST', body: { motivo: reasons[motivo]![0], texto, anexarGps: gps } }));
  });
  if (done)
    return (
      <Screen back eyebrow="Contestar" title="Enviada" footer={<Btn label="Voltar" onPress={() => router.back()} />}>
        <Note tone="g">{done.reclamacao ? 'Reclamação registada. Respondemos em 48 h.' : 'Contestação enviada. Ninguém recebe o prémio enquanto estiver aberta.'}</Note>
        {done.decideAte ? <GroupDetails rows={[['Decisão até', when(done.decideAte)]]} /> : null}
      </Screen>
    );
  return (
    <Screen back eyebrow={room.data?.titulo ?? 'Movimento'} title={p.id ? 'Contestar' : 'Reclamar'} footer={<View style={{ gap: 6 }}>{send.error ? <Note tone="r">{send.error}</Note> : null}<Btn label={send.busy ? 'A enviar…' : p.id ? 'Enviar contestação' : 'Enviar reclamação'} disabled={!p.id||send.busy||!texto.trim()} onPress={send.run} /></View>}>
      {p.id ? <GroupDetails rows={[['Tempo para contestar', `${hh} de 24 h`]]} /> : null}
      <Lab>Motivo</Lab>
      {reasons.map(([k, t, s], i) => (
        <GroupChoice key={k} t={t} s={s} on={motivo === i} onPress={() => setMotivo(i)} />
      ))}
      <Input label="O que aconteceu" value={texto} onChangeText={setTexto} multiline placeholder="A Ana estava do outro lado da rua, a 25 m." />
      {p.id ? <Toggle title="Anexar o meu registo GPS" sub="Ponto a ponto, com precisão" value={gps} onChange={setGps} /> : null}
      {p.id ? <GroupDetails rows={[['Prémio em jogo', me?.premio ? `${kz(me.premio)} · continua cativo` : 'Cativo até decidir'], ['Quem decide', 'Quem organiza, ou o fiscal MUNTU RUN em 48 h']]} /> : null}
      {p.id?<Note>Ninguém recebe o prémio enquanto a contestação estiver aberta.</Note>:<Note tone="a">O envio de reclamações de movimentos ainda não está disponível nesta versão.</Note>}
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
  const [removing,setRemoving]=useState<string|null>(null);
  const rm=useAction(async(id:string)=>{q.setData(await api(`/eu/metodos/${id}`,{method:'DELETE'}));setRemoving(null)});
  const d = q.data;
  return (
    <Screen back eyebrow="Definições · dinheiro" title="Métodos">
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      <GroupMetric title="Métodos disponíveis" value={d?kz(d.carteira):"—"} detail="Saldo da carteira MUNTU RUN"/>
      <Lab>Para pagar</Lab>
      <Row first title="Carteira MUNTU RUN" sub={d ? `${kz(d.carteira)} disponível` : '…'} href="/carteira" left={<Icon name="wallet" />} />
      {(d?.express ?? []).map((e: any) => (
        <Row key={e.id} title="Multicaixa Express" sub={`${e.telefone}${e.daConta ? ' · o número da conta' : ''}`} left={<Icon name="phone" />} right={e.principal ? <St t="Principal" tone="g" /> : !e.daConta ? <Mini label="Remover" onPress={()=>setRemoving(e.id)} /> : undefined} />
      ))}
      {!pend ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <TextInput value={tel} onChangeText={setTel} keyboardType="phone-pad" placeholder="Outro número Express" placeholderTextColor={C.faint} style={{ flex: 1, height: 44, backgroundColor: C.sand, paddingHorizontal: 12, fontFamily: 'Outfit_400Regular', fontSize: 15, color: C.ink }} />
          <Btn label={add.busy?"A pedir…":"Adicionar"} disabled={DEMO_WORLD||add.busy||tel.replace(/\D/g,"").length<9} onPress={add.run}/>
        </View>
      ) : (
        <>
          <Note>Confirmas com o código SMS.</Note>
          {pend.codigoDev ? <Note tone="a">{`Código de desenvolvimento: ${pend.codigoDev}`}</Note> : null}
          <Input label="Código SMS" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
          <Btn label="Confirmar número" disabled={DEMO_WORLD||conf.busy||code.length!==6} onPress={conf.run}/>
        </>
      )}
      {add.error || conf.error ? <Note tone="r">{add.error ?? conf.error}</Note> : null}
      <Lab>Para receber prémios e levantar</Lab>
      {(d?.iban ?? []).map((i: any) => (
        <Row key={i.id} title={`IBAN · ${i.banco ?? ''}`} sub={`${i.iban} · ${i.titular ?? ''}`} left={<Icon name="wallet" />} right={i.verificado ? <St t="Verificado" tone="g" /> : i.id !== 'conta' ? <Mini label="Remover" onPress={()=>setRemoving(i.id)} /> : undefined} />
      ))}
      <Row title="Adicionar IBAN" sub="Em nome do titular da conta" href="/metodos/iban" left={<Icon name="plus" />} />
      <GroupDetails rows={[['Limite sem BI', '200 000 Kz por mês']]} />
      <Row title="O teu BI" sub={d?.bi?.estado === 'validado' ? 'Validado' : 'Por validar'} href="/definicoes/bi" left={<Icon name="shield" />} />
      {removing?<GroupPanel><P>Remover este método de pagamento da tua conta?</P><Two><Btn2 label="Cancelar" onPress={()=>setRemoving(null)}/><Btn label="Remover" disabled={DEMO_WORLD||rm.busy} onPress={()=>rm.run(removing)}/></Two>{rm.error?<Problem error={rm.error}/>:null}</GroupPanel>:null}
      {DEMO_WORLD?<Note tone="a">Dados fictícios; não é possível cadastrar ou remover métodos reais.</Note>:null}<Note>Os patrocínios não passam pela carteira: a marca paga-te directamente.</Note>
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
    await api('/eu/metodos/iban', { method: 'POST', body: { iban:canonicalIban(iban), titular: titular || me.data?.nome, banco: banks[banco] } });
    router.back();
  });
  return (
    <Screen back eyebrow="Métodos · receber" title="Receber prémios" footer={<View style={{ gap: 6 }}>{save.error ? <Note tone="r">{save.error}</Note> : null}<Two><Btn2 label="Mais tarde" onPress={() => router.back()} /><Btn label={save.busy ? 'A guardar…' : 'Guardar'} disabled={DEMO_WORLD||save.busy||!!ibanError(iban)||(titular||me.data?.nome||"").trim().length<3} onPress={save.run} /></Two></View>}>
      <GroupMetric title="Conta de recebimento" value="IBAN" detail="Bolsas e prémios de marcas são transferidos para esta conta." icon="bank"/>
      <Input label="IBAN" validate={ibanError} value={iban} onChangeText={(t) => setIban(t.toUpperCase())} autoCapitalize="characters" />
      <Input label="Titular" value={titular} placeholder={me.data?.nome} onChangeText={setTitular} />
      <Lab>Banco</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {banks.map((b, i) => (
          <GroupChoice key={b} t={b} on={banco === i} onPress={() => setBanco(i)} />
        ))}
      </View>
      <P>Fica em Definições · Métodos de pagamento.</P>
    </Screen>
  );
}

/* ═════════════ PG2 · Pagamento confirmado / PG3 · Pagar por referência / PG4 · recusado ═════════════ */
export function PagamentoScreen() {
 const {id}=useLocalSearchParams<{id:string}>();
 const q=useApi<any>(`/pagamentos/${id}`),p=q.data,[retry,setRetry]=useState(false);
 const left=useLeft(p?.expira),back=()=>router.canGoBack()?router.back():router.replace('/carteira');
 useEffect(()=>{if(p?.estado!=='pendente')return;const timer=setInterval(q.reload,4000);return()=>clearInterval(timer)},[p?.estado,id]);
 if(!p)return <Screen back eyebrow="Pagamento" title="Detalhes do pagamento">{q.error?<Problem error={q.error} onRetry={q.reload}/>:<Loading/>}</Screen>;
 const confirmed=p.estado==='confirmado',pending=p.estado==='pendente',ref=pending&&p.metodo==='referencia';
 const status=confirmed?'Pagamento confirmado':pending?'A aguardar confirmação':p.estado==='recusado'?'Pagamento recusado':p.estado==='expirado'?'Pagamento expirado':'Pagamento cancelado';
 // A charge may have a selected size/amount/months which the original record does not return.
 // Go back to the charge to choose those options rather than retrying the wrong amount.
 const retryTarget=p.para==='carregamento'?{para:'carregamento' as const,extra:{valor:p.montante}}:null;
 const retryAction=()=>{if(retryTarget)setRetry(true);else if(p.para==='cobranca'&&p.alvo)router.push(`/grupo-cobranca?id=${p.alvo}`);else back()};
 return <Screen back eyebrow={p.descricao} title="Pagamento" footer={pending?<Btn label="Verificar confirmação" onPress={q.reload}/>:confirmed?<Two><Btn2 label="Partilhar recibo" onPress={()=>shareText(`${DEMO_WORLD?"SIMULAÇÃO · ":""}MUNTU RUN · Pago ${kz(p.montante)} · ${p.descricao}${p.recibo?' · '+p.recibo:''}`)}/><Btn label="Voltar" onPress={back}/></Two>:<Btn label="Rever pagamento" onPress={retryAction}/>}>
  <GroupMetric title={status} value={kz(p.montante)} icon={confirmed?'check':pending?'clock':'warn'} detail={DEMO_WORLD?'Simulação · não movimenta dinheiro':p.descricao}/>
  {q.error?<Problem error={q.error} onRetry={q.reload}/>:null}
  {ref?<GroupSection title="Dados para pagamento" detail={left?`Válida por ${left}`:undefined}>{[['Entidade',p.entidade],['Referência',p.referencia],['Montante',kz(p.montante)]].map(([k,v])=><GroupAction key={k} title={DEMO_WORLD?(k==='Montante'?String(v??'—'):'Fictício · não utilizar'):String(v??'—')} subtitle={k} icon="doc" onPress={()=>!DEMO_WORLD&&Clipboard.setStringAsync(String(v??''))}/>)}
    <Note>{DEMO_WORLD?'Referência fictícia. Não utilizar num banco.':'Utiliza o ATM Multicaixa ou banco online. O servidor confirma o pagamento.'}</Note></GroupSection>:null}
  {pending&&p.metodo==='express'?<GroupPanel><Text style={groupText(17,500)}>Aprovação no Express</Text><P>{DEMO_WORLD?'Pedido de demonstração.':'Consulta a aplicação do banco para aprovar o pedido.'}</P><P>{left?`Tempo disponível: ${left}`:'A aguardar'} </P></GroupPanel>:null}
  {!pending&&!confirmed?<Note tone="r">{p.motivo??'O pagamento não foi confirmado.'}</Note>:null}
  <GroupDetails rows={[[ 'Estado',status],['Método',p.metodo==='express'?'Multicaixa Express':p.metodo],['Para',p.descricao],['Referência',DEMO_WORLD?'Fictícia':p.movimento??'—'],['Factura',DEMO_WORLD?'Fictícia · sem SMS':p.recibo??'—'],...(confirmed&&p.confirmadoEm?[['Confirmado às',hhmm(p.confirmadoEm)]] as [string,string][]:[])]}/>
  {retryTarget?<PayFlow open={retry} target={retryTarget} titulo={p.descricao} onClose={()=>setRetry(false)} onPaid={x=>router.replace(`/pagamento?id=${x.id}`)}/>:null}
 </Screen>;
}
