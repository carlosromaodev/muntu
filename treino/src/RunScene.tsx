import React from 'react';
import { Image } from 'react-native';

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
