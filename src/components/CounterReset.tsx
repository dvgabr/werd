import { useRef, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/useTheme';
import { minTouch, radius, space } from '../theme';
import { Button } from './controls';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { T } from './Text';

export function CounterReset({ scope, disabled, onConfirm, style, overflow, onSettings, onNotice }: {
  scope: 'group' | 'phrase'; disabled: boolean; onConfirm: () => Promise<boolean>; style?: StyleProp<ViewStyle>;
  overflow?: boolean; onSettings?: () => void; onNotice?: (ok: boolean | null) => void;
}) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'ok' | 'failed' | null>(null);
  const locked = useRef(false);
  const action = useRef<(() => Promise<boolean>) | null>(null);
  const close = () => { if (!locked.current) setOpen(false); };
  const confirm = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try { const ok = Boolean(await action.current?.()); setNotice(ok ? 'ok' : 'failed'); onNotice?.(ok); }
    catch { setNotice('failed'); onNotice?.(false); }
    finally { locked.current = false; setBusy(false); setOpen(false); }
  };
  const prepare = () => {
    action.current = onConfirm;
    setNotice(null);
    onNotice?.(null);
    setOpen(true);
  };
  return <View style={style}>
    {overflow ? <Pressable onPress={() => { setMenu(true); setOpen(true); }} accessibilityRole="button"
      accessibilityLabel={t('ux.readerMenu')} style={{ minWidth: minTouch, minHeight: minTouch, borderRadius: radius.md,
        justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceAlt }}>
      <Icon name="more" size={20} color={colors.primary} />
    </Pressable> : <Button label={t('counterReset.title')} variant="secondary" icon="refresh" disabled={disabled || busy}
      onPress={() => { setMenu(false); prepare(); }} />}
    {!overflow && notice ? <T variant="small" accessibilityLiveRegion="polite" color={notice === 'ok' ? colors.success : colors.error}
      style={{ marginTop: space(2) }}>{t(notice === 'ok' ? 'counterReset.ok' : 'counterReset.failed')}</T> : null}
    <Sheet open={open} onClose={close} title={t(menu ? 'ux.readerMenu' : 'counterReset.title')}>
      <View style={{ gap: space(3) }}>
        {menu ? <>
          <Button label={t('adhkar.settings')} variant="secondary" icon="sliders" onPress={() => { close(); onSettings?.(); }} />
          <Button label={t('counterReset.title')} variant="ghost" icon="refresh" disabled={disabled} onPress={() => { setMenu(false); prepare(); }} />
        </> : <>
        <T color={colors.textMuted}>{t(`counterReset.${scope}`)}</T>
        <Button label={t('counterReset.title')} variant="danger" disabled={busy || disabled} onPress={confirm} />
        </>}
        <Button label={t('common.cancel')} variant="ghost" disabled={busy} onPress={close} />
      </View>
    </Sheet>
  </View>;
}
