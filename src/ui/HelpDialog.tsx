import { useEffect, useRef } from 'react';
import { CloseIcon } from './icons.tsx';
import { tileLabel } from './messages.ts';
import type { TileState } from '../engine/types.ts';

const EXAMPLE: Array<[string, TileState]> = [
  ['S', 'correct'],
  ['K', 'present'],
  ['A', 'correct'],
  ['T', 'absent'],
  ['E', 'absent'],
];

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const playRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        dialog.setAttribute('open', '');
      }
      playRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="help"
      aria-labelledby="help-title"
      onClose={onClose}
      onClick={(e) => {
        // Clicking the backdrop (the dialog element itself) closes it.
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="help-body">
        <header className="help-head">
          <h2 id="help-title">How to play</h2>
          <button type="button" className="icon-button" aria-label="Close how to play" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <ol className="help-steps">
          <li>
            <strong>Link three.</strong> Pick three words that share a hidden link, then press Link.
          </li>
          <li>
            <strong>Build the fourth.</strong> Swipe, tap or type letters from the wheel to guess the missing
            five-letter word. You get six tries.
          </li>
          <li>
            <strong>Read the colors.</strong>
            <span className="help-example" role="img" aria-label={`Example guess SKATE: ${EXAMPLE.map(([l, s]) => tileLabel(l, s)).join('; ')}`}>
              {EXAMPLE.map(([letter, state]) => (
                <span key={letter + state} className="grid-tile" data-state={state} aria-hidden="true">
                  {letter}
                </span>
              ))}
            </span>
            <span className="help-legend">
              <span>
                <i className="dot" data-state="correct" /> right spot
              </span>
              <span>
                <i className="dot" data-state="present" /> wrong spot
              </span>
              <span>
                <i className="dot" data-state="absent" /> not in word
              </span>
            </span>
          </li>
        </ol>
        <p className="help-foot">A new puzzle arrives at midnight. No time limit, no game over.</p>
        <button type="button" className="btn btn-primary help-play" onClick={onClose} ref={playRef}>
          Play
        </button>
      </div>
    </dialog>
  );
}
