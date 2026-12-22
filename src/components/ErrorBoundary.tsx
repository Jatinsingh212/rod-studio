import { Component, type ReactNode } from 'react';
import { downloadBlob } from '../lib/api';
import { buildBackup, newMeeting, saveMeeting, setActiveMeeting } from '../lib/storage';

/** Last line of defence: explain, offer the user's work as a file, and a way back in. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="crash">
        <h1>This page stopped working</h1>
        <p>Your meetings are still saved in this browser. Reload to carry on. If it happens again, download a backup and start a new meeting.</p>
        <p className="crash-detail">{error.message}</p>
        <div className="crash-actions">
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => downloadBlob(new Blob([buildBackup()], { type: 'application/json' }), 'ROD Studio backup.json')}>
            Download backup
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              const m = newMeeting();
              saveMeeting(m);
              setActiveMeeting(m.id);
              location.reload();
            }}
          >
            Start a new meeting
          </button>
        </div>
      </main>
    );
  }
}
