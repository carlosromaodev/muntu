import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { C, T } from './theme';
import { haptic } from './motion';
import { Icon, type IconName } from './brand';
import { Btn, Btn2, Lab, Note, P, Press, St, Txt, useInk } from './ui';
import { kz, shareText, Summary } from './kit';
import { api, ApiError } from './lib/api';
import { hhmm } from './lib/fmt';

/* ═════════════ Pagamentos: carteira, Multicaixa Express, referência e caixa do grupo ═════════════ */

export type PayMethod = 'carteira' | 'express' | 'referencia' | 'caixa';
export type PayTarget = { para: 'sala' | 'cobranca' | 'carregamento'; alvo?: string; extra?: Record<string, unknown> };
export type Quote = { montante: number; descricao: string; carteira: number; caixa: { grupoId: string; disponivel: number } | null; express: { telefone: string; disponivel: boolean }; referencia: { disponivel: boolean }; metodos: PayMethod[] };
export type Payment = { id: string; estado: 'pendente' | 'confirmado' | 'recusado' | 'expirado' | 'cancelado'; montante: number; metodo: PayMethod; telefone: string | null; entidade: string | null; referencia: string | null; expira: string | null; motivo: string | null; recibo: string | null; movimento: string | null; confirmadoEm: string | null; descricao: string; tentativasHoje: number; maxTentativas: number };

/** Orçamento do pagamento (montante e métodos com saldo). */
export function useQuote(t: PayTarget | null) {
  const [q, setQ] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = t ? JSON.stringify(t) : null;
  const load = useCallback(() => {
    if (!t) return;
    api<Quote>('/pagamentos/orcamento', { method: 'POST', body: { para: t.para, alvo: t.alvo, ...(t.extra ?? {}) } })
      .then((x) => {
        setQ(x);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [key]);
  useEffect(load, [load]);
  return { q, error, reload: load };
}

const METHOD: Record<PayMethod, { t: string; icon: IconName }> = {
  carteira: { t: 'Carteira MUNTU', icon: 'wallet' },
  express: { t: 'Multicaixa Express', icon: 'phone' },
  referencia: { t: 'Referência', icon: 'bank' },
  caixa: { t: 'Caixa do grupo', icon: 'community' },
};
const methodSub = (m: PayMethod, q: Quote | null) =>
  m === 'carteira' ? (q ? `${kz(q.carteira)} disponível` : '…') : m === 'express' ? (q?.express.telefone ?? '…') : m === 'referencia' ? 'ATM ou banco online' : q?.caixa ? kz(q.caixa.disponivel) : '…';
/** Etiqueta do método escolhido para o botão: "Express 923 ••• 789". */
export const methodLabel = (m: PayMethod, q: Quote | null) => (m === 'carteira' ? 'Carteira' : m === 'express' ? `Express ${q?.express.telefone ?? ''}` : m === 'referencia' ? 'Referência' : 'Caixa do grupo');

/** "Como pagar" dentro da tela (CG8, GR5N, GR5B, CT5, GV14A): uma linha por método. */
export function PayMethods({ q, value, onChange, only }: { q: Quote | null; value: PayMethod; onChange: (m: PayMethod) => void; only?: PayMethod[] }) {
  const { line, fg, sub } = useInk();
  const list = (only ?? q?.metodos ?? ['carteira', 'express', 'referencia']).filter((m) => !q || q.metodos.includes(m));
  return (
    <View style={{ gap: 6 }}>
      {list.map((m) => {
        const on = value === m;
        const short = q && (m === 'carteira' ? q.carteira : m === 'caixa' ? (q.caixa?.disponivel ?? 0) : Infinity) < q.montante;
        return (
          <Press key={m} feedback="select" onPress={() => onChange(m)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: on ? 1.5 : 1, borderColor: on ? fg : line }}>
            <Icon name={METHOD[m].icon} size={20} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={T.bodyStrong}>{m === 'carteira' ? 'Carteira' : m === 'express' ? 'Express' : METHOD[m].t}</Txt>
              <Text style={[T.small, { color: short ? C.bad : sub }]}>{short ? `${methodSub(m, q)} · não chega` : methodSub(m, q)}</Text>
            </View>
            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: fg, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: C.accent }} /> : null}</View>
          </Press>
        );
      })}
    </View>
  );
}

