import { formatPuzzleNumber } from '../engine/daily.ts';
import { ContrastIcon, HelpIcon, LogoMark } from './icons.tsx';

export interface HeaderProps {
  number: number;
  date: Date;
  highContrast: boolean;
  onHelp: () => void;
  onToggleContrast: () => void;
}

export function Header({ number, date, highContrast, onHelp, onToggleContrast }: HeaderProps) {
  const dateText = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="wordmark">
          <LogoMark className="wordmark-mark" />
          <span>Missing Link</span>
        </h1>
        <p className="issue">
          <span className="issue-number">#{formatPuzzleNumber(number)}</span>
          <span className="issue-date">{dateText}</span>
        </p>
        <div className="masthead-tools">
          <button
            type="button"
            className="icon-button"
            aria-pressed={highContrast}
            aria-label="High contrast colors"
            title="High contrast colors"
            onClick={onToggleContrast}
          >
            <ContrastIcon />
          </button>
          <button type="button" className="icon-button" aria-label="How to play" title="How to play" onClick={onHelp}>
            <HelpIcon />
          </button>
        </div>
      </div>
    </header>
  );
}
