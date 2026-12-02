/**
 * `gradeChecks` is career's grading without the shop: the pull, the idle and every
 * check, and the verdict they add up to. Career's jobs and the sandbox's challenges
 * both grade through it, so a job must grade exactly as it did before the split.
 */

import { describe, expect, it } from 'vitest';

import * as S from '../src/sim/index.js';
import { customerCar } from '../src/ui/career/cars.js';
import { evaluateJob, gradeChecks } from '../src/ui/career/evaluate.js';
import { jobById } from '../src/ui/career/jobs.js';

import { STORY_FIXES } from './careerFixes.js';

/** The fields a job's verdict and a bare grade share. */
const shared = (v) => ({ verdict: v.verdict, results: v.results, peakHp: v.peakHp, score: v.score, health: v.health });

describe('gradeChecks', () => {
  it('grades a fixed customer car exactly as evaluateJob does', () => {
    const job = jobById('intake-maf');
    const fixed = STORY_FIXES[job.id](customerCar(job.car));
    const g = gradeChecks(job.checks, job.car, fixed);
    expect(g.verdict).toBe('pass');
    expect(shared(g)).toEqual(shared(evaluateJob(job, fixed)));
  });

  it('calls a knocking tune unsafe, as evaluateJob does', () => {
    const job = jobById('turbo-kit');
    const s = customerCar(job.car);
    const knocking = { ...s, tune: { ...s.tune, afr: s.tune.afr.map((row, ri) => row.map((x) => (S.layoutById(s.tune.layout).afr.load[ri] > 100 ? 11.8 : x))) } };
    const g = gradeChecks(job.checks, job.car, knocking);
    expect(g.verdict).toBe('unsafe');
    expect(shared(g)).toEqual(shared(evaluateJob(job, knocking)));
  });

  it('reports the wear one pull costs, and whether that is damage', () => {
    const job = jobById('intake-maf');
    const g = gradeChecks(job.checks, job.car, customerCar(job.car));
    expect(g.wearPerPull).toBeGreaterThanOrEqual(0);
    expect(g.health).toBeCloseTo(Math.max(0, 100 - g.wearPerPull), 9);
    expect(g.damaged).toBe(g.wearPerPull > 3);
  });
});

describe('customerCar', () => {
  it('puts the car on the career bench unless told otherwise', () => {
    expect(customerCar({ preset: 'ls1' }).session.mode).toBe('career');
    expect(customerCar({ preset: 'ls1' }, 'sandbox').session.mode).toBe('sandbox');
  });
});
