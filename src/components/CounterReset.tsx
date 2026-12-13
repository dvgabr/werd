import { useRef, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/useTheme';
import { space } from '../theme';
import { Button } from './controls';
import { Sheet } from './Sheet';
import { T } from './Text';

export function CounterReset({ scope, disabled, onConfirm, style }: {
  scope: 'group' | 'phrase'; disabled: boolean; onConfirm: () => Promise<boolean>; style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'ok' | 'failed' | null>(null);
  const locked = useRef(false);
  const action = useRef<(() => Promise<boolean>) | null>(null);
  const close = () => { if (!locked.current) setOpen(false); };
  const confirm = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try { setNotice(await action.current?.() ? 'ok' : 'failed'); }
    catch { setNotice('failed'); }
    finally { locked.current = false; setBusy(false); setOpen(false); }
  };
  return <View style={style}>
    <Button label={t('counterReset.title')} variant="ghost" icon="refresh" disabled={disabled || busy}
      onPress={() => { action.current = onConfirm; setNotice(null); setOpen(true); }} />
    {notice ? <T variant="small" accessibilityLiveRegion="polite" color={notice === 'ok' ? colors.success : colors.error}
      style={{ marginTop: space(2) }}>{t(notice === 'ok' ? 'counterReset.ok' : 'counterReset.failed')}</T> : null}
    <Sheet open={open} onClose={close} title={t('counterReset.title')}>
      <View style={{ gap: space(3) }}>
        <T color={colors.textMuted}>{t(`counterReset.${scope}`)}</T>
        <Button label={t('counterReset.title')} variant="danger" disabled={busy || disabled} onPress={confirm} />
        <Button label={t('common.cancel')} variant="ghost" disabled={busy} onPress={close} />
      </View>
    </Sheet>
  </View>;
}
