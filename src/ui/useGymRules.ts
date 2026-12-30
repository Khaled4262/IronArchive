import { useEffect, useRef } from 'react';
import { repo } from '../data/repo';
import { useData } from './data';
import { useToast } from './toast';

/**
 * Keeps the set rules in step with gym.md, which `serve.mjs` hands out next to the app. It is read on opening and
 * on every return to the app. Where the file is not served, such as on a phone, the stored rules stay.
 */
export function useGymRules() {
  const toast = useToast();
  /** The text the last message was about, so the same text is not announced twice. */
  const told = useRef('');
  // Deleting or replacing all data changes these too, and then the file has to be read again.
  const applied = JSON.stringify(useData().settings.gymRules);
  useEffect(() => {
    let last = '';
    const read = async () => {
      if (document.visibilityState !== 'visible') return;
      const answer = await fetch('gym.md', { cache: 'no-store' }).catch(() => undefined);
      if (!answer?.ok || !answer.headers.get('Content-Type')?.startsWith('text/markdown')) return;
      const text = await answer.text().catch(() => undefined);
      if (text === undefined || text === last) return;
      last = text;
      const { changed, unread } = await repo.applyGymRules(text);
      if (text === told.current) return;
      told.current = text;
      if (unread.length)
        toast(
          `gym.md: could not read "${unread[0]}"${unread.length > 1 ? ` and ${unread.length - 1} more` : ''}`,
        );
      else if (changed) toast(`gym.md: set rules updated for ${changed} exercise${changed > 1 ? 's' : ''}`);
    };
    const start = () => void read();
    start();
    window.addEventListener('focus', start);
    document.addEventListener('visibilitychange', start);
    return () => {
      window.removeEventListener('focus', start);
      document.removeEventListener('visibilitychange', start);
    };
  }, [toast, applied]);
}
