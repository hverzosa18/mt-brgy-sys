import { useEffect, useRef, useState } from 'react';
import { useDebounce } from './useDebounce';

/** Local text state for a search box that commits (debounced) to the list params. */
export function useSearchBox(value = '', commit, delay = 300) {
  const [text, setText] = useState(value);
  const debounced = useDebounce(text, delay);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  // Follow external changes (e.g. a "Clear filters" button).
  useEffect(() => {
    setText(value ?? '');
  }, [value]);

  useEffect(() => {
    if ((debounced || '') !== (value || '')) commitRef.current(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  return { value: text, onChange: (e) => setText(e.target.value) };
}
