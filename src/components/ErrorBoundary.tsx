import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { T } from './Text';
import { space } from '../theme';
import { useStore } from '../store';

type Props = { children: React.ReactNode };
type State = { message: string | null; stack: string | null };

/**
 * Catches a render error anywhere below the root layout and shows it on screen
 * instead of leaving a blank crash, so a device build can be diagnosed from a
 * screenshot. The same text goes to the console.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { message: null, stack: null };

  static getDerivedStateFromError(error: unknown): State {
    const err = error instanceof Error ? error : new Error(String(error));
    return { message: err.message || String(error), stack: err.stack ?? null };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    const err = error instanceof Error ? error : new Error(String(error));
     
    // Only the message: a stack can carry screen data, and logs leave the device.
    console.error('[ward] render error:', err.message);
  }

  render() {
    const { message, stack } = this.state;
    const lang = useStore.getState().settings.lang;
    if (!message) return this.props.children;
    return (
      <View style={styles.wrap}>
        <ScrollView contentContainerStyle={styles.body}>
          <T variant="h2" weight="semibold" color="#B3261E">
            {lang === 'ar' ? 'حصل خطأ في الشاشة' : 'Something went wrong on this screen'}
          </T>
          <T variant="tiny" color="#6A6A6A">
            {lang === 'ar' ? 'التفاصيل دي بتساعد في الإصلاح.' : 'These details help fix it.'}
          </T>
          <T variant="small" color="#3A3A3A" style={styles.line}>
            {message}
          </T>
          {stack ? (
            <T variant="tiny" color="#6A6A6A" style={styles.stack}>
              {stack}
            </T>
          ) : null}
        </ScrollView>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#FFF7F5' },
  body: { padding: space(5), gap: space(2) },
  line: { marginTop: space(2) },
  stack: { marginTop: space(2), lineHeight: 18 },
});
