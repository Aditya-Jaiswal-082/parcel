// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

// Loads a path, optionally refreshing in the background while the tab is visible.
export function useData(path, { poll } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const current = useRef(path);
  current.current = path;

  const retry = useRef(null);
  const reload = useCallback(async (tries = 0) => {
    clearTimeout(retry.current);
    try {
      const data = await api.get(path);
      if (current.current === path) setState({ data, error: null, loading: false });
    } catch (error) {
      if (current.current !== path) return;
      // Keep the loading state while the server wakes, for up to about two minutes
      if (error.data?.waking && typeof tries === 'number' && tries < 30) {
        retry.current = setTimeout(() => reload(tries + 1), 4000);
        return;
      }
      setState((s) => ({ ...s, error, loading: false }));
    }
  }, [path]);

  useEffect(() => {
    reload();
    if (!poll) return () => clearTimeout(retry.current);
    const news = () => reload(); // something changed, so refresh now
    window.addEventListener('news', news);
    const timer = setInterval(() => !document.hidden && reload(), poll);
    return () => { clearTimeout(retry.current); clearInterval(timer); window.removeEventListener('news', news); };
  }, [reload, poll]);

  return { ...state, reload };
}
