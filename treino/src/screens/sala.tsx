import React, { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Empty, Loading, Mini, Problem, Screen } from '../ui';
import { useRoom, type RoomKind } from '../lib/rooms';

/** Os avisos de salas apontam para /sala?id=…: aqui abre-se o ecrã certo de cada tipo. */
const ROUTE: Record<RoomKind, string> = {
  'corrida-grupo': '/corrida-grupo',
  'despique-vivo': '/despique-vivo',
  foge: '/foge',
  gvg: '/gvg',
  desafio: '/desafio/sala',
  evento: '/eventos',
  cobranca: '/pagar',
  proposta: '/acordo',
  'desafio-marca': '/marca',
  'sombra-dupla': '/sombra/desafio',
};

export function SalaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRoom(id);
  const room = q.data;
  const route = room && (room.tipo === 'desafio' && room.eu?.estado === 'convidado' ? '/desafio/convite' : ROUTE[room.tipo]);
  useEffect(() => {
    if (room && route) router.replace(`${route}?id=${encodeURIComponent(room.id)}` as any);
  }, [room?.id, route]);
  if (!id || q.error?.status === 404) {
    return (
      <Screen back eyebrow="MUNTU RUN" title="Sala indisponível">
        <Empty title="Não encontrámos esta sala" sub="O convite pode já não estar disponível." action={<Mini label="Ver desafios" href="/desafios/abertos" />} />
      </Screen>
    );
  }
  return <Screen back eyebrow="A abrir" title="Sala">{q.error ? <Problem error={q.error} onRetry={q.reload} /> : room&&!route?<Empty title="Sala não suportada" sub="Volta às corridas para escolher outra." action={<Mini label="Ver desafios" href="/desafios/abertos" />}/>:<Loading />}</Screen>;
}
