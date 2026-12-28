import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '../brand';
import { C, T } from '../theme';
import { haptic } from '../motion';
import { dur, km, pace } from '../lib/fmt';
import type { HomeRun } from '../lib/home-run';
import { dist } from '../lib/geo';

function Action({ label, icon, primary, onPress, disabled }: { label: string; icon?: IconName; primary?: boolean; onPress: () => void; disabled?: boolean }) {
  return <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={label} onPress={() => { haptic('select'); onPress(); }} style={({ pressed }) => [s.action, primary && s.primary, disabled && { opacity: .55 }, pressed && { opacity: .78 }]}>
    {icon && <Icon name={icon} size={18} color={primary ? C.ink : C.paper} />}
    <Text numberOfLines={1} adjustsFontSizeToFit style={[s.actionText, { color: primary ? C.ink : C.paper }]}>{label}</Text>
  </Pressable>;
}
function Readout({ value, label }: { value: string; label: string }) {
  return <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
    <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={s.metricLabel} numberOfLines={1}>{label}</Text>
  </View>;
}
export function RunPanel({ run, width }: { run: HomeRun; width: number }) {
  const [discardPrompt, setDiscardPrompt] = useState(false);
  const { tr, phase, mode } = run;
  useEffect(() => { if (phase !== 'confirm') setDiscardPrompt(false); }, [phase]);
  const toStart = mode === 'territorio' && tr.startPoint && tr.pos ? dist(tr.startPoint, tr.pos) : null;
  const warning = tr.error || run.result || (phase === 'ready' && tr.acc !== null && tr.acc > 25 ? 'GPS pouco preciso. Aguarda ao ar livre.' : phase === 'ready' && tr.acc === null ? 'A procurar sinal GPS.' : mode === 'territorio' && toStart !== null ? (tr.distM < 800 ? `Faltam ${Math.round(800 - tr.distM)} m para o mínimo` : toStart <= 50 ? 'Círculo fechado · podes guardar a corrida.' : `Fecha o círculo · ${Math.round(toStart)} m até ao início`) : tr.splits.length ? `Último km · ${dur(tr.splits[tr.splits.length - 1]!)}` : '');
  const size = Math.min(108, Math.max(73, width * .28));
  return <View testID="home-run-panel" style={s.panel}>
    <View style={s.distanceRow}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text testID="home-run-distance" style={[s.distance, { fontSize: size, lineHeight: size * 1.02 }]} adjustsFontSizeToFit numberOfLines={1}>{km(tr.distM)}</Text>
        <Text style={s.distanceLabel}>QUILÓMETROS</Text>
      </View>
      {phase === 'countdown' ? <View style={s.count}><Text style={s.countValue}>{run.count || 'JÁ'}</Text><Text style={s.metricLabel}>PARTIDA</Text></View> : <View style={s.stateMark}><View style={[s.stateDot, { backgroundColor: phase === 'running' ? C.accent : phase === 'paused' || phase === 'confirm' ? C.warnDk : C.dkMuted }]} /><Text style={s.stateLabel}>{phase === 'running' ? 'A GRAVAR' : phase === 'paused' || phase === 'confirm' ? 'EM PAUSA' : phase === 'saving' ? 'A GUARDAR' : phase === 'result' ? 'RESULTADO' : 'PRONTO'}</Text></View>}
    </View>
    <View style={s.metrics}>
      <Readout value={dur(tr.movingS)} label="TEMPO" />
      <Readout value={pace(tr.curPace ?? tr.avgPace)} label="RITMO /KM" />
      <Readout value={pace(tr.avgPace)} label="MÉDIA" />
    </View>
    {!!warning && <Text style={[s.hint, (tr.error || run.result) && { color: C.warnDk }]} numberOfLines={2}>{warning}</Text>}
    <View style={s.controls}>
      {phase === 'ready' ? <><Action label="Voltar" onPress={run.close} /><Action label={run.starting ? 'A ligar GPS' : 'Começar'} icon="play" primary onPress={run.begin} disabled={run.starting} /></> :
       phase === 'countdown' ? <><Action label="Cancelar partida" onPress={run.close} /><View style={s.countdownInfo}><Text style={s.hint}>A corrida começa aqui</Text></View></> :
       phase === 'running' || phase === 'paused' ? <><Action label={run.laps ? `Volta ${run.laps}` : 'Volta'} onPress={run.lap} /><Action label={phase === 'running' ? 'Pausar' : 'Retomar'} primary onPress={run.toggle} /><Action label="Terminar" onPress={run.askFinish} /></> :
       phase === 'confirm' ? (discardPrompt ? <><Action label="Voltar" onPress={() => setDiscardPrompt(false)} /><Action label="Descartar corrida" onPress={run.discard} primary /></> : <><Action label="Voltar" onPress={run.cancelFinish} /><Action label="Guardar" primary onPress={run.finish} /><Action label="Descartar" onPress={() => setDiscardPrompt(true)} /></>) :
       phase === 'saving' ? <View style={s.countdownInfo}><ActivityIndicator color={C.accent} /><Text style={s.hint}>A guardar a corrida…</Text></View> :
       phase === 'result' ? (run.retry ? <Action label="Tentar guardar novamente" primary onPress={run.retrySave} /> : <Action label="Voltar ao início" primary onPress={run.close} />) : null}
    </View>
  </View>;
}
const s = StyleSheet.create({
  panel: { flex: 1, paddingHorizontal: 18, paddingTop: 15, paddingBottom: 13, gap: 11, justifyContent: 'space-between' },
  distanceRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  distance: { fontFamily: 'Outfit_300Light', fontVariant: ['tabular-nums'], color: C.paper, letterSpacing: -3 },
  distanceLabel: { ...T.lab, color: C.dkMuted, letterSpacing: 1.8 },
  stateMark: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingTop: 10 },
  stateDot: { width: 7, height: 7, borderRadius: 4 },
  stateLabel: { ...T.tab, color: C.dkMuted, letterSpacing: .6 },
  metrics: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.dkLine, paddingTop: 11, gap: 11 },
  value: { fontFamily: 'Outfit_300Light', fontSize: 26, lineHeight: 30, color: C.paper, fontVariant: ['tabular-nums'] },
  metricLabel: { ...T.tab, color: C.dkMuted, letterSpacing: .95 },
  hint: { ...T.small, color: C.dkMuted, lineHeight: 15 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: C.dk2, borderRadius: 24, minHeight: 48, paddingHorizontal: 7, gap: 4 },
  primary: { backgroundColor: C.accent, flex: 1.45 },
  actionText: { ...T.bodyStrong, color: C.paper, fontSize: 14 },
  count: { width: 54, height: 66, justifyContent: 'center', alignItems: 'center', borderRadius: 19, backgroundColor: C.dk2 },
  countValue: { fontFamily: 'Outfit_300Light', color: C.accent, fontSize: 34, lineHeight: 40 },
  countdownInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
