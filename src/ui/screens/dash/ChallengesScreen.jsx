/**
 * HOME > Challenges: SANDBOX's goals (challenges/challenges.js).
 *
 * Each card is a car and a target. START puts the challenge's car on the bench (asking
 * first if there is an engine on it already, because it replaces it), and the
 * challenge bar (ChallengeBar.jsx) carries GRADE and LEAVE while it runs. GRADE comes
 * back here, so the running card is where its last grade shows: every check, what the
 * car measured, and where in the game to see it for yourself (HOW_TO_SEE).
 */

import { Check, Trophy } from 'lucide-react';
import React, { useState } from 'react';

import { customerCar } from '../../career/cars.js';
import { HOW_TO_SEE } from '../../career/evaluate.js';
import { CHALLENGES } from '../../challenges/challenges.js';
import { BuildSection } from '../../components/BuildSection.jsx';
import { Button } from '../../primitives/Button.jsx';
import { ACTIONS } from '../../state/reducer.js';
import { useBuild, useChallenges, useSession } from '../../state/StoreProvider.jsx';

import styles from './ChallengesScreen.module.css';

/**
 * @param {object} props
 * @param {boolean} props.active whether this is HOME's open section
 * @param {(section: string) => void} props.onToggle opens or closes a HOME section
 * @returns {React.ReactElement}
 */
export function ChallengesScreen({ active, onToggle }) {
  const [challenges, dispatch] = useChallenges();
  const [session] = useSession();
  const [build] = useBuild();
  const [asking, setAsking] = useState(/** @type {string|null} */ (null));
  const passed = challenges.passed;

  /** @param {import('../../challenges/challenges.js').Challenge} c */
  const start = (c) => {
    setAsking(null);
    dispatch({ type: ACTIONS.START_CHALLENGE, id: c.id, car: customerCar(c.car, 'sandbox') });
  };

  return (
    <BuildSection
      active={active} onClick={() => onToggle('challenges')}
      icon={Trophy} label="Challenges"
      sub={`${passed.filter((id) => CHALLENGES.some((c) => c.id === id)).length} of ${CHALLENGES.length} passed`}
    >
      <p className={styles.intro}>A car and a target. START puts the car on your bench; GRADE, at the top of the screen, runs the pull and checks it.</p>
      <ul className={styles.list}>
        {CHALLENGES.map((c) => {
          const running = session.challenge === c.id;
          const grade = running && session.challengeGrade?.id === c.id ? session.challengeGrade : null;
          const done = passed.includes(c.id);
          return (
            <li key={c.id} className={styles.card} data-active={running || undefined}>
              <div className={styles.head}>
                <span className={styles.title}>{c.title}</span>
                {done && <span className={styles.passed}><Check size={13} aria-hidden="true" /> PASSED</span>}
                {running
                  ? <span className={styles.active}>ACTIVE</span>
                  : (
                    <Button size="sm" aria-label={`Start ${c.title}`} disabled={session.running}
                      onClick={() => (build.engineReady === false ? start(c) : setAsking(c.id))}>START</Button>
                  )}
              </div>
              <div className={styles.car}>{c.carName}</div>
              <p className={styles.goal}>{c.goal}</p>
              <ul className={styles.rules}>{c.checks.map((x) => <li key={x.label}>{x.label}</li>)}</ul>
              {asking === c.id && (
                <div className={styles.confirm} role="group" aria-label={`Start ${c.title}?`}>
                  <span>This replaces the engine on your bench.</span>
                  <Button size="sm" disabled={session.running} onClick={() => start(c)}>REPLACE MY ENGINE</Button>
                  <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>CANCEL</Button>
                </div>
              )}
              {grade && (
                <ul className={styles.grade} aria-label={`Last grade of ${c.title}`}>
                  {grade.results.map((x) => (
                    <li key={x.check.label} className={styles.result} data-pass={x.pass || undefined}>
                      <span className={styles.verdict}>{x.pass ? 'PASS' : 'NOT YET'}</span>
                      <span className={styles.label}>{x.check.label}</span>
                      <span className={styles.measured}>{x.measured}</span>
                      {!x.pass && HOW_TO_SEE[x.check.type] && <span className={styles.how}>How to see it: {HOW_TO_SEE[x.check.type]}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {done && <p className={styles.teaches}>{c.teaches}</p>}
            </li>
          );
        })}
      </ul>
    </BuildSection>
  );
}
