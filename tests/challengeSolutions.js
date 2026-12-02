/**
 * How a tuner solves each sandbox challenge, using only what the game gives the player:
 * BUILD's parts and fuel, RESET ALL TO STOCK for a calibration generated for the
 * hardware on the bench, the MAF scalar and VE corrections the pull log names, the
 * injector size on the part, and spark pulled a degree at a time until the log shows
 * no knock. Each challenge's target is this solution's result, rounded down, so a
 * reasonable tune passes without retracing it step by step.
 */

import * as S from '../src/sim/index.js';
import { ACTIONS, reducer } from '../src/ui/state/reducer.js';

import { mafFix, scaleFix, setBuild, sparkClean, veFix } from './careerFixes.js';

/** RESET ALL TO STOCK: a calibration generated for the hardware as it stands. */
const reset = (st) => {
  const c = S.stockCalibrationFor(st.build);
  return reducer(st, { type: ACTIONS.RESET_TO_STOCK, ve: c.ve, timing: c.timing, afr: c.afr, mafScalar: c.mafScalar, layout: c.layout, ecu: c.ecu });
};
/** Every point of the boost curve that has boost, raised by `psi`. */
const moreBoost = (st, psi) => setBuild(st, { boostCurve: st.build.boostCurve.map((v) => (v > 0 ? Math.min(25, v + psi) : v)) });
/** Scaling, then airflow, then mixture: the order a tuner works in. */
const airAndFuel = (st) => veFix(mafFix(veFix(mafFix(scaleFix(st)), 2)), 2);
const boltOns = (b) => ({ mods: { ...b.mods, intake: true, exhaust: true, headers: true } });

/** @type {Record<string, (s: any) => any>} keyed by challenge id; takes the car as delivered */
export const CHALLENGE_SOLUTIONS = {
  // Bolt-ons, and 440 cc injectors (INJECTOR_OPTS[1]) so the factory 315s stop running out of time.
  'pump-gas-v8': (s) => sparkClean(airAndFuel(setBuild(s, { ...boltOns(s.build), injIdx: 1 }))),
  // The bolt-ons are already on: correct the airflow from the log, then the spark.
  breathe: (s) => sparkClean(veFix(mafFix(veFix(mafFix(s), 2)), 2)),
  // 91, the Large compressor (COMPRESSOR_OPTS[2]) and 8 psi more, then a calibration for it.
  'big-turbo-91': (s) => sparkClean(reset(moreBoost(setBuild(s, { octaneIdx: 0, compressorIdx: 2 }), 8))),
  // E85 (OCTANE_OPTS[3]), 850 cc injectors (INJECTOR_OPTS[4]) and 6 psi more.
  'e85-gti': (s) => sparkClean(airAndFuel(reset(moreBoost(setBuild(s, { octaneIdx: 3, injIdx: 4 }), 6)))),
  // 3 psi more puts back what the altitude took.
  'mile-high': (s) => sparkClean(reset(moreBoost(s, 3))),
};
