import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeProgress, currentWord, isFinished, summarize, transition, unlinkedCards } from '../engine/game.ts';
import { buildShareText } from '../engine/share.ts';
import { recordResult, summarizeStats } from '../engine/stats.ts';
import type { Stats } from '../engine/stats.ts';
import type { Action, GameEvent, GameState } from '../engine/types.ts';
import { KEYS, storage } from '../storage.ts';
import { Board } from './Board.tsx';
import type { Boot } from './boot.ts';
import { Header } from './Header.tsx';
import { HelpDialog } from './HelpDialog.tsx';
import { useReducedMotion, useTimers } from './hooks.ts';
import { LinkLog } from './LinkLog.tsx';
import {
  assistedAnnouncement,
  autoLinkAnnouncement,
  guessAnnouncement,
  hintAnnouncement,
  invalidGuessMessage,
  linkAnnouncement,
  linkToast,
  rejectedLetterAnnouncement,
  rivalMessage,
  solvedAnnouncement,
} from './messages.ts';
import { Results } from './Results.tsx';
import { SolvePanel } from './SolvePanel.tsx';
import type { PanelUi } from './SolvePanel.tsx';
import { Community, RunBar } from './Community.tsx';
import { RunTracker } from '../community.ts';

/** Flip timing (CSS uses the same numbers via custom properties). */
const FLIP_MS = 420;
const STAGGER_MS = 130;
const REVEAL_MS = FLIP_MS + STAGGER_MS * 4;
/** How long a solved panel lingers before returning to the board. */
const SOLVED_HOLD_MS = 1900;
const TOAST_MS = 1900;
const LONG_TOAST_MS = 3400;

const randomSeed = () => Math.floor(Math.random() * 0x1_0000_0000);

interface Toast {
  id: number;
  text: string;
}

const INITIAL_PANEL_UI: PanelUi = {
  revealRow: null,
  winRow: null,
  shakeRow: 0,
  shakeWheel: 0,
  shuffleCount: 0,
  stamp: false,
};

