import { repo } from '../data/repo';
import { writeExport } from './exportFile';
import { download } from './format';

export const EXPORT = 'Export Personal Data';

/** Saves a file with everything in it, to read and to import again. The time is stored first, so the file holds it too. */
export async function exportData(today: string) {
  await repo.saveSettings({ lastBackupAt: new Date().toISOString() });
  download(`gym-tracker-${today}.md`, writeExport(await repo.exportBackup(), today), 'text/markdown');
}
