/**
 * The sandbox challenges, held to the real simulator the way career.test.js holds the
 * customers: each one fails on the car as it is handed over, and passes once it is
 * solved the way a tuner would solve it (challengeSolutions.js). One that passes
 * untouched is no challenge; one nothing can pass is a wall.
 */

import { describe, expect, it } from 'vitest';

import { presetById } from '../src/sim/index.js';
import { customerCar } from '../src/ui/career/cars.js';
import { SAFE } from '../src/ui/career/criteria.js';
import { gradeChecks } from '../src/ui/career/evaluate.js';
import { CHALLENGES, challengeById } from '../src/ui/challenges/challenges.js';

import { CHALLENGE_SOLUTIONS } from './challengeSolutions.js';

const failures = (g) => g.results.filter((x) => !x.pass).map((x) => `${x.check.label}: ${x.measured}`);

describe('the challenge list', () => {
  it('has five challenges with distinct ids, each findable by id', () => {
    expect(CHALLENGES).toHaveLength(5);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const c of CHALLENGES) expect(challengeById(c.id)).toBe(c);
    expect(challengeById('nope')).toBeUndefined();
  });

  it.each(CHALLENGES.map((c) => [c.id, c]))('%s runs on a real preset, keeps the engine safe, and has a solution', (_id, c) => {
    expect(presetById(c.car.preset)).toBeTruthy();
    for (const safe of SAFE) expect(c.checks).toContain(safe);
    expect(c.checks.filter((x) => x.kind === 'complaint')).toHaveLength(1);
    expect(CHALLENGE_SOLUTIONS[c.id]).toBeTypeOf('function');
  });
});

describe.each(CHALLENGES.map((c) => [c.id, c]))('%s', (_id, c) => {
  it('does not pass on the car as delivered', () => {
    const g = gradeChecks(c.checks, c.car, customerCar(c.car, 'sandbox'));
    expect(g.verdict).not.toBe('pass');
    // Never winnable by fixing a SAFE check alone: the complaint itself must fail.
    const complaint = g.results.find((x) => x.check.kind === 'complaint');
    expect(complaint?.pass).toBe(false);
  }, 30_000);

  it('passes once solved', () => {
    const solved = CHALLENGE_SOLUTIONS[c.id](customerCar(c.car, 'sandbox'));
    const g = gradeChecks(c.checks, c.car, solved);
    expect({ verdict: g.verdict, failing: failures(g) }).toEqual({ verdict: 'pass', failing: [] });
  }, 30_000);
});
