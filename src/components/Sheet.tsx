import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { minTouch, radius, space } from '../theme';
import { useTheme } from '../theme/useTheme';
import { T } from './Text';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const { rtl, t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={t('common.close')} accessibilityRole="button" />
        <View style={[styles.panel, { backgroundColor: colors.surface, paddingBottom: insets.bottom + space(4) }]}>
          <View style={[styles.grip, { backgroundColor: colors.borderStrong }]} />
          {title ? (
            <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', marginBottom: space(3), gap: space(3) }}>
              <T variant="title" weight="semibold" style={{ flex: 1 }}>
                {title}
              </T>
              <Pressable onPress={onClose} style={styles.close} accessibilityLabel={t('common.close')} accessibilityRole="button">
                <Icon name="close" size={18} color={colors.textFaint} />
              </Pressable>
            </View>
          ) : null}
          <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          {footer ? <View style={{ marginTop: space(4) }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  panel: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: space(5), paddingTop: space(3) },
  close: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  grip: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: space(4) },
});
