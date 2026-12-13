'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Loads one GET route; `data` stays undefined until the server has answered. */
export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(Boolean(url));
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!url) return;
    let stale = false;
    setIsLoading(true);
    api<T>(url)
      .then((result) => {
        if (stale) return;
        setData(result);
        setError('');
      })
      .catch((e: Error) => !stale && setError(e.message))
      .finally(() => !stale && setIsLoading(false));
    return () => {
      stale = true;
    };
  }, [url, version]);

  return { data, error, isLoading, reload };
}

export function matchesSearch(term: string, ...fields: Array<string | null | undefined>): boolean {
  const needle = term.trim().toLocaleLowerCase('tr-TR');
  return !needle || fields.some((f) => f?.toLocaleLowerCase('tr-TR').includes(needle));
}