/** Folha que sobe de baixo (modais do desenho: CG8·X, CP6·P…). */
export function Sheet({ open, onClose, children, dark }: { open: boolean; onClose?: () => void; children: React.ReactNode; dark?: boolean }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Fechar" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(29,28,26,.55)' }} />
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: dark ? C.ink : C.paper, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 18 + ins.bottom, gap: 12, maxHeight: '88%' }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, backgroundColor: dark ? C.dkLine : C.lineStrong }} />
          <ScrollView contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Contagem decrescente até `iso` (04:32, 29:12). */
export function useLeft(iso: string | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!iso) return null;
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  // Mais de 1 h: "3 h 05"; mais de 1 dia: "2 d 04 h"; senão mm:ss.
  if (s >= 86_400) return `${Math.floor(s / 86_400)} d ${String(Math.floor((s % 86_400) / 3600)).padStart(2, '0')} h`;
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Título das folhas de pagamento (.sh3): 20 px, maiúsculas espaçadas. */
function SheetTitle({ t }: { t: string }) {
  return <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 20, letterSpacing: 2.4, textTransform: 'uppercase', flexShrink: 1 }}>{t}</Txt>;
}
function CopyRow({ k, v, copy }: { k: string; v: string; copy?: string }) {
  const [done, setDone] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: C.sand }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Lab>{k}</Lab>
        <Text style={{ fontFamily: 'Outfit_300Light', fontSize: 20, letterSpacing: 0.8, color: C.ink, fontVariant: ['tabular-nums'] }}>{v}</Text>
      </View>
      <Press
        onPress={async () => {
          await Clipboard.setStringAsync(copy ?? v.replace(/\s/g, ''));
          haptic('select');
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
        style={{ borderWidth: 1, borderColor: C.ink, paddingHorizontal: 12, height: 32, justifyContent: 'center' }}
      >
        <Text style={T.mini}>{done ? 'Copiado' : 'Copiar'}</Text>
      </Press>
    </View>
  );
}

/** Uma linha da cronologia do Express: pedido enviado → aprovação → confirmação. */
function Stage({ t, s, state }: { t: string; s: string; state: 'ok' | 'wait' | 'next' }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 6 }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: state === 'ok' ? C.ok : state === 'wait' ? C.accent : C.line, alignItems: 'center', justifyContent: 'center' }}>
        {state === 'ok' ? <Icon name="check" size={13} color={C.paper} stroke={2.2} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={T.bodyStrong}>{t}</Txt>
        <Text style={[T.small, { color: C.muted }]}>{s}</Text>
      </View>
      <Text style={[T.tab, { color: state === 'ok' ? C.ok : state === 'wait' ? C.accent : C.faint }]}>{state === 'ok' ? 'OK' : state === 'wait' ? 'À espera' : 'Depois'}</Text>
    </View>
  );
}

/**
 * Fluxo completo de um pagamento numa folha: escolher o método (se não vier escolhido),
 * confirmar com a carteira, aprovar no Express ou pagar por referência, e o "Pago".
 * O servidor diz quando está pago; a app só pergunta.
 */
