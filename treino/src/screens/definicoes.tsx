import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { create } from 'zustand';
import { C, T } from '../theme';
import { Icon } from '../brand';
import { Btn, Btn2, Input, Lab, Loading, Mini, Note, P, Press, Problem, Row, Screen, Seg, St, Toggle, Two, Txt } from '../ui';
import { Choice, kz, Summary } from '../kit';
import { pickPhoto } from '../lib/access';
import { api, useSession } from '../lib/api';
import { useAction, useApi } from '../lib/query';
import { dayMonth } from '../lib/fmt';
import { downloadFile } from '../lib/files';

/* ═════════════ Definições e privacidade ═════════════ */

/* ═════════════ DF1 · Definições ═════════════ */
export function DefinicoesScreen() {
  const q = useApi<any>('/eu/definicoes');
  const d = q.data;
  const friendship = useAction(async (v:boolean) => { await api('/eu/mensagens', {method:'PATCH',body:{soAmigos:v}}); q.reload(); });
  const lang: Record<string, string> = { pt: 'Português', en: 'English', fr: 'Français' };
  return (
    <Screen back eyebrow="Perfil" title="Definições">
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : null}
      {!d && !q.error ? <Loading /> : null}
      <Lab>Conta</Lab>
      <Row first title="Dados pessoais" sub={d ? `${d.nome} · ${(d.telefone ?? '').replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3')}` : '…'} href="/editar-perfil" left={<Icon name="profile" />} />
      <Row title="Verificação" sub={d?.bi?.estado === 'validado' ? 'BI validado' : d?.bi?.estado === 'pendente' ? 'BI em análise' : 'BI por validar'} href="/definicoes/bi" left={<Icon name="shield" />} right={d?.bi?.estado === 'validado' ? <St t="OK" tone="g" /> : undefined} />
      <Lab>Dinheiro</Lab>
      <Row first title="Carteira" sub={d ? `${kz(d.carteira)} disponível` : '…'} href="/carteira" left={<Icon name="wallet" />} />
      <Row title="Métodos de pagamento" sub="Express e IBAN" href="/metodos" left={<Icon name="phone" />} />
      <Lab>Privacidade e segurança</Lab>
      <Row first title="Quem vê o quê" sub="Corridas, rankings, localização" href="/privacidade" left={<Icon name="eye" />} />
      <Row title="Contacto de emergência" sub={d?.emergencia ? `${d.emergencia.nome} · ${d.emergencia.telefone}` : 'Por indicar'} href="/definicoes/emergencia" left={<Icon name="warn" />} />
      <Toggle title="Só amigos me escrevem" sub="Restringe mensagens de quem não segues" value={!!d?.soAmigosEscrevem} disabled={!d || friendship.busy} onChange={friendship.run} />
      {friendship.error ? <Problem error={friendship.error}/> : null}
      <Lab>App</Lab>
      <Row first title="Avisos" sub={d ? `${d.avisosLigados} tipos ligados` : '…'} href="/avisos" left={<Icon name="bell" />} />
      <Row title="Dispositivos" sub="GPS e sensores" href="/dispositivos" left={<Icon name="device" />} />
      <Row title="Sincronizar corridas" sub="Registos guardados sem rede" href="/sincronizar" left={<Icon name="run" />} />
      <Row title="Corridas em revisão" sub="Ver troços do GPS" href="/revisao" left={<Icon name="warn" />} />
      <Row title="Idioma e unidades" sub={d ? `${lang[d.preferencias.lingua]} · ${d.preferencias.distancia}` : '…'} href="/definicoes/idioma" left={<Icon name="globe" />} />
      <Row title="Acessos do telemóvel" sub="Localização, câmara, notificações" href="/permissoes" left={<Icon name="settings" />} />
      <Row title="Servidor" sub="Endereço da API do MUNTU RUN" href="/servidor" left={<Icon name="link" />} />
      <Row title="Termos e privacidade" sub={d?.termos?.aceite ? `Aceites · versão ${d.termos.aceite}` : 'Ler'} href="/termos" left={<Icon name="book" />} />
      <Row title="Terminar sessão" href="/definicoes/sair" left={<Icon name="close" />} />
      <Row title="Apagar conta" href="/definicoes/apagar" left={<Icon name="warn" color={C.bad} />} />
    </Screen>
  );
}

