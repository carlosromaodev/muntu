import React from 'react';
import { Platform, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import type { Role } from '../data/mobile';
import { useMuntu } from '../store/useMuntu';
import { C, type } from '../theme/tokens';
import { Icon, Press, Txt } from '../ui';
import { reload, useInbox } from './noticeFeed';
import { team } from './notices';

export function NoticeBell({ role, color = C.ink, bg = C.paper }: { role?: Role; color?: string; bg?: string }) {
  const active = useMuntu(s => s.role);
  if (Platform.OS === 'web' || !role || role !== active) return null;
  return <Bell role={role} color={color} bg={bg} />;
}

function Bell({ role, color, bg }: { role: Role; color: string; bg: string }) {
  const router = useRouter();
  const path = usePathname();
  const { count, error } = useInbox(role);
  const label = count ? (count === 1 ? '1 aviso por ler' : count + ' avisos por ler') : '';
  const target = team.includes(role) && !path.startsWith('/receber-turno') ? '/' + role + '/avisos' : '/notificacoes';
  return (
    <Press accessibilityLabel={['Notificações', label || (error ? 'Sem ligação' : '')].filter(Boolean).join(', ')}
      accessibilityHint={path === target ? "Actualizar avisos" : "Abrir a central de notificações"}
      onPress={() => { if (path === target) void reload(); else router.navigate(target as any); }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="Avisos" size={23} color={color} />
      {count > 0 ? (
        <View style={{ position: 'absolute', right: 0, top: 0, borderRadius: 11, paddingHorizontal: 3,
          borderWidth: 2, borderColor: bg, minWidth: 20, height: 20, backgroundColor: C.accentDeep,
          alignItems: 'center', justifyContent: 'center' }}>
          <Txt allowFontScaling={false} style={[type(10, 600), { color: C.paper }]}>{count > 99 ? '99+' : count}</Txt>
        </View>
      ) : null}
    </Press>
  );
}
