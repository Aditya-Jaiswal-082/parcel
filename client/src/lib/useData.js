import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

// Loads a path, optionally refreshing in the background while the tab is visible.
export function useData(path, { poll } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const current = useRef(path);
  current.current = path;

  const reload = useCallback(async () => {
    try {
      const data = await api.get(path);
      if (current.current === path) setState({ data, error: null, loading: false });
    } catch (error) {
      if (current.current === path) setState((s) => ({ ...s, error, loading: false }));
    }
  }, [path]);

  useEffect(() => {
    reload();
    if (!poll) return undefined;
    const timer = setInterval(() => !document.hidden && reload(), poll);
    return () => clearInterval(timer);
  }, [reload, poll]);

  return { ...state, reload };
}
