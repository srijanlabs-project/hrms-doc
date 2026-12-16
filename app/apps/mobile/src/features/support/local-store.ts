import { useCallback, useEffect, useRef, useState } from "react";
import { Preferences } from "@capacitor/preferences";

/**
 * Tiny device-local persistence (Capacitor Preferences; localStorage in a browser).
 * Used only for non-sensitive bookkeeping the API can't tell us (which policies I acknowledged,
 * which change requests I filed). Never store ID numbers, bank numbers or free text here.
 * Keys are namespaced by employee so a shared device never mixes people up.
 */
export const storeKey = (employeeId: string | undefined, name: string) => (employeeId ? `staffsy.support.${employeeId}.${name}` : null);

export function usePersisted<T>(key: string | null, initial: T): { value: T; update: (fn: (prev: T) => T) => void; ready: boolean } {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const ref = useRef<T>(initial);

  useEffect(() => {
    let alive = true;
    setReady(false);
    if (!key) return;
    Preferences.get({ key })
      .then(({ value: raw }) => {
        if (!alive) return;
        try {
          const parsed = raw ? (JSON.parse(raw) as T) : initial;
          ref.current = parsed;
          setValue(parsed);
        } catch {
          ref.current = initial;
          setValue(initial);
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
    // `initial` is a constant default for the lifetime of the hook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (fn: (prev: T) => T) => {
      const next = fn(ref.current);
      ref.current = next;
      setValue(next);
      if (key) void Preferences.set({ key, value: JSON.stringify(next) }).catch(() => undefined);
    },
    [key],
  );

  return { value, update, ready };
}