export function App({ boot }: { boot: Boot }) {
  const { ctx, number } = boot;
  const { puzzle } = ctx;
  const reduced = useReducedMotion();
  const later = useTimers();

  const [game, setGame] = useState<GameState>(boot.state);
  const [run, setRun] = useState(boot.run);
  const [communityStatus, setCommunityStatus] = useState(boot.cloudNotice);
  const [tracker] = useState(() => new RunTracker({ boot, onRun: setRun, onStatus: setCommunityStatus }));
  const gameRef = useRef(game);
  const pendingMove = useRef(false);
  const queuedInput = useRef<Action[]>([]);
  const [stats, setStats] = useState<Stats>(boot.stats);
  const statsRef = useRef<Stats>(boot.stats);
  const [highContrast, setHighContrast] = useState(boot.highContrast);
  const [helpOpen, setHelpOpen] = useState(!boot.seenHelp);
  const [resultsOpen, setResultsOpen] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);
  const [announcement, setAnnouncement] = useState<Toast>({ id: 0, text: '' });
  const [panelUi, setPanelUi] = useState<PanelUi>(INITIAL_PANEL_UI);
  const [boardShake, setBoardShake] = useState<{ id: number; cards: readonly string[] }>({ id: 0, cards: [] });
  const [flipGroup, setFlipGroup] = useState<number | null>(null);

  const panelHeadingRef = useRef<HTMLHeadingElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  const dispatchRef = useRef<(action: Action) => void>(() => {});

  const finished = isFinished(game, puzzle);
  const progress = activeProgress(game);
  const activeGroup = game.active === null ? null : puzzle.groups[game.active];

  /* ---------------- feedback channels ---------------- */

  const announce = useCallback((text: string) => {
    setAnnouncement((a) => ({ id: a.id + 1, text }));
  }, []);

  const showToast = useCallback(
    (text: string, ms = TOAST_MS) => {
      const id = Date.now() + Math.random();
      setToast({ id, text });
      later(() => setToast((t) => (t && t.id === id ? null : t)), ms);
    },
    [later],
  );

  /* ---------------- events from the engine ---------------- */

  const handleEvents = useCallback(
    (events: GameEvent[], next: GameState) => {
      const revealMs = reduced ? 0 : REVEAL_MS;
      const now: string[] = [];
      const afterReveal: string[] = [];
      let afterToast: { text: string; ms: number } | null = null;
      const afterRevealFns: Array<() => void> = [];

      for (const e of events) {
        switch (e.type) {
          case 'link': {
            showToast(linkToast(e.result));
            now.push(linkAnnouncement(e.result, e.cards));
            if (e.result === 'oneAway' || e.result === 'wrong' || e.result === 'alreadyTried') {
              setBoardShake((s) => ({ id: s.id + 1, cards: e.cards }));
            } else {
              setFlipGroup(null);
              setPanelUi((u) => ({ ...INITIAL_PANEL_UI, shuffleCount: u.shuffleCount }));
            }
            break;
          }
          case 'autoLink': {
            setFlipGroup(null);
            setPanelUi((u) => ({ ...INITIAL_PANEL_UI, shuffleCount: u.shuffleCount }));
            showToast('Last three linked', TOAST_MS);
            now.push(autoLinkAnnouncement(e.cards));
            break;
          }
          case 'invalidGuess': {
            const text = invalidGuessMessage(e.reason);
            showToast(text);
            now.push(text);
            if (e.reason !== 'length') setPanelUi((u) => ({ ...u, shakeRow: u.shakeRow + 1 }));
            break;
          }
          case 'guess': {
            setPanelUi((u) => ({ ...u, revealRow: e.row, winRow: null, stamp: false }));
            later(() => setPanelUi((u) => (u.revealRow === e.row ? { ...u, revealRow: null } : u)), revealMs);
            afterReveal.push(guessAnnouncement(e.row, e.word, e.score));
            if (e.rival) {
              const text = rivalMessage(e.word);
              afterToast = { text, ms: LONG_TOAST_MS };
              afterReveal.push(text);
            }
            break;
          }
          case 'solved': {
            const group = puzzle.groups[e.group];
            afterReveal.push(solvedAnnouncement(group.answer, e.guesses, group.category, group.explain));
            afterRevealFns.push(() => {
              setPanelUi((u) => ({ ...u, winRow: e.guesses - 1, stamp: true }));
              setFlipGroup(e.group);
            });
            later(() => {
              const s = gameRef.current;
              if (s.active === e.group && activeProgress(s)?.status === 'solved') {
                dispatchRef.current({ type: 'panel/close' });
              }
            }, revealMs + SOLVED_HOLD_MS);
            break;
          }
          case 'assisted': {
            const group = puzzle.groups[e.group];
            afterReveal.push(assistedAnnouncement(group.answer, group.category));
            afterRevealFns.push(() => {
              setFlipGroup(e.group);
              // Let the outcome render, then put focus on Continue.
              window.requestAnimationFrame(() => continueRef.current?.focus());
            });
            break;
          }
          case 'hint': {
            now.push(hintAnnouncement(e.category));
            window.requestAnimationFrame(() => panelHeadingRef.current?.focus());
            break;
          }
          case 'inputRejected': {
            setPanelUi((u) => ({ ...u, shakeWheel: u.shakeWheel + 1 }));
            const group = next.active === null ? null : puzzle.groups[next.active];
            now.push(rejectedLetterAnnouncement(e.letter, Boolean(group?.wheel.includes(e.letter))));
            break;
          }
          case 'complete': {
            const updated = recordResult(statsRef.current, number, summarize(next).assisted === 0);
            if (updated !== statsRef.current) {
              statsRef.current = updated;
              storage.setJSON(KEYS.stats, updated);
              setStats(updated);
            }
            setResultsOpen(true);
            now.push('All four groups are done. Here are your results.');
            break;
          }
        }
      }

      if (now.length) announce(now.join(' '));
      if (afterReveal.length || afterRevealFns.length || afterToast) {
        const toastAfter = afterToast;
        later(() => {
          for (const fn of afterRevealFns) fn();
          if (afterReveal.length) announce(afterReveal.join('. '));
          if (toastAfter) showToast(toastAfter.text, toastAfter.ms);
        }, revealMs);
      }
    },
    [announce, later, number, puzzle, reduced, showToast],
  );

  const dispatch = useCallback(
    (action: Action) => {
      if (pendingMove.current) {
        if (action.type.startsWith('input/') || action.type === 'wheel/shuffle') queuedInput.current.push(action);
        return;
      }
      const apply = (t: ReturnType<typeof transition>) => {
        if (t.state !== gameRef.current) {
          gameRef.current = t.state;
          setGame(t.state);
          storage.setJSON(KEYS.game(number), t.state);
          tracker.observe(action, t.events, t.state);
        }
        if (t.events.length) handleEvents(t.events, t.state);
      };
      if (boot.remote && ['link', 'guess/submit', 'hint', 'panel/close'].includes(action.type)) {
        pendingMove.current = true;
        showToast('Checking your move…', 5000);
        void tracker.sessionToken().then(token => boot.remote!.play(gameRef.current, action, token)).then(t => {
          setToast(null);
          apply(t);
        }).catch(() => {
          const message = 'Connection unavailable or run changed. Retry your move, or reload to resume.';
          showToast(message, LONG_TOAST_MS);
          announce(message);
        }).finally(() => {
          pendingMove.current = false;
          const queued = queuedInput.current.splice(0);
          for (const input of queued) dispatchRef.current(input);
        });
      } else apply(transition(ctx, gameRef.current, action));
    },
    [announce, boot.remote, ctx, handleEvents, number, showToast, tracker],
  );

  useEffect(() => {
    dispatchRef.current = dispatch;
  }, [dispatch]);

  useEffect(() => {
    void tracker.finish();
    if (tracker.run?.token) void tracker.flush();
    const save = () => { if (document.visibilityState === 'hidden') void tracker.flush(); };
    document.addEventListener('visibilitychange', save);
    return () => { tracker.clearTimer(); document.removeEventListener('visibilitychange', save); };
  }, [tracker]);

  useEffect(() => {
    const context = (document as Document & { modelContext?: {
      registerTool: (tool: { name: string; description: string; inputSchema: object;
        annotations: { readOnlyHint: boolean }; execute: (input: unknown) => unknown }, options: { signal: AbortSignal }) => unknown;
    } }).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    const read = () => {
      const state = gameRef.current;
      return { number, cards: unlinkedCards(state, puzzle), selected: state.selected,
        linked: state.groups.map(g => ({ cards: puzzle.groups[g.group].cards, status: g.status, guesses: g.guesses })),
        currentWord: currentWord(state, puzzle) };
    };
    const register = (tool: Parameters<typeof context.registerTool>[0]) => {
      try { void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => {}); } catch { /* Optional browser capability. */ }
    };
    register({ name: 'read_missing_link_board', description: 'Read the visible puzzle cards, selected cards and submitted guesses without revealing hidden answers.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: read });
    register({ name: 'select_missing_link_cards', description: 'Stage three visible cards for a link attempt. This selects cards but does not submit the link.',
      inputSchema: { type: 'object', properties: { cards: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 } }, required: ['cards'], additionalProperties: false },
      annotations: { readOnlyHint: false }, async execute(input) {
        const cards = (input as { cards?: unknown } | null)?.cards;
        const state = gameRef.current;
        if (!Array.isArray(cards) || cards.length !== 3 || new Set(cards).size !== 3 || state.active !== null ||
          cards.some(c => typeof c !== 'string' || !unlinkedCards(state, puzzle).includes(c))) throw new Error('Choose three different available cards while the board is open.');
        dispatchRef.current({ type: 'card/deselectAll' });
        for (const card of cards as string[]) dispatchRef.current({ type: 'card/toggle', card });
        await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
        return read();
      } });
    return () => lifecycle.abort();
  }, [number, puzzle]);

  /* ---------------- physical keyboard in the solve panel ---------------- */

  const revealing = panelUi.revealRow !== null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (helpOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = gameRef.current;
      if (activeProgress(s)?.status !== 'solving') return;
      const target = e.target instanceof Element ? e.target : null;
      if (e.key === 'Enter') {
        // Enter on a focused control activates that control instead.
        if (target?.closest('button, a[href], input, textarea, select, summary')) return;
        e.preventDefault();
        if (!revealing) dispatch({ type: 'guess/submit' });
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        if (target?.closest('input, textarea')) return;
        e.preventDefault();
        dispatch({ type: 'input/delete' });
      } else if (/^[a-z]$/i.test(e.key)) {
        if (target?.closest('input, textarea')) return;
        dispatch({ type: 'input/type', letter: e.key });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, helpOpen, revealing]);

  /* ---------------- focus management ---------------- */

  const prevActive = useRef(game.active);
  useEffect(() => {
    const was = prevActive.current;
    prevActive.current = game.active;
    if (was === game.active) return;
    if (game.active !== null) {
      panelHeadingRef.current?.focus();
    } else if (isFinished(gameRef.current, puzzle)) {
      resultsHeadingRef.current?.focus();
    } else {
      cardsRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }
  }, [game.active, puzzle]);

  /* ---------------- preferences ---------------- */

  useEffect(() => {
    document.documentElement.toggleAttribute('data-high-contrast', highContrast);
  }, [highContrast]);

  const toggleContrast = () => {
    const next = !highContrast;
    setHighContrast(next);
    storage.set(KEYS.highContrast, next ? '1' : '0');
    announce(next ? 'High contrast colors on' : 'High contrast colors off');
  };

  const closeHelp = () => {
    setHelpOpen(false);
    storage.set(KEYS.seenHelp, '1');
  };

  /* ---------------- derived view ---------------- */

  const view = game.active !== null ? 'panel' : finished && resultsOpen ? 'results' : 'board';
  const share = useMemo(() => buildShareText(game, puzzle), [game, puzzle]);
  const statsSummary = summarizeStats(stats, boot.todayNumber);
  // Label for the button that leaves a finished panel.
  const doneGroups = game.groups.filter((p) => p.status !== 'solving').length;
  const closeLabel =
    doneGroups === puzzle.groups.length
      ? 'See results'
      : doneGroups === puzzle.groups.length - 1
        ? 'On to the last group'
        : progress?.status === 'solved'
          ? 'Back to board'
          : 'Continue';

  return (
    <div className="app" data-view={view}>
      <Header
        number={number}
        date={boot.date}
        highContrast={highContrast}
        onHelp={() => setHelpOpen(true)}
        onToggleContrast={toggleContrast}
      />
      <RunBar run={run} />
      <main className="spread">
        <Board
          puzzle={puzzle}
          state={game}
          shake={boardShake}
          flipGroup={flipGroup}
          inert={game.active !== null}
          finished={finished}
          dispatch={dispatch}
          onShuffle={() => dispatch({ type: 'card/shuffle', seed: randomSeed() })}
          onShowResults={() => {
            setResultsOpen(true);
            window.requestAnimationFrame(() => resultsHeadingRef.current?.focus());
          }}
          cardsRef={cardsRef}
        />
        <div className="side" data-content={progress && activeGroup ? 'panel' : finished ? 'results' : 'log'}>
          {progress && activeGroup ? (
            <SolvePanel
              key={progress.group}
              group={activeGroup}
              progress={progress}
              scoredRows={boot.remote?.rows[progress.group]}
              input={game.input}
              wheelOrder={game.wheelOrder}
              ui={panelUi}
              closeLabel={closeLabel}
              dispatch={dispatch}
              onShuffleWheel={() => {
                dispatch({ type: 'wheel/shuffle', seed: randomSeed() });
                setPanelUi((u) => ({ ...u, shuffleCount: u.shuffleCount + 1 }));
              }}
              onClose={() => dispatch({ type: 'panel/close' })}
              headingRef={panelHeadingRef}
              continueRef={continueRef}
            />
          ) : finished ? (
            <Results
              number={number}
              epoch={boot.epoch}
              todayNumber={boot.todayNumber}
              summary={summarize(game)}
              stats={statsSummary}
              share={share}
              headingRef={resultsHeadingRef}
              announce={announce}
              onBack={() => {
                setResultsOpen(false);
                window.requestAnimationFrame(() => document.getElementById('board-title')?.focus());
              }}
            />
          ) : (
            <LinkLog attempts={game.attempts} />
          )}
        </div>
        {toast && (
          <div className="toast-layer" aria-hidden="true">
            <p className="toast" key={toast.id} data-testid="toast">
              {toast.text}
            </p>
          </div>
        )}
      </main>
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="announcer">
        {announcement.text && <span key={announcement.id}>{announcement.text}</span>}
      </div>
      <HelpDialog open={helpOpen} onClose={closeHelp} />
      <Community boot={boot} tracker={tracker} run={run} finished={finished} status={communityStatus} />
    </div>
  );
}
