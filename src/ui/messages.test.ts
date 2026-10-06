import { describe, expect, it } from 'vitest';
import { scoreGuess } from '../engine/scoring.ts';
import {
  assistedAnnouncement,
  autoLinkAnnouncement,
  guessAnnouncement,
  hintAnnouncement,
  invalidGuessMessage,
  linkAnnouncement,
  linkToast,
  mistakesLabel,
  rejectedLetterAnnouncement,
  rivalMessage,
  solvedAnnouncement,
  tileLabel,
} from './messages.ts';

describe('UI messages', () => {
  it('words link results like the spec', () => {
    expect(linkToast('correct')).toBe('Linked!');
    expect(linkToast('oneAway')).toBe('One away…');
    expect(linkToast('wrong')).toBe('Not a group');
    expect(linkToast('alreadyTried')).toBe('Already tried');
    expect(linkAnnouncement('correct', ['BASS', 'PERCH', 'SOLE'])).toMatch(/^Linked: bass, perch, sole\./);
    expect(linkAnnouncement('oneAway', [])).toBe('One away');
    expect(linkAnnouncement('wrong', [])).toBe('Not a group');
    expect(linkAnnouncement('alreadyTried', [])).toMatch(/^Already tried/);
    expect(autoLinkAnnouncement(['WALL', 'NEWS', 'SAND'])).toMatch(/wall, news, sand/);
  });

  it('explains invalid guesses', () => {
    expect(invalidGuessMessage('length')).toBe('Needs 5 letters');
    expect(invalidGuessMessage('wheel')).toBe("Use the wheel's letters");
    expect(invalidGuessMessage('dictionary')).toBe('Not in word list');
    expect(invalidGuessMessage('repeat')).toBe('Already guessed');
  });

  it('announces guesses in words', () => {
    expect(guessAnnouncement(1, 'SHARK', scoreGuess('SHARK', 'SKATE'))).toBe(
      'Guess 2 of 6: S correct, H not in word, A correct, R not in word, K in word, wrong spot',
    );
    expect(rivalMessage('SKATE')).toBe("SKATE fits the link — but it's not the missing word.");
  });

  it('announces solves, reveals and hints', () => {
    expect(solvedAnnouncement('SHARK', 1, 'Fish', 'All fish.')).toBe(
      'Solved in 1 guess! The missing word is SHARK. The link: Fish. All fish.',
    );
    expect(solvedAnnouncement('SHARK', 2, 'Fish', 'x')).toMatch(/^Solved in 2 guesses!/);
    expect(assistedAnnouncement('GRAPH', '___ paper')).toBe(
      'Out of guesses. The missing word was GRAPH. The link: ___ paper.',
    );
    expect(hintAnnouncement('Fish')).toBe('The link is: Fish');
    expect(rejectedLetterAnnouncement('Z', false)).toBe('Z is not on the wheel');
    expect(rejectedLetterAnnouncement('S', true)).toBe('No unused S on the wheel');
  });

  it('labels tiles and mistakes', () => {
    expect(tileLabel('S', 'correct')).toBe('S, correct');
    expect(tileLabel('K', 'present')).toBe('K, in word, wrong spot');
    expect(tileLabel('T', 'absent')).toBe('T, not in word');
    expect(mistakesLabel(0)).toBe('0 wrong links');
    expect(mistakesLabel(1)).toBe('1 wrong link');
    expect(mistakesLabel(2)).toBe('2 wrong links');
  });
});
