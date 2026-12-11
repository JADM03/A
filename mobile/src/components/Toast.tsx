import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNetwork } from '../net/NetworkProvider';

export const TOAST_MS = 4000;

export interface ToastAction { label: string; onPress(): void }

interface ToastApi { show(message: string, action?: ToastAction): void; setOffset(px: number): void }

interface Shown { id: number; message: string; action?: ToastAction }

const ToastContext = createContext<ToastApi | null>(null);

/** One toast at a time: a new one replaces the current one; each lasts TOAST_MS. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { offline } = useNetwork();
  const [toast, setToast] = useState<Shown | null>(null);
  const [offset, setOffset] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  const clear = useCallback(() => {
    if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
  }, []);
  const hide = useCallback(() => { clear(); setToast(null); }, [clear]);
  const show = useCallback((message: string, action?: ToastAction) => {
    clear();
    seq.current += 1;
    setToast({ id: seq.current, message, action });
    timer.current = setTimeout(() => { timer.current = null; setToast(null); }, TOAST_MS);
  }, [clear]);
  useEffect(() => clear, [clear]);

  const api = useMemo<ToastApi>(() => ({ show, setOffset }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast && !offline && (
        <View testID="toast-wrap" style={[styles.wrap, { bottom: insets.bottom + 16 + offset }]}>
          <View key={toast.id} style={styles.toast} accessibilityLiveRegion="polite">
            <Text style={styles.message}>{toast.message}</Text>
            {toast.action && (
              <Pressable
                onPress={() => { const a = toast.action!; hide(); a.onPress(); }}
                accessibilityRole="button"
                hitSlop={8}
              >
                <Text style={styles.action}>{toast.action.label}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/** Raises the toast by `px` while the calling screen is mounted (0 puts it back), so it never covers the screen's controls. */
export function useToastOffset(px: number): void {
  const { setOffset } = useToast();
  useEffect(() => {
    setOffset(px);
    return () => setOffset(0);
  }, [px, setOffset]);
}

const styles = StyleSheet.create({
  wrap: { pointerEvents: 'box-none', position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000, elevation: 1000 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: '#222' },
  message: { color: '#fff', fontSize: 15 },
  action: { color: '#a4d007', fontSize: 15, fontWeight: '700' },
});
