/**
 * Challenges in the store: the ticks that are saved, and the challenge on the bench
 * that is not. A challenge's car replaces the bench without touching SANDBOX's saved
 * pull stats, and anything that swaps the engine out ends the challenge.
 */

import { describe, expect, it } from 'vitest';

import { loadChallenges, saveChallenges } from '../src/storage.js';
import { applyPreset, presetById } from '../src/sim/index.js';
import { customerCar } from '../src/ui/career/cars.js';
import { challengeById } from '../src/ui/challenges/challenges.js';
import { makeInitialState } from '../src/ui/state/initialState.js';
import { ACTIONS, reducer } from '../src/ui/state/reducer.js';

const start = (state, id) => reducer(state, { type: ACTIONS.START_CHALLENGE, id, car: customerCar(challengeById(id).car, 'sandbox') });

describe('challenge storage', () => {
  it('round-trips the passed ids', async () => {
    await saveChallenges({ passed: ['mile-high', 'breathe'] });
    expect(await loadChallenges()).toEqual({ passed: ['mile-high', 'breathe'] });
  });

  it('reads a malformed save as nothing passed', async () => {
    await saveChallenges(/** @type {any} */ ({ passed: 'mile-high' }));
    expect(await loadChallenges()).toEqual({ passed: [] });
    await saveChallenges(/** @type {any} */ ({ passed: ['breathe', 7, null] }));
    expect(await loadChallenges()).toEqual({ passed: ['breathe'] });
  });
});

describe('challenge actions', () => {
  it('a new store has no challenge and nothing passed', () => {
    const s = makeInitialState({ blank: true });
    expect(s.session.challenge).toBeNull();
    expect(s.session.challengeGrade).toBeNull();
    expect(s.challenges).toEqual({ passed: [] });
  });

  it('START_CHALLENGE puts the challenge car on the bench and keeps the saved pull stats', () => {
    const before = { ...makeInitialState({ blank: true }) };
    before.session = { ...before.session, bestScore: 87, pullCount: 4, totalScore: 300 };
    const s = start(before, 'mile-high');
    expect(s.session.challenge).toBe('mile-high');
    expect(s.build.engineReady).toBe(true);
    expect(s.build.turboOn).toBe(true);
    expect(s.session.env.altitudeM).toBe(1600);
    expect(s.session.mode).toBe('sandbox');
    expect(s.session.result).toBeNull();
    expect(s.history).toEqual({ past: [], future: [] });
    expect([s.session.bestScore, s.session.pullCount, s.session.totalScore]).toEqual([87, 4, 300]);
  });

  it('LEAVE_CHALLENGE ends the challenge and leaves its car on the bench', () => {
    const s = start(makeInitialState({ blank: true }), 'breathe');
    const left = reducer(s, { type: ACTIONS.LEAVE_CHALLENGE });
    expect(left.session.challenge).toBeNull();
    expect(left.build).toBe(s.build);
    expect(left.tune).toBe(s.tune);
  });

  it('CHALLENGE_GRADED keeps the grade, and ticks a pass once', () => {
    let s = start(makeInitialState({ blank: true }), 'breathe');
    s = reducer(s, { type: ACTIONS.CHALLENGE_GRADED, id: 'breathe', verdict: 'fail', results: [] });
    expect(s.session.challengeGrade).toEqual({ id: 'breathe', verdict: 'fail', results: [] });
    expect(s.challenges.passed).toEqual([]);
    s = reducer(s, { type: ACTIONS.CHALLENGE_GRADED, id: 'breathe', verdict: 'pass', results: [] });
    s = reducer(s, { type: ACTIONS.CHALLENGE_GRADED, id: 'breathe', verdict: 'pass', results: [] });
    expect(s.challenges.passed).toEqual(['breathe']);
  });

  it('CHALLENGE_GRADED for a challenge that is not running changes nothing', () => {
    const s = start(makeInitialState({ blank: true }), 'breathe');
    expect(reducer(s, { type: ACTIONS.CHALLENGE_GRADED, id: 'mile-high', verdict: 'pass', results: [] })).toBe(s);
  });

  it('RESTORE_CHALLENGES merges the save with ticks earned before it loaded', () => {
    let s = start(makeInitialState({ blank: true }), 'breathe');
    s = reducer(s, { type: ACTIONS.CHALLENGE_GRADED, id: 'breathe', verdict: 'pass', results: [] });
    s = reducer(s, { type: ACTIONS.RESTORE_CHALLENGES, challenges: { passed: ['mile-high', 'breathe'] } });
    expect([...s.challenges.passed].sort()).toEqual(['breathe', 'mile-high']);
  });

  it('loading another engine ends the challenge; RESET ALL TO STOCK does not', () => {
    const s = start(makeInitialState({ blank: true }), 'big-turbo-91');
    const reset = reducer(s, { type: ACTIONS.RESET_TO_STOCK, ve: s.tune.ve });
    expect(reset.session.challenge).toBe('big-turbo-91');
    const other = reducer(s, { type: ACTIONS.APPLY_PRESET, preset: applyPreset(presetById('ls1')) });
    expect(other.session.challenge).toBeNull();
    expect(other.session.challengeGrade).toBeNull();
  });

  it('career never sees a challenge, and SANDBOX gets it back', () => {
    const s = start(makeInitialState({ blank: true }), 'mile-high');
    const career = { working: null, lifts: [], owned: [] };
    const inCareer = reducer(s, { type: ACTIONS.ENTER_CAREER, career: /** @type {any} */ (career) });
    expect(inCareer.session.challenge).toBeNull();
    const back = reducer(inCareer, { type: ACTIONS.ENTER_SANDBOX });
    expect(back.session.challenge).toBe('mile-high');
  });
});
