import { Component, type ReactNode } from 'react';
import { repo } from '../data/repo';
import { Button } from './components';
import { download } from './format';

/** A screen that fails to draw must still leave a way to get the data out. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="mx-auto max-w-md space-y-4 p-6 pt-16">
        <h1 className="text-3xl font-semibold tracking-tight">This screen failed to open</h1>
        <p>Your data is still stored on this device.</p>
        <p className="text-sm text-soft">{error.message}</p>
        <Button
          look="primary"
          className="w-full"
          onClick={() => {
            window.location.hash = '#/';
            window.location.reload();
          }}
        >
          Reload
        </Button>
        <Button
          className="w-full"
          onClick={() =>
            // Only the data, since putting it in words could be what fails.
            void repo
              .exportBackup()
              .then((b) => download('gym-tracker-backup.json', JSON.stringify(b), 'application/json'))
          }
        >
          Download a backup
        </Button>
      </main>
    );
  }
}