export function PayFlow({ open, target, titulo, method, onClose, onPaid, note }: { open: boolean; target: PayTarget | null; titulo: string; method?: PayMethod; onClose: () => void; onPaid?: (p: Payment) => void; note?: string }) {
  const { q, error: qErr, reload } = useQuote(open ? target : null);
  const [step, setStep] = useState<'escolher' | 'carteira' | 'express' | 'referencia' | 'pago' | 'recusado'>('escolher');
  const [m, setM] = useState<PayMethod>(method ?? 'carteira');
  const [p, setP] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const left = useLeft(p?.expira);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setP(null);
    if (method) go(method);
    else setStep('escolher');
    return () => {
      if (poll.current) clearInterval(poll.current);
    };
  }, [open]);

  const finish = (x: Payment) => {
    if (poll.current) clearInterval(poll.current);
    setP(x);
    if (x.estado === 'confirmado') {
      haptic('success');
      setStep('pago');
    } else if (x.estado === 'recusado' || x.estado === 'expirado') setStep('recusado');
  };
  const check = async (id: string) => {
    try {
      const x = await api<Payment>(`/pagamentos/${id}`);
      if (x.estado !== 'pendente') finish(x);
      else setP(x);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const start = async (mm: PayMethod) => {
    if (!target) return;
    setBusy(true);
    setErr(null);
    try {
      const x = await api<Payment>('/pagamentos', { method: 'POST', body: { para: target.para, alvo: target.alvo, metodo: mm, ...(target.extra ?? {}) } });
      setP(x);
      if (x.estado === 'confirmado') finish(x);
      else {
        // O Express e a referência confirmam no servidor: pergunta-se a cada 3 s.
        if (poll.current) clearInterval(poll.current);
        poll.current = setInterval(() => check(x.id), 3000);
      }
      return x;
    } catch (e) {
      setErr(e instanceof ApiError || e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const go = (mm: PayMethod) => {
    setM(mm);
    setErr(null);
    if (mm === 'carteira' || mm === 'caixa') setStep('carteira');
    else {
      setStep(mm);
      start(mm);
    }
  };
  const other = async () => {
    if (p?.estado === 'pendente') await api(`/pagamentos/${p.id}/cancelar`, { method: 'POST' }).catch(() => {});
    if (poll.current) clearInterval(poll.current);
    setP(null);
    setStep('escolher');
    reload();
  };
  const close = async () => {
    if (p?.estado === 'pendente' && step === 'express') await api(`/pagamentos/${p.id}/cancelar`, { method: 'POST' }).catch(() => {});
    if (poll.current) clearInterval(poll.current);
    onClose();
  };
  const amount = q?.montante ?? p?.montante ?? 0;
  const balance = m === 'caixa' ? (q?.caixa?.disponivel ?? 0) : (q?.carteira ?? 0);

  return (
    <Sheet open={open} onClose={close}>
      {qErr ? <Note tone="r">{qErr}</Note> : null}
      {step === 'escolher' ? (
        <>
          {/* .sh3 "Como pagas?" com o valor à direita; métodos em linhas (.r) com o ícone em areia. */}
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
              <Txt style={{ fontFamily: 'Outfit_400Regular', fontSize: 20, letterSpacing: 2.4, textTransform: 'uppercase' }}>Como pagas?</Txt>
              <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 20 }}>{q ? kz(amount) : '…'}</Txt>
            </View>
            <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 13, color: C.grey }}>{titulo}</Text>
          </View>
          <View>
            {(q?.metodos ?? []).map((mm) => (
              <Press key={mm} onPress={() => go(mm)} scaleTo={1} style={({ hovered }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.line, backgroundColor: hovered ? '#f4f1ea' : 'transparent' })}>
                <View style={{ width: 34, height: 34, backgroundColor: C.sand, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={METHOD[mm].icon} size={18} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ fontFamily: 'Outfit_500Medium', fontSize: 14 }}>{METHOD[mm].t}</Txt>
                  <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, color: C.muted }}>{methodSub(mm, q)}</Text>
                </View>
                <Icon name="chevron" size={18} />
              </Press>
            ))}
          </View>
          {q && !q.express.disponivel ? <Note tone="a">O Express e a referência ainda não estão disponíveis neste servidor. Paga com a carteira.</Note> : null}
          <Btn2 label="Cancelar" onPress={close} />
        </>
      ) : null}

      {step === 'carteira' ? (
        <>
          <SheetTitle t={m === 'caixa' ? 'Pagar com a caixa do grupo' : 'Pagar com a carteira'} />
          <Summary rows={[['Saldo', kz(balance)], ['Pagas', kz(amount)], ['Fica', kz(balance - amount)]]} />
          <P>{note ?? 'Fica cativo até ao fim. Se for anulado, volta para aqui sem taxa.'}</P>
          {balance < amount ? <Note tone="r">{`Faltam ${kz(amount - balance)}. ${m === 'caixa' ? 'Escolhe outro método.' : 'Carrega a carteira ou escolhe outro método.'}`}</Note> : null}
          {err ? <Note tone="r">{err}</Note> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Btn2 label={method ? 'Cancelar' : 'Voltar'} onPress={method ? close : () => setStep('escolher')} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label={busy ? 'A pagar…' : 'Confirmar'} disabled={busy || balance < amount} onPress={() => start(m)} />
            </View>
          </View>
        </>
      ) : null}

      {step === 'express' ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SheetTitle t="Aprova no Express" />
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 22, fontVariant: ['tabular-nums'] }}>{left ?? '…'}</Txt>
          </View>
          <P>{`Enviámos ${kz(amount)} para ${p?.telefone ?? q?.express.telefone ?? ''} · ${titulo}. Abre a app do banco e aprova.`}</P>
          <View>
            <Stage t="Pedido enviado" s="Agora" state={p ? 'ok' : 'wait'} />
            <Stage t="Aprovação no Express" s="Na app do banco" state={p ? 'wait' : 'next'} />
            <Stage t="Confirmação do servidor" s="Só então fica pago" state="next" />
          </View>
          <P>Se o Express recusar, mostramos o motivo aqui e pagas de outra forma sem sair desta tela.</P>
          {err ? <Note tone="r">{err}</Note> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Btn2 label="Cancelar" onPress={other} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label="Já aprovei" disabled={!p || busy} onPress={() => p && check(p.id)} />
            </View>
          </View>
        </>
      ) : null}

      {step === 'referencia' ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <SheetTitle t="Pagar por referência" />
            <Lab>{left ? `válida ${left}` : '…'}</Lab>
          </View>
          {p ? (
            <View style={{ gap: 4 }}>
              <CopyRow k="Entidade" v={(p.entidade ?? '').replace(/(\d{2})(\d{3})$/, '$1 $2')} copy={p.entidade ?? ''} />
              <CopyRow k="Referência" v={(p.referencia ?? '').replace(/(\d{3})(?=\d)/g, '$1 ')} copy={p.referencia ?? ''} />
              <CopyRow k="Montante" v={`${kz(p.montante).replace(' Kz', '')},00 Kz`} copy={`${p.montante},00`} />
            </View>
          ) : (
            <P>A gerar a referência…</P>
          )}
          <Text style={{ fontFamily: 'Outfit_400Regular', fontSize: 12, lineHeight: 17, color: C.grey }}>ATM Multicaixa ou banco online. Confirmamos em até 10 min e avisamos-te.</Text>
          {err ? <Note tone="r">{err}</Note> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Btn2 label="Outro método" onPress={other} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn label="Já paguei" disabled={!p} onPress={() => p && check(p.id)} />
            </View>
          </View>
          {p ? <Btn2 label="Partilhar" onPress={() => shareText(`Pagar ${kz(p.montante)} · ${titulo}\nEntidade ${p.entidade}\nReferência ${p.referencia}`)} /> : null}
        </>
      ) : null}

      {step === 'recusado' && p ? (
        <>
          <Lab color={C.bad}>Não foi pago</Lab>
          <Txt style={T.h3}>{kz(p.montante)}</Txt>
          <Note tone="r">{p.motivo ?? 'O banco recusou o pagamento.'}</Note>
          <Summary rows={[['Cobrado', '0 Kz · nada saiu da conta'], ['Tentativas', `${p.tentativasHoje} de ${p.maxTentativas} hoje`]]} />
          {q && q.carteira >= amount ? <P>{`A carteira tem ${kz(q.carteira)}.`}</P> : null}
          <Btn label="Pagar de outra forma" onPress={other} />
          <Btn2 label="Fechar" onPress={close} />
        </>
      ) : null}

      {step === 'pago' && p ? (
        <>
          <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={28} color={C.paper} stroke={2.2} />
            </View>
            <Lab>Pago</Lab>
            <Txt style={{ fontFamily: 'Outfit_300Light', fontSize: 34 }}>{kz(p.montante)}</Txt>
            {p.confirmadoEm ? <P>{`Confirmado pelo servidor às ${hhmm(p.confirmadoEm)}.`}</P> : null}
          </View>
          <Summary rows={[['Para', p.descricao], ['Método', methodLabel(p.metodo, q)], ['Referência', p.movimento ?? '—'], ['Factura', p.recibo ? `${p.recibo} · por SMS` : '—']]} />
          <Btn
            label="Continuar"
            onPress={() => {
              onClose();
              onPaid?.(p);
            }}
          />
        </>
      ) : null}
    </Sheet>
  );
}
