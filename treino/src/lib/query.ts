import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, ApiError } from './api';

/** Lê um endpoint e volta a ler quando o ecrã volta a ficar visível. */
export function useApi<T = any>(path: string | null, opts: { refocus?: boolean } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!path);
  const alive = useRef(true);
  const revision = useRef(0);
  const load = useCallback(async () => {
    const id = ++revision.current;
    if (!path) { setLoading(false); return; }
    setLoading(true);
    try {
      const d = await api<T>(path);
      if (alive.current && id === revision.current) {
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (alive.current && id === revision.current) setError(e instanceof ApiError ? e : new ApiError('ERRO', String(e), 0));
    } finally {
      if (alive.current && id === revision.current) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    alive.current = true;
    return () => {
      ++revision.current;
      alive.current = false;
      first.current = null;
    };
  }, []);
  const first = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (first.current !== path) { setData(null); setError(null); }
      if (first.current !== path || opts.refocus !== false) load();
      first.current = path;
    }, [load, path, opts.refocus]),
  );
  return { data, error, loading, reload: load, setData };
}

/** Acção (POST/PATCH…) com estado de "a enviar" e erro para mostrar. */
export function useAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(
    async (...a: A): Promise<R | undefined> => {
      setBusy(true);
      setError(null);
      try {
        return await fn(...a);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [fn],
  );
  return { run, busy, error, setError };
}
