import { BrandMark, IconBook, IconSettings } from './icons';

interface TopBarProps {
  aiLabel: { label: string; tone: 'ok' | 'warn' | 'off' };
  onOpenSettings: () => void;
  onOpenStyle: () => void;
}

export function TopBar({ aiLabel, onOpenSettings, onOpenStyle }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <BrandMark size={26} />
          <span className="brand-name">ROD Studio</span>
          <span className="brand-sep" aria-hidden="true" />
          <span className="brand-tag">Record of Discussion</span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className={`status-btn tone-${aiLabel.tone}`}
            onClick={onOpenSettings}
            title="Change AI provider"
            aria-label={`AI provider: ${aiLabel.label}. Change in settings.`}
          >
            <span className="status-dot" />
            <span className="status-label">{aiLabel.label}</span>
          </button>
          <span className="topbar-divider" aria-hidden="true" />
          <button type="button" className="topbar-link" onClick={onOpenStyle}>
            <IconBook size={14} /> Style guide
          </button>
          <button type="button" className="topbar-link" onClick={onOpenSettings}>
            <IconSettings size={14} /> Settings
          </button>
        </div>
      </div>
    </header>
  );
}
