/**
 * The challenge on the bench, pinned to the top of SANDBOX while it runs, in the slot
 * the career's job ticket uses (AppShell's `banner`). GRADE runs career's grader on
 * the car as it stands and shows the result on HOME › CHALLENGES; LEAVE ends the
 * challenge and leaves the car on the bench.
 */

import { Trophy } from 'lucide-react';
import React from 'react';

import { Button } from '../primitives/Button.jsx';

import styles from './ChallengeBar.module.css';

/**
 * @param {object} props
 * @param {import('./challenges.js').Challenge} props.challenge
 * @param {boolean} props.running whether a pull is running: grading waits for it
 * @param {() => void} props.onGrade
 * @param {() => void} props.onLeave
 * @returns {React.ReactElement}
 */
export function ChallengeBar({ challenge, running, onGrade, onLeave }) {
  return (
    <section className={styles.bar} aria-label="Challenge">
      <Trophy size={14} aria-hidden="true" className={styles.icon} />
      <span className={styles.tag}>CHALLENGE</span>
      <span className={styles.title}>{challenge.title}</span>
      <Button size="sm" onClick={onGrade} disabled={running}>GRADE</Button>
      <Button size="sm" variant="ghost" onClick={onLeave}>LEAVE</Button>
    </section>
  );
}
