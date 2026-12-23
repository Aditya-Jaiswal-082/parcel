import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CircleCheck, CircleAlert, X } from 'lucide-react';
import { Button } from './bits';

const FeedbackContext = createContext(null);
export const useFeedback = () => useContext(FeedbackContext);

let nextId = 0;

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [ask, setAsk] = useState(null);
  const dialog = useRef(null);
  const answer = useRef(null);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (text, kind = 'success') => {
      const id = ++nextId;
      setToasts((t) => [...t.slice(-2), { id, text, kind }]);
      setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
    },
    [dismiss]
  );

  // await confirm({...}) resolves to true or false
  const confirm = useCallback((options) => {
    setAsk(options);
    dialog.current.showModal();
    return new Promise((resolve) => { answer.current = resolve; });
  }, []);
  const settle = (value) => {
    answer.current?.(value);
    answer.current = null;
    if (dialog.current.open) dialog.current.close();
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);
  return (
    <FeedbackContext value={value}>
      {children}
      <dialog ref={dialog} className="dialog" aria-labelledby="ask-title" onClose={() => settle(false)}>
        <h2 id="ask-title">{ask?.title}</h2>
        <p>{ask?.body}</p>
        <div className="row row-end">
          <Button kind="quiet" onClick={() => settle(false)}>{ask?.no || 'Go back'}</Button>
          <Button kind={ask?.danger ? 'danger' : 'primary'} onClick={() => settle(true)}>{ask?.yes}</Button>
        </div>
      </dialog>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.kind === 'error' ? <CircleAlert size={20} /> : <CircleCheck size={20} />}
            <span>{t.text}</span>
            <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => dismiss(t.id)}><X size={16} /></button>
          </div>
        ))}
      </div>
    </FeedbackContext>
  );
}
