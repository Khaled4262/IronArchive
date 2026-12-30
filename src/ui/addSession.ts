import { createContext, useContext } from 'react';
import type { ReadImport } from './readImport';

/** What was pasted, dropped or chosen on any screen, already read and checked. */
export interface Incoming {
  /** The name of the file, if it was one. */
  name?: string;
  read: ReadImport;
}

export const AddSessionContext = createContext<(what: { text: string } | { file: File }) => void>(
  () => undefined,
);
/** Opens the import screen with this text or file. */
export const useAddSession = () => useContext(AddSessionContext);
