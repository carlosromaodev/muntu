import React from 'react';
import { Image, ImageSourcePropType } from 'react-native';

// Caminhos estáticos para o Metro incluir as imagens no pacote sem rede.
const pictures: Record<string, ImageSourcePropType> = {
  agua: require('./products/agua.png'),
  iso: require('./products/iso.png'),
  barra: require('./products/barra.png'),
  whey: require('./products/whey.png'),
  creatina: require('./products/creatina.png'),
  massa: require('./products/massa.png'),
  cinto: require('./products/cinto.png'),
  luvas: require('./products/luvas.png'),
  faixas: require('./products/faixas.png'),
  garrafa: require('./products/garrafa.png'),
  toalha: require('./products/toalha.png'),
};

export function ProductPicture({ id, size = 48 }: { id: string; size?: number }) {
  const source = pictures[id];
  if (!source) return null;
  // O nome já é lido no cartão ou na linha ao lado da imagem.
  return (
    <Image
      source={source}
      accessible={false}
      importantForAccessibility="no"
      resizeMode="contain"
      fadeDuration={0}
      style={{ width: '100%', maxWidth: size, height: size, alignSelf: 'center', flexShrink: 0 }}
    />
  );
}
