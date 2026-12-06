import { useEffect, useRef } from 'react';

const dirtyForms = new Set<symbol>();
export function confirmLeave() {
  if (dirtyForms.size && !window.confirm('尚有未儲存的修改，要捨棄並離開嗎？')) return false;
  dirtyForms.clear();
  return true;
}
export function useUnsaved(value: unknown, baseline: string) {
  const id = useRef(Symbol('form'));
  const dirty = baseline !== '' && JSON.stringify(value) !== baseline;
  useEffect(() => {
    const key = id.current;
    if (dirty) dirtyForms.add(key);
    else dirtyForms.delete(key);
    return () => {
      dirtyForms.delete(key);
    };
  }, [dirty]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyForms.size) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);
  return dirty;
}
