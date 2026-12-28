import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MuntuLogo } from '../../brand/Logo';
import { GOALS, TRY_KINDS, VISIT_ST, VISITS, VisitSt } from '../../data/tecnico';
import { haptic } from '../../lib/haptics';
import { onlyDigits, phone } from '../../lib/format';
import { C, GUTTER, type } from '../../theme/tokens';
import { M, Avatar, Badge, Button, Chip, Field, Note, Press, Reveal, Row, Segmented, Txt, useToast } from '../../ui';
import { BackLink, Footer, Page, Section, Steps, TabScreen } from '../Layout';

const DAYS = [
  ['Seg', '3'],
  ['Ter', '4'],
  ['Qua', '5'],
  ['Qui', '6'],
  ['Sex', '7'],
];
const SLOTS = { manha: ['07:00', '08:00', '09:00'], almoco: ['12:00', '13:00'], tarde: ['15:00', '16:00', '17:00'], noite: ['18:00', '19:00', '20:00'] } as const;
type Slot = keyof typeof SLOTS;

function Radio({ on }: { on: boolean }) {
  return <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink }} /> : null}</View>;
}

/** mv1–mv3 · Experimentar o ginásio: objectivo, marcação e confirmação. */
export function Experimentar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState(GOALS[1]!);
  const [fil, setFil] = useState<'talatona' | 'kilamba'>('talatona');
  const [slot, setSlot] = useState<Slot>('noite');
  const [kind, setKind] = useState<(typeof TRY_KINDS)[number]['v']>('aula');
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState('19:00');
  const [nome, setNome] = useState('');
  const [tel, setTel] = useState('');
  const [err, setErr] = useState('');
  const k = TRY_KINDS.find((x) => x.v === kind)!;
  const full = slot === 'noite' && hour === '18:00';
  const titles = ['Experimentar', 'Marcar', 'Marcado'];
  const go = () => {
    if (step === 1) return setStep(2);
    if (step === 2) {
      if (full) return (haptic('error'), setErr('18:00 está esgotada. Escolhe outra hora.'));
      if (nome.trim().split(/\s+/).length < 2) return (haptic('error'), setErr('Indica o nome e o apelido.'));
      if (onlyDigits(tel).length !== 9) return (haptic('error'), setErr('O telemóvel tem 9 dígitos.'));
      haptic('success');
      return setStep(3);
    }
    router.replace('/');
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={{ borderBottomWidth: 1, borderBottomColor: C.line, paddingTop: insets.top + 12, paddingHorizontal: GUTTER, paddingBottom: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <BackLink label={step === 1 ? 'Entrar' : 'Voltar'} onPress={step > 1 && step < 3 ? () => setStep(step - 1) : undefined} />
          <MuntuLogo size={18} />
        </View>
        <Steps total={3} current={step} />
        <Txt v="eyebrow" c={C.muted}>
          Passo {step} de 3{step === 2 ? ` · ${fil === 'talatona' ? 'Talatona' : 'Kilamba'}` : ''}
        </Txt>
        <Txt accessibilityRole="header" style={type(28, 400, 0.18, true)}>
          {titles[step - 1]}
        </Txt>
      </View>
      <Page
        footer={
          step === 3 ? (
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: GUTTER, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 4, borderTopWidth: 1, borderTopColor: C.line }}>
              <Button label="Remarcar" kind="outline" size="lg" onPress={() => setStep(2)} />
              <Button label="Adicionar ao calendário" size="lg" style={{ flex: 1 }} onPress={() => (toast('Adicionado ao calendário'), router.replace('/'))} />
            </View>
          ) : (
            <Footer label={step === 1 ? 'Continuar' : 'Confirmar marcação'} onPress={go} />
          )
        }
      >
        <Animated.View key={step} entering={M.enter()}>
          {step === 1 ? (
            <>
              <Section first>
                <Txt v="small" c={C.grey}>
                  Diz-nos o que procuras e marcamos uma visita, uma aula ou uma avaliação.
                </Txt>
              </Section>
              <Section title="Objectivo">
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {GOALS.map((g) => (
                    <Chip key={g} label={g} on={goal === g} onPress={() => setGoal(g)} />
                  ))}
                </View>
              </Section>
              <Section title="Unidade">
                {(
                  [
                    ['talatona', 'Talatona', 'A 2,1 km · aberto até 23:00'],
                    ['kilamba', 'Kilamba', 'A 9,4 km'],
                  ] as const
                ).map(([v, l, d]) => (
                  <Press key={v} feedback="select" scaleTo={0.99} onPress={() => setFil(v)} accessibilityRole="radio" accessibilityState={{ selected: fil === v }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 8, borderWidth: fil === v ? 2 : 1, borderColor: fil === v ? C.ink : C.line }}>
                    <Radio on={fil === v} />
                    <View style={{ flex: 1 }}>
                      <Txt v="bodyStrong">{l}</Txt>
                      <Txt v="small" c={C.muted}>
                        {d}
                      </Txt>
                    </View>
                  </Press>
                ))}
              </Section>
              <Section title="Horário preferido">
                <Segmented
                  value={slot}
                  onChange={(v) => (setSlot(v), setHour(SLOTS[v][1] ?? SLOTS[v][0]))}
                  options={[
                    { v: 'manha', l: 'Manhã' },
                    { v: 'almoco', l: 'Almoço' },
                    { v: 'tarde', l: 'Tarde' },
                    { v: 'noite', l: 'Noite' },
                  ]}
                />
              </Section>
            </>
          ) : step === 2 ? (
            <>
              <Section first>
                {TRY_KINDS.map((t) => (
                  <Press key={t.v} feedback="select" scaleTo={0.99} onPress={() => setKind(t.v)} accessibilityRole="radio" accessibilityState={{ selected: kind === t.v }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 8, borderWidth: kind === t.v ? 2 : 1, borderColor: kind === t.v ? C.ink : C.line }}>
                    <Radio on={kind === t.v} />
                    <View style={{ flex: 1 }}>
                      <Txt v="bodyStrong">{t.l}</Txt>
                      <Txt v="small" c={C.muted}>
                        {t.d}
                      </Txt>
                    </View>
                  </Press>
                ))}
              </Section>
              <Section title="Dia">
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {DAYS.map(([w, n], i) => (
                    <Press key={w} feedback="select" onPress={() => setDay(i)} accessibilityState={{ selected: i === day }} style={{ flex: 1, paddingVertical: 8, alignItems: 'center', backgroundColor: i === day ? C.ink : C.sand }}>
                      <Txt style={[type(9, 600, 0.1, true), { color: i === day ? C.paper : C.ink }]}>{w}</Txt>
                      <Txt style={[type(18, 300), { color: i === day ? C.paper : C.ink }]}>{n}</Txt>
                    </Press>
                  ))}
                </View>
              </Section>
              <Section title={`Hora · ${slot === 'manha' ? 'manhã' : slot === 'almoco' ? 'almoço' : slot}`}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {SLOTS[slot].map((h) => {
                    const sold = slot === 'noite' && h === '18:00';
                    return <Chip key={h} label={h} on={hour === h} onPress={() => (setHour(h), setErr(''))} style={{ flex: 1, opacity: sold ? 0.45 : 1 }} />;
                  })}
                </View>
                {slot === 'noite' ? (
                  <Txt v="tiny" c={C.muted} style={{ paddingTop: 8 }}>
                    18:00 esgotada · 4 vagas às 19:00
                  </Txt>
                ) : null}
              </Section>
              <Section>
                <View style={{ gap: 18 }}>
                  <Field label="Nome" value={nome} onChangeText={(v) => (setNome(v), setErr(''))} placeholder="Ex. Bruno Lopes" autoCapitalize="words" />
                  <Field label="Telefone" prefix="+244" value={tel} onChangeText={(v) => (setTel(phone(v)), setErr(''))} keyboardType="phone-pad" />
                  {err ? <Note tone="bad" text={err} /> : null}
                </View>
              </Section>
            </>
          ) : (
            <>
              <Section first>
                <Note tone="ok" text="Confirmação enviada por SMS" />
                <View style={{ backgroundColor: C.ink, padding: 18, gap: 6, marginTop: 14 }}>
                  <Txt style={[type(9, 600, 0.22, true), { color: C.accent }]}>{k.l}</Txt>
                  <Txt style={[type(26, 300), { color: C.paper }]}>
                    {DAYS[day]![0]} {DAYS[day]![1]} Nov
                  </Txt>
                  <Txt style={[type(15, 500), { color: C.paper }]}>
                    {hour} · {kind === 'aula' ? 'Funcional' : kind === 'aval' ? 'Avaliação com PT' : 'Visita guiada'}
                  </Txt>
                  <Txt style={[type(12, 400), { color: C.sand }]}>Mwangolé Fit {fil === 'talatona' ? 'Talatona · Rua do Talatona, 12' : 'Kilamba · Bloco Q'}</Txt>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 14, backgroundColor: C.sand }}>
                  <Txt v="small">Código de entrada</Txt>
                  <Txt style={type(16, 500, 0.12)}>TX-4821</Txt>
                </View>
              </Section>
              <Section title="Leva contigo">
                <Row first>
                  <Txt v="body">Roupa de treino e garrafa de água</Txt>
                </Row>
                <Row>
                  <View>
                    <Txt v="body">Documento de identificação</Txt>
                    <Txt v="small" c={C.muted}>
                      Para registar a visita na recepção
                    </Txt>
                  </View>
                </Row>
              </Section>
            </>
          )}
        </Animated.View>
      </Page>
    </View>
  );
}

