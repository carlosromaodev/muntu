import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, F, T } from './theme';
import { Icon, Logo } from './brand';

// Ilustrações geradas para o MUNTU RUN. O Metro escolhe a densidade local.
// O cartão 2 usa o mapa da aplicação, sem aceder à posição do dispositivo.
const marginal = {
  source: require('../assets/run-marginal.jpg'),
  label: 'Uma corredora na Marginal de Luanda, com a baía ao fundo.',
};
const despique = {
  source: require('../assets/run-despique.jpg'),
  label: 'Dois corredores lado a lado junto às falésias do Miradouro da Lua.',
};
const grupo = {
  source: require('../assets/run-grupo.jpg'),
  label: 'Quatro amigos correm à beira-mar na Ilha de Luanda.',
};

export function RunScene({ index, height }: { index: number; height: number }) {
  const scene = index === 0 ? marginal : index === 1 ? despique : grupo;
  return (
    <Image
      source={scene.source}
      style={{ width: '100%', height, backgroundColor: '#ebe6d6' }}
      resizeMode="cover"
      accessible
      accessibilityLabel={scene.label}
      fadeDuration={0}
    />
  );
}

// Os números são exemplos editoriais. Nenhuma actividade é criada ou consultada.
const previews = [
  ['Marginal de Luanda', '5 quilómetros em 27 minutos e 30 segundos. Ritmo médio de 5 minutos e 30 segundos por quilómetro.'],
  ['Classificação · 5 km', 'Primeiro lugar em 24 minutos e 48 segundos. Segundo lugar a 14 segundos.'],
  ['Talatona · Luanda', 'Território com cerca de 0,13 quilómetros quadrados, num percurso fechado de 1,40 quilómetros.'],
  ['Estafeta · 4 corredores', 'A equipa completou 32 de 40 quilómetros. Faltam 8 quilómetros.'],
] as const;

function RouteTrace({ light = false }: { light?: boolean }) {
  return (
    <Svg width={78} height={44} viewBox="0 0 90 50" accessible={false}>
      <Path d="M6 38L17 31L14 24L30 13L47 19L57 10L70 6L84 17L77 30L53 42L42 33L32 36L19 42"
        stroke={light ? C.earth : C.warnDk} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round" fill="none" />
      <Circle cx={6} cy={38} r={4} fill={light ? C.earth : C.paper} />
      <Circle cx={19} cy={42} r={4} fill={light ? C.paper : C.ink} stroke={light ? C.earth : C.warnDk} strokeWidth={2} />
    </Svg>
  );
}

