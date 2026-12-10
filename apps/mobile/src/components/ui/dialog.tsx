import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogState = { title: string; message?: string; buttons: DialogButton[] } | null;

let listener: ((s: DialogState) => void) | null = null;

/** Themed replacement for `Alert.alert` with the same signature. Needs <AppDialogHost /> mounted once. */
export function showAlert(title: string, message?: string, buttons?: DialogButton[]) {
  const b = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
  if (listener) listener({ title, message, buttons: b });
}

export function AppDialogHost() {
  const { colors } = useTheme();
  const [state, setState] = useState<DialogState>(null);
  useEffect(() => {
    listener = setState;
    return () => {
      listener = null;
    };
  }, []);
  if (!state) return null;
  const close = (b?: DialogButton) => {
    setState(null);
    b?.onPress?.();
  };
  const cancel = state.buttons.find((b) => b.style === 'cancel');
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Pressable onPress={() => close(cancel)} style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Pressable
          onPress={() => {}}
          accessibilityViewIsModal
          style={{ width: '100%', maxWidth: 360, borderRadius: 24, backgroundColor: colors.surface, padding: 20, gap: 8 }}>
          <Text size={17} weight="semibold">
            {state.title}
          </Text>
          {state.message ? (
            <Text size={14} color="muted" lineHeight={20}>
              {state.message}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            {state.buttons.map((b, i) => {
              const destructive = b.style === 'destructive';
              const secondary = b.style === 'cancel';
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => close(b)}
                  style={({ pressed }) => ({
                    paddingVertical: 10,
                    paddingHorizontal: 18,
                    borderRadius: 999,
                    backgroundColor: secondary ? colors.surface2 : destructive ? colors.danger : colors.accent,
                    opacity: pressed ? 0.85 : 1,
                  })}>
                  <Text size={14} weight="semibold" style={{ color: secondary ? colors.text : destructive ? '#fff' : colors.onAccent }}>
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