/* ═════════════ TM1 · Termos e privacidade ═════════════ */
export function TermosScreen() {
  const v = useApi<any>('/termos', { refocus: false });
  const [all, setAll] = useState(false);
  const items: [string, string][] = [
    ['Conta', 'Uma conta por número de telemóvel. Tens de ter 16 anos ou mais.'],
    ['Localização', 'Só gravamos durante corridas. A zona de casa nunca aparece.'],
    ['Dinheiro', 'Taxa de 10% nas bolsas. Valores cativos até ao resultado e devolvidos se o MUNTU anular.'],
    ['Desafios', 'Contam corridas validadas por GPS. Batota suspende a conta.'],
    ['Conduta', 'Assédio e insultos podem ser denunciados em qualquer perfil, chat ou grupo.'],
    ['Os teus dados', 'Podes descarregá-los ou apagar a conta em Definições.'],
  ];
  const more: [string, string][] = [
    ['Pagamentos', 'Express e referência confirmam no servidor. Levantamentos pedem código SMS; acima de 200 000 Kz por mês, BI validado.'],
    ['Contestações', '24 h depois do resultado publicado. Decide quem organiza ou o fiscal MUNTU em 48 h.'],
    ['Grupos', 'Cobranças do grupo têm taxa de 1,5%, paga pelo grupo. As compras ficam cativas até à entrega.'],
    ['Patrocínios', 'A marca paga directamente ao atleta. O MUNTU verifica as entregas e não recebe comissão.'],
  ];
  return (
    <Screen
      back
      eyebrow={v.data?.versao ? `MUNTU RUN · versão ${v.data.versao}` : 'MUNTU RUN · consulta'}
      title="Termos"
      footer={
        <Two ratio={[1, 1.5]}>
          <Btn2 label={all ? 'Resumo' : 'Ler tudo'} onPress={() => setAll(!all)} />
          <Btn label="Aceitar" onPress={() => (useTermos.getState().set(true), router.back())} />
        </Two>
      }
    >
      {v.error ? <Problem error={v.error} onRetry={v.reload}/> : null}
      <View style={{gap:8}}>
        {(all ? [...items, ...more] : items).map(([t, d]) => (
          <View key={t} style={{ gap: 3, padding:14,borderRadius:18,backgroundColor:C.sand }}>
            <Text style={{ fontFamily: 'Outfit_600SemiBold', fontSize: 13, letterSpacing: 1.56, textTransform: 'uppercase', color: C.ink }}>{t}</Text>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, lineHeight: 18.2, color: C.grey }}>{d}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}
/** Aceitação dos Termos no registo (A2): o ecrã de termos marca e o A2 lê. */
export const useTermos = create<{ ok: boolean; set: (v: boolean) => void }>((set) => ({ ok: false, set: (ok) => set({ ok }) }));

/* ═════════════ VB1 · Verificar BI ═════════════ */
export function BiScreen() {
  const q = useApi<any>('/eu/bi');
  const [nome, setNome] = useState('');
  const [num, setNum] = useState('');
  const [val, setVal] = useState('');
  const [img, setImg] = useState<{ frente?: string; verso?: string; selfie?: string }>({});
  const [edit, setEdit] = useState(false);
  const [photoError,setPhotoError]=useState<string|null>(null);
  const validDate = (()=>{const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(val); if(!m)return false; const date=new Date(Date.UTC(+m[3]!,+m[2]!-1,+m[1]!)); return date.getUTCDate()===+m[1]!&&date.getUTCMonth()===+m[2]!-1&&date.getUTCFullYear()===+m[3]!;})();
  const save = useAction(async () => {
    const [d, m, y] = val.split('/');
    q.setData(await api('/eu/bi', { method: 'PUT', body: { nome, numero: num.replace(/\s/g, '').toUpperCase(), validade: `${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}`, frente: img.frente, verso: img.verso, selfie: img.selfie } }));
    setEdit(false);
  });
  const b = q.data;
  const shot = async (k: 'frente' | 'verso' | 'selfie') => {
    setPhotoError(null);
    try { const p = await pickPhoto('camara'); if (p) setImg((x) => ({ ...x, [k]: p })); } catch (e) { setPhotoError((e as Error).message); }
  };
  const showForm = edit || (b && b.estado === 'sem_bi');
  return (
    <Screen back eyebrow="Definições · conta" title="Verificação" footer={showForm ? <Btn label={save.busy ? 'A enviar…' : 'Enviar'} disabled={!img.frente || !img.verso || !img.selfie || !nome.trim() || !num.trim() || !validDate || save.busy} onPress={save.run} /> : b ? <Btn2 label="Actualizar documento" onPress={() => setEdit(true)} /> : undefined}>
      {q.error ? <Problem error={q.error} onRetry={q.reload} /> : !b ? <Loading/> : null}
      {b && !showForm ? (
        <>
          <Note tone={b.estado === 'validado' ? 'g' : 'a'}>{b.estado === 'validado' ? `BI validado${b.validadoEm ? ` a ${dayMonth(b.validadoEm)}` : ''}. Documento verificado.` : 'BI em análise pela equipa MUNTU.'}</Note>
          <Summary rows={[['Nome no BI', b.nome], ['N.º', b.numero], ['Válido até', b.validade ?? '—']]} />
        </>
      ) : null}
      {showForm ? (
        <>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['frente', 'verso', 'selfie'] as const).map((k) => (
              <Press key={k} onPress={() => shot(k)} style={{ flex: 1, minHeight:100,borderRadius:18,backgroundColor: img[k] ? C.ink : C.sand, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                <Icon name={img[k] ? 'check' : 'camera'} color={img[k] ? C.accent : C.ink} />
                <Text style={[T.mini, { color: img[k] ? C.paper : C.ink }]}>{k === 'frente' ? 'Frente' : k === 'verso' ? 'Verso' : 'Selfie'}</Text>
              </Press>
            ))}
          </View>
          <Input label="Nome no BI" value={nome} onChangeText={setNome} />
          <Input label="N.º do BI" value={num} onChangeText={setNum} autoCapitalize="characters" placeholder="004512345LA041" />
          <Input label="Válido até" value={val} onChangeText={setVal} placeholder="DD/MM/AAAA" />
          {photoError ? <Problem error={photoError}/> : null}
          {val && !validDate ? <Note tone="a">Introduz uma data válida no formato DD/MM/AAAA.</Note> : null}
          {save.error ? <Note tone="r">{save.error}</Note> : null}
        </>
      ) : null}
      <P>Os dados do BI ficam cifrados e só servem para pagamentos e prémios.</P>
    </Screen>
  );
}

/* ═════════════ EC1 · Contacto de emergência ═════════════ */
export function EmergenciaScreen() {
  const q = useApi<any>('/eu/emergencia', { refocus: false });
  const [f, setF] = useState<any>({ nome: '', telefone: '', relacao: 'irmao', sos: true, aoVivo: true, paragem10: false, sangue: null });
  useEffect(() => {
    if (q.data) setF((previous:any)=>({...previous,...q.data}));
  }, [q.data]);
  const rel: [string, string][] = [['irmao', 'Irmão'], ['pai_mae', 'Pai ou mãe'], ['conjuge', 'Cônjuge'], ['amigo', 'Amigo'], ['outro','Outra pessoa']];
  const save = useAction(async () => {
    await api('/eu/emergencia', { method: 'PUT', body: { ...f, telefone: f.telefone.replace(/\D/g, '').replace(/^244/,'') } });
    router.back();
  });
  return (
    <Screen back eyebrow="Definições · segurança" title="Emergência" footer={<View style={{ gap: 6 }}>{save.error ? <Note tone="r">{save.error}</Note> : null}<Btn label={save.busy?"A guardar…":"Guardar"} disabled={q.loading||!!q.error||save.busy||f.nome.trim().length<2||!/^9\d{8}$/.test(f.telefone.replace(/\D/g,'').replace(/^244/,''))} onPress={save.run} /></View>}>
      {q.error?<Problem error={q.error} onRetry={q.reload}/>:q.loading?<Loading/>:null}
      <Input label="Nome" value={f.nome} onChangeText={(t) => setF({ ...f, nome: t })} />
      <Input label="Telemóvel" value={f.telefone} onChangeText={(t) => setF({ ...f, telefone: t })} keyboardType="phone-pad" />
      <Lab>Relação</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {rel.map(([k, t]) => (
          <Choice key={k} t={t} on={f.relacao === k} onPress={() => setF({ ...f, relacao: k })} style={{ flexBasis: '47%' }} />
        ))}
      </View>
      <Toggle title="Avisar no alerta SOS" sub="SMS com a tua localização" value={f.sos} onChange={(v) => setF({ ...f, sos: v })} />
      <Toggle title="Localização ao vivo no alerta" sub="Até desligares o alerta" value={f.aoVivo} onChange={(v) => setF({ ...f, aoVivo: v })} />
      <Toggle title="Avisar se parares 10 min" sub="Só durante corridas" value={f.paragem10} onChange={(v) => setF({ ...f, paragem10: v })} />
      <Lab>Grupo sanguíneo · opcional</Lab>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((s) => (
          <Mini key={s} label={s} filled={f.sangue === s} onPress={() => setF({ ...f, sangue: f.sangue === s ? null : s })} />
        ))}
      </View>
      <P>Aparece no ecrã bloqueado durante uma actividade.</P>
    </Screen>
  );
}

/* ═════════════ LG1 · Idioma e unidades ═════════════ */
export function IdiomaScreen() {
  const q = useApi<any>('/eu/preferencias', { refocus: false });
  const [p, setP] = useState<any>(null);
  const v = p ?? q.data ?? { lingua: 'pt', distancia: 'km', ritmo: 'minkm', semana: 'segunda' };
  const save = useAction(async () => {
    await api('/eu/preferencias', { method: 'PATCH', body: v });
    router.back();
  });
  return (
    <Screen back eyebrow="Definições · app" title="Idioma" footer={<Btn label={save.busy?"A guardar…":"Guardar"} disabled={save.busy||!q.data} onPress={save.run} />}>
      {q.error?<Problem error={q.error} onRetry={q.reload}/>:!q.data?<Loading/>:null}
      {save.error?<Problem error={save.error}/>:null}
      <Lab>Idioma</Lab>
      <Seg options={['Português', 'English', 'Français']} value={['pt', 'en', 'fr'].indexOf(v.lingua)} onChange={(i) => setP({ ...v, lingua: ['pt', 'en', 'fr'][i] })} />
      <Lab>Distância</Lab>
      <Seg options={['km', 'milhas']} value={v.distancia === 'km' ? 0 : 1} onChange={(i) => setP({ ...v, distancia: i ? 'mi' : 'km' })} />
      <Lab>Ritmo</Lab>
      <Seg options={['min/km', 'km/h']} value={v.ritmo === 'minkm' ? 0 : 1} onChange={(i) => setP({ ...v, ritmo: i ? 'kmh' : 'minkm' })} />
      <Lab>A semana começa</Lab>
      <Seg options={['Segunda', 'Domingo']} value={v.semana === 'segunda' ? 0 : 1} onChange={(i) => setP({ ...v, semana: i ? 'domingo' : 'segunda' })} />
      <Summary rows={[['Moeda', 'Kz'], ['Exemplo', '86 500,50 Kz']]} />
    </Screen>
  );
}

/* ═════════════ SO1 · Terminar sessão ═════════════ */
export function SairScreen() {
  const me = useApi<any>('/eu', { refocus: false });
  const w = useApi<any>('/carteira', { refocus: false });
  const [pending, setPending] = useState(0);
  useEffect(() => {
    import('../lib/pending').then((m) => m.pendingCount().then(setPending));
  }, []);
  const out = async () => {
    const rt = useSession.getState().refreshToken;
    if (rt) await api('/auth/sair', { method: 'POST', body: { refreshToken: rt }, auth: false }).catch(() => {});
    useSession.getState().clear();
    router.replace('/conta/numero?entrar=1');
  };
  return (
    <Screen back eyebrow="Perfil · Definições" title="Terminar sessão?" footer={<Two><Btn2 label="Cancelar" onPress={() => router.back()} /><Btn label="Terminar" danger disabled={pending>0} onPress={out} /></Two>}>
      <Summary rows={[['Conta', me.data?.nome ?? '…'], ['Carteira', w.data ? kz(w.data.disponivel) : '…']]} />
      <P>{`Corridas por sincronizar: ${pending}. Voltas a entrar com o teu número e um código SMS.`}</P>
      {pending ? <><Note tone="a">Há corridas por enviar. Sincroniza primeiro.</Note><Btn2 label="Sincronizar corridas" href="/sincronizar"/></> : null}
    </Screen>
  );
}

/* ═════════════ AC1 · Apagar conta / AC2 · Conta apagada ═════════════ */
export function ApagarScreen() {
  const q = useApi<any>('/eu/apagar');
  const [txt, setTxt] = useState('');
  const [done, setDone] = useState<any>(null);
  const dataExport = useAction(async()=>{ await downloadFile('/eu/dados','os-meus-dados-muntu.json'); });
  const del = useAction(async () => setDone(await api('/eu/apagar', { method: 'POST', body: { confirmacao: txt } })));
  const d = q.data;
  if (done)
    return (
      <Screen eyebrow="Pedido feito" title="Conta desactivada" footer={<Btn label="Sair" onPress={() => (useSession.getState().clear(), router.replace('/'))} />}>
        <P>{`Fica apagada de vez a ${dayMonth(done.apagadaEm)}.`}</P>
        <Summary rows={[[`${kz(done.cativo)} cativos`, done.iban ? `Para o IBAN ${done.iban.banco ?? ''}${done.cativoAte ? ` · até ${dayMonth(done.cativoAte)}` : ''}` : 'Para a conta indicada'], ['Os teus dados', `Apagados a ${dayMonth(done.apagadaEm)}`], ['Mudaste de ideias?', `Entra com o teu número até ${dayMonth(done.apagadaEm)}`], ['Comprovativo', 'Enviado por SMS']]} />
      </Screen>
    );
  return (
    <Screen back eyebrow="Definições · conta" title="Apagar conta" footer={<View style={{ gap: 6 }}>{del.error ? <Note tone="r">{del.error}</Note> : null}<Btn label={del.busy ? 'A apagar…' : 'Apagar conta'} danger disabled={del.busy || txt !== 'APAGAR' || !d?.podeApagar} onPress={del.run} /></View>}>
      <Note tone="r">Isto não se desfaz. Perdes corridas, território, prémios e seguidores.</Note>
      {q.error ? <Problem error={q.error} onRetry={q.reload}/> : !d ? <Loading /> : null}
      {d ? (
        <>
          <Lab>O teu dinheiro</Lab>
          <Row first title={`Disponível · ${kz(d.disponivel)}`} sub={d.disponivel ? 'Levanta antes de apagar' : 'Nada por levantar'} right={d.disponivel ? <Mini label="Levantar" filled href="/carteira/levantar" /> : <St t="OK" tone="g" />} />
          <Row title={`Cativo · ${kz(d.cativo)}`} sub={d.cativo ? `Vai para o teu IBAN quando os desafios acabarem${d.cativoAte ? `, até ${dayMonth(d.cativoAte)}` : ''}` : 'Nada cativo'} />
          {d.desafios.map((c: any) => (
            <Row key={c.id} title={c.titulo} sub="Cancelado com devolução total" />
          ))}
          {d.gruposAdmin.map((g: any) => (
            <Row key={g.id} title={`Admin de ${g.nome}`} sub={g.temOutroAdmin ? 'Há outro admin' : 'Passa a função antes de apagar'} right={!g.temOutroAdmin ? <Mini label="Funções" href={`/grupo-funcoes?id=${g.id}`} /> : undefined} />
          ))}
          <Input label="Escreve APAGAR para confirmar" value={txt} onChangeText={setTxt} autoCapitalize="characters" />
          <Btn2 label={dataExport.busy?'A preparar…':'Os meus dados'} onPress={dataExport.run} />
          {dataExport.error?<Problem error={dataExport.error}/>:null}
        </>
      ) : null}
    </Screen>
  );
}