const NEXT_ST: Partial<Record<VisitSt, VisitSt>> = { 'por-confirmar': 'confirmada', confirmada: 'chegou', lembrete: 'chegou', dt: 'chegou' };

/** mv4 · Recepção · visitas e experiências marcadas. */
export function Visitas() {
  const router = useRouter();
  const toast = useToast();
  const [when, setWhen] = useState<'hoje' | 'amanha' | 'semana'>('hoje');
  const [st, setSt] = useState<Record<string, VisitSt>>({});
  return (
    <TabScreen role="rececao" eyebrow="Recepção · Talatona · 5 hoje" title="Visitas" footer={<Footer label="Nova inscrição" kind="solid" onPress={() => router.push('/rececao/inscrever')} />}>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 14 }}>
        <Segmented
          value={when}
          onChange={setWhen}
          options={[
            { v: 'hoje', l: 'Hoje', n: 5 },
            { v: 'amanha', l: 'Amanhã', n: 3 },
            { v: 'semana', l: 'Semana', n: 14 },
          ]}
        />
      </View>
      <Section first>
        {(when === 'hoje' ? VISITS : VISITS.slice(0, 3)).map((v, i) => {
          const s = st[v.id] ?? v.st;
          const nx = NEXT_ST[s];
          return (
            <Reveal key={v.id} i={i}>
              <Row first={i === 0}>
                <Txt tabular style={[type(15, 300), { width: 48 }]}>
                  {v.h}
                </Txt>
                <Avatar initials={v.i} size={32} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyStrong">{v.n}</Txt>
                  <Txt v="tiny" c={C.muted}>
                    {v.k} · {v.goal}
                  </Txt>
                </View>
                <Press feedback="select" disabled={!nx} onPress={() => nx && (setSt((x) => ({ ...x, [v.id]: nx })), haptic('success'), toast(nx === 'chegou' ? `${v.n.split(' ')[0]} fez check-in` : 'Visita confirmada'))}>
                  <Badge label={VISIT_ST[s].l} tone={VISIT_ST[s].tone} />
                </Press>
              </Row>
            </Reveal>
          );
        })}
      </Section>
      <Section>
        <Note text="Depois da visita marca o resultado: inscreveu-se, vai pensar ou não tem interesse. Quem vai pensar recebe um lembrete em 3 dias." />
      </Section>
    </TabScreen>
  );
}
