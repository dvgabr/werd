import React, { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../../src/theme/useTheme';
import { useI18n } from '../../src/i18n';
import { T } from '../../src/components/Text';
import { Card, PageHeader, Screen, SectionHeader } from '../../src/components/layout';
import { Button } from '../../src/components/controls';
import { space } from '../../src/theme';
import { exportBackup } from '../../src/db/backup';
import { renderDataReport, summarizeData, type DataSummary } from '../../src/lib/data-export';
import { saveTextFile } from '../../src/lib/download';
import { dayKey } from '../../src/lib/format';
import { cloudProvider } from '../../src/cloud';
import { errorKeyFor } from '../../src/lib/errors';
import { secureSessionStore } from '../../src/auth/session';

/**
 * Privacy and your data (Stage 6 §6, §13). It answers three questions plainly:
 * what is stored, where it is stored, and how to get it out or delete it. Local
 * deletion and cloud deletion are separate actions with separate confirmations,
 * because they remove different things.
 */
export default function PrivacyScreen() {
  const { colors } = useTheme();
  const { t, lang } = useI18n();
  const router = useRouter();
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const backup = await exportBackup();
    setSummary(summarizeData(backup.tables as Record<string, Record<string, unknown>[]>, lang));
    const session = await secureSessionStore.load();
    setSignedIn(Boolean(session?.accessToken));
  }, [lang]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const exportSummary = async () => {
    if (!summary) return;
    try {
      await saveTextFile(`ward-data-${dayKey()}.txt`, renderDataReport(summary, lang));
      setMessage(t('privacy.exported'));
    } catch {
      setMessage(t('privacy.exportFailed'));
    }
  };

  const deleteCloud = () => {
    Alert.alert(t('privacy.deleteCloud'), t('privacy.deleteCloudBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('privacy.deleteCloudConfirm'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true);
            setMessage(null);
            try {
              await cloudProvider().store.deleteAll();
              setMessage(t('privacy.cloudDeleted'));
            } catch (e) {
              setMessage(t(errorKeyFor(e)));
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  };

  const configured = cloudProvider().id !== 'none';

  return (
    <Screen>
      <PageHeader title={t('privacy.title')} />
      <View style={{ paddingHorizontal: space(4), gap: space(4) }}>
        <Card style={{ gap: space(2) }}>
          <T variant="body" weight="semibold">
            {t('privacy.whereTitle')}
          </T>
          <T variant="small" color={colors.textMuted}>
            {signedIn ? t('privacy.whereCloud') : t('privacy.whereLocal')}
          </T>
          <T variant="small" color={colors.textMuted}>
            {t('privacy.noAnalytics')}
          </T>
        </Card>

        <View>
          <SectionHeader title={t('privacy.whatTitle')} />
          <Card style={{ gap: space(2) }}>
            {summary && summary.lines.length ? (
              <>
                {summary.lines.slice(0, 8).map((line) => (
                  <T key={line.table} variant="small" color={colors.textMuted}>
                    {`${line.label}: ${line.count}`}
                  </T>
                ))}
                <T variant="tiny" color={colors.textFaint}>
                  {summary.firstDate && summary.lastDate
                    ? t('privacy.span', { from: summary.firstDate, to: summary.lastDate })
                    : t('privacy.noDates')}
                </T>
              </>
            ) : (
              <T variant="small" color={colors.textMuted}>
                {t('privacy.empty')}
              </T>
            )}
            <Button label={t('privacy.export')} onPress={exportSummary} disabled={busy || !summary} />
          </Card>
        </View>

        <View>
          <SectionHeader title={t('privacy.deleteTitle')} />
          <Card style={{ gap: space(2) }}>
            <T variant="tiny" color={colors.textMuted}>
              {t('privacy.deleteNote')}
            </T>
            <Button
              label={t('privacy.deleteCloud')}
              variant="secondary"
              onPress={deleteCloud}
              disabled={busy || !configured || !signedIn}
            />
            <Button label={t('privacy.deleteLocal')} variant="secondary" onPress={() => router.push('/(tabs)/profile')} />
            <Button label={t('account.title')} variant="ghost" onPress={() => router.push('/settings/account')} />
          </Card>
        </View>

        {message ? (
          <T variant="small" color={colors.primary}>
            {message}
          </T>
        ) : null}

        <T variant="tiny" color={colors.textFaint}>
          {t('privacy.policyNote')}
        </T>
      </View>
    </Screen>
  );
}

