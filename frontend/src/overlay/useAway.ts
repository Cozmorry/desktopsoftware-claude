import { useEffect, useState } from 'react';
import { invoke } from '../lib/bridge';
import { onBackendEvent } from '../lib/events';
import { IDLE_EVENT } from './types';

/** Whether nobody uses the PC now, on a screen that goes idle. The answer is another one for each window, so what is heard is only that there is a new one. */
export function useAway(): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let disposed = false;
    // What is heard is newer than the answer.
    let turn = 0;
    const ask = () => {
      const mine = ++turn;
      invoke<boolean>('overlay_idle')
        .then((now) => !disposed && mine === turn && setAway(now === true))
        .catch(() => {});
    };
    void onBackendEvent<boolean>(IDLE_EVENT, (now) => {
      if (now) return ask();
      // Whoever comes back should not have to wait for an answer.
      turn++;
      setAway(false);
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    ask();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
  return away;
}
