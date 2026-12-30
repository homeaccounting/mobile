import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface Props {
  visible: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

export function Sheet({ visible, title, closeLabel, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        testID="sheet"
        className="flex-1 bg-white"
        // Android has no page sheets: the modal fills the screen, system bars included.
        style={{
          paddingTop: Platform.OS === 'android' ? insets.top : 0,
          paddingBottom: insets.bottom,
        }}
      >
        <View className="flex-row items-center justify-between px-6 pb-2 pt-6">
          <Text className="text-xl font-semibold">{title}</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text className="text-base text-blue-600">{closeLabel}</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}