// Peça editorial que simula o resultado de uma corrida partilhado numa story.
// Todos os valores, a hora e a linha do percurso são de demonstração.
export function RunSharePreview({ height, compact = false }: { height: number; compact?: boolean }) {
  return (
    <View style={{ backgroundColor: C.ink, borderRadius: 19, overflow: 'hidden' }} accessible
      accessibilityLabel="Selfie de uma corredora com roupa desportiva após uma corrida, na Marginal de Luanda. Resultados ilustrativos. 5 quilómetros, tempo 27 minutos e 30 segundos, ritmo 5:30 por quilómetro, início 06:15, fim 06:42:30. Percurso ilustrativo, MUNTU RUN.">
      <View style={{ position: 'relative' }}>
        <Image source={require('../assets/run-selfie.jpg')} resizeMode="cover" fadeDuration={0}
          style={{ width: '100%', height, backgroundColor: C.sand }} accessible={false} />
        <View style={{ position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 5,
          paddingHorizontal: 10, paddingVertical: 6, backgroundColor: C.ink, borderRadius: 20 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.okDk }} />
          <Text style={[T.mini, { color: C.paper, letterSpacing: .8 }]}>{compact ? 'Concluída' : 'Corrida concluída'}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: compact ? 12 : 15, paddingVertical: compact ? 7 : 11, gap: compact ? 5 : 9 }}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={[T.mini, { color: C.warnDk, letterSpacing: .8 }]}>MARGINAL · LUANDA</Text>
            <Text style={{ fontFamily: F[500], fontSize: compact ? 29 : 34, color: C.paper, includeFontPadding: false }}>
              5,00<Text style={{ fontSize: 16, color: C.dkMuted }}> km</Text>
            </Text>
          </View>
          <Svg width={compact ? 93 : 116} height={compact ? 53 : 81} viewBox="0 0 116 81" accessible={false}>
            <Path d="M15 62L27 55L33 44L48 45L55 34L64 37L78 26L96 18L103 30L87 45L78 56L61 59L47 69L31 61"
              stroke={C.accent} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Circle cx={15} cy={62} r={5} fill={C.paper} stroke={C.ink} strokeWidth={1.5} />
            <Circle cx={31} cy={61} r={5} fill={C.ink} stroke={C.paper} strokeWidth={2.3} />
          </Svg>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderTopWidth: 1, borderTopColor: C.dkLine, paddingTop: compact ? 5 : 10 }}>
          {([['27:30','Tempo'],['5:30','Ritmo /km']] as const).map(([value,label]) => (
            <View key={label} style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F[600], color: C.paper, fontSize: 16, includeFontPadding: false }}>{value}</Text>
              <Text style={[T.small, { color: C.dkMuted, fontSize: 10 }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.row, { gap: 8, paddingTop: 1 }]}>
          <Text style={[T.small,{color:C.dkMuted}]}>Início <Text style={{color:C.paper,fontFamily:F[500]}}>06:15:00</Text></Text>
          <Text style={[T.small,{color:C.dkMuted}]}>Fim <Text style={{color:C.paper,fontFamily:F[500]}}>06:42:30</Text></Text>
        </View>
        <View style={[styles.row,{ borderTopWidth: 1, borderTopColor: C.dkLine, paddingTop: compact ? 5 : 8 }]}>
          <Logo color={C.paper} size={12} />
          <Text style={[T.mini,{ color: C.dkMuted, letterSpacing: .5 }]}>Exemplo · GPS</Text>
        </View>
      </View>
      <View style={{ backgroundColor: C.dk2, borderTopWidth: 1, borderTopColor: C.dkLine, paddingHorizontal: 13, paddingVertical: compact ? 6 : 10, flexDirection: 'row', gap: 8 }} pointerEvents="none" accessibilityLabel="Prévia dos controlos de partilha após a corrida">
        <View style={{ width: 43, minHeight: compact ? 35 : 39, alignItems:'center', justifyContent:'center', borderWidth: 1, borderColor: C.dkLine, borderRadius: 21 }}>
          <Icon name="download" size={17} color={C.paper} />
        </View>
        <View style={{ flex: 1, minHeight: compact ? 35 : 39, borderRadius: 21, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center', flexDirection:'row', gap: 8 }}>
          <Icon name="share" size={17} color={C.ink} />
          <Text style={[T.bodyStrong,{color:C.ink}]}>Partilhar foto</Text>
        </View>
      </View>
    </View>
  );
}

function RacePreview() {
  return (
    <View style={{ gap: 6 }}>
      {['24:48', '25:02'].map((time, i) => (
        <View key={time} style={styles.row}>
          <Text style={[T.bodyStrong, { color: i ? C.sand : C.warnDk }]}>{i ? '2.º' : '1.º'}</Text>
          <Text style={[T.bodyStrong, { color: C.paper, flex: 1 }]}>{i ? 'Rival' : 'Tu'}</Text>
          <Text style={styles.muted}>{i ? '+14 s' : 'Meta'}</Text>
          <Text style={[T.value, { color: C.paper, fontVariant: ['tabular-nums'] }]}>{time}</Text>
        </View>
      ))}
    </View>
  );
}

export function RunPreview({ index }: { index: number }) {
  const [label, summary] = previews[index]!;
  const light = index !== 1;
  const fg = light ? C.ink : C.paper;
  const labelColor = light ? C.grey : C.sand;
  const secondary = { ...styles.muted, color: light ? C.grey : C.dkMuted };
  const metric = { ...styles.metric, color: fg };
  const unit = { ...styles.unit, color: labelColor };
  return (
    <View style={[styles.preview, { backgroundColor: light ? C.paper : C.ink, borderRadius: index === 0 ? 13 : 0 }]}
      accessible accessibilityLabel={'Exemplo. ' + label + '. ' + summary}>
      <View style={styles.row}>
        <Text style={[T.small, { color: labelColor, flex: 1 }]}>{label}</Text>
        <Text style={[T.mini, { color: light ? C.earth : C.warnDk }]}>Exemplo</Text>
      </View>
      {index === 0 ? (
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={metric}>5,00 <Text style={unit}>km</Text></Text>
            <Text style={secondary}>27:30  ·  5:30 min/km</Text>
          </View>
          <RouteTrace light />
        </View>
      ) : index === 1 ? <RacePreview /> : index === 2 ? (
        <View style={styles.row}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={metric}>0,13 <Text style={unit}>km²</Text></Text>
            <Text style={secondary}>Área delimitada</Text>
          </View>
          <View style={{ width: 1, height: 34, backgroundColor: C.lineStrong }} />
          <View style={{ flex: 1, gap: 2, alignItems: 'flex-end' }}>
            <Text style={metric}>1,40 <Text style={unit}>km</Text></Text>
            <Text style={secondary}>Volta completa</Text>
          </View>
        </View>
      ) : (
        <View style={{ gap: 9 }}>
          <View style={styles.row}>
            <Text style={[metric, { flex: 1 }]}>32 <Text style={unit}>de 40 km</Text></Text>
            <Text style={[T.value, { color: C.earth }]}>80%</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: C.sand }}>
            <View style={{ width: '80%', height: 8, borderRadius: 4, backgroundColor: C.earth }} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { minHeight: 106, paddingHorizontal: 16, paddingVertical: 14, gap: 10, backgroundColor: C.ink },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between' },
  metric: { fontFamily: F[400], color: C.paper, fontSize: 25, fontVariant: ['tabular-nums'], includeFontPadding: false },
  unit: { fontFamily: F[400], fontSize: 15, color: C.sand },
  muted: { ...T.small, color: C.dkMuted },
});
