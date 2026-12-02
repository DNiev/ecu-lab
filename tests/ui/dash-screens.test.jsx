// @vitest-environment jsdom

/**
 * The four HOME screens, mounted on their own.
 *
 * `characterisation.test.jsx` and `session-store.test.jsx` already drive all of this
 * through the whole app, and they are the tests that say HOME still works. What they
 * cannot say is whether a screen is INDEPENDENT of the shell: every one of them
 * renders EcuLab, so a screen that had quietly kept reading a value the shell passes
 * down would look identical from there.
 *
 * These mount each screen with nothing but a store around it. A screen that needs the
 * shell to render fails here and only here — which is the property the split exists to
 * create, and the one a later extraction is most likely to erode.
 */

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { INJECTOR_OPTS } from '../../src/sim/index.js';
import { makeLiveState } from '../../src/sim/live.js';
import { ChallengesScreen } from '../../src/ui/screens/dash/ChallengesScreen.jsx';
import { HealthScreen } from '../../src/ui/screens/dash/HealthScreen.jsx';
import { LearnScreen } from '../../src/ui/screens/dash/LearnScreen.jsx';
import { LiveEcuPanel } from '../../src/ui/screens/dash/LiveEcuPanel.jsx';
import { LiveScreen } from '../../src/ui/screens/dash/LiveScreen.jsx';
import { RealCarScreen } from '../../src/ui/screens/dash/RealCarScreen.jsx';
import { StatsScreen } from '../../src/ui/screens/dash/StatsScreen.jsx';
import { CHALLENGES } from '../../src/ui/challenges/challenges.js';
import { ACTIONS } from '../../src/ui/state/reducer.js';
import { StoreProvider, useBuild, useSession } from '../../src/ui/state/StoreProvider.jsx';

afterEach(cleanup);

/**
 * Mounts a screen with a real store and nothing else — no shell, no route, no props
 * beyond the ones a screen is allowed to be given.
 * @param {React.ReactElement} node
 * @returns {ReturnType<typeof render>}
 */
function mount(node) {
  return render(<StoreProvider>{node}</StoreProvider>);
}

const noop = () => {};

/**
 * Mounts a screen inside a store that already holds a dyno result — StatsScreen's
 * last-pull tiles are gated on `session.result`, which no prop can stand in for.
 * Same probe-then-rerender shape as `mountWithResult` in dyno-screens.test.jsx.
 * @param {React.ReactElement} node
 * @returns {ReturnType<typeof render>}
 */
function mountWithResult(node) {
  /** @type {Function} */
  let dispatch;
  const Capture = () => {
    const [, d] = useSession();
    dispatch = d;
    return null;
  };
  const utils = render(<StoreProvider><Capture /></StoreProvider>);
  act(() => dispatch({
    type: ACTIONS.SET_SESSION_FIELD,
    field: 'result',
    value: { points: [], events: [], peakHp: 111, peakTq: 222 },
  }));
  utils.rerender(<StoreProvider><Capture />{node}</StoreProvider>);
  return utils;
}

describe('LiveScreen', () => {
  it('reads the live engine off the store rather than off a prop', () => {
    mount(
      <LiveScreen
        tachFullScaleRpm={7500}
        onStart={noop} onStop={noop} onToggleSound={noop} onTestSound={noop} onThrottle={noop}
      />,
    );
    // The engine's own state machine, straight from `session.live`: nothing above this
    // component told it the engine was off.
    expect(screen.getByText('Engine off. Start it to watch the ECU work in real time.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'START ENGINE' })).toBeTruthy();
    expect(screen.getByText('START THE ENGINE FIRST')).toBeTruthy();
  });

  it('is a page, not an accordion: the controls are there without opening anything', () => {
    // It used to be HOME's collapsible card moved to its own tab, which still read as a
    // HOME section and hid START behind one more tap. v4.8 laid it out as a page.
    mount(
      <LiveScreen
        tachFullScaleRpm={7500}
        onStart={noop} onStop={noop} onToggleSound={noop} onTestSound={noop} onThrottle={noop}
      />,
    );
    expect(screen.getByText('Live Engine').closest('button')).toBeNull();
    expect(screen.getByRole('button', { name: 'START ENGINE' })).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Engine speed' }).textContent).toBe('0');
  });

  it('opens and closes the throttle through the shell, which owns the ref the loop reads', () => {
    const onThrottle = vi.fn();
    mount(
      <LiveScreen
        tachFullScaleRpm={7500}
        onStart={noop} onStop={noop} onToggleSound={noop} onTestSound={noop} onThrottle={onThrottle}
      />,
    );
    const pad = screen.getByText('START THE ENGINE FIRST').parentElement;
    fireEvent.pointerDown(pad);
    fireEvent.pointerUp(pad);
    expect(onThrottle.mock.calls).toEqual([[100], [0]]);
  });
});

describe('LiveScreen injector readings with a staged port kit', () => {
  /** Mounts LIVE with `live.live` already holding a reading, as the engine loop would. */
  function mountReading(reading) {
    /** @type {Function} */
    let dispatch;
    const Capture = () => {
      const [, d] = useSession();
      dispatch = d;
      return null;
    };
    const node = (
      <LiveScreen
        tachFullScaleRpm={7500}
        onStart={noop} onStop={noop} onToggleSound={noop} onTestSound={noop} onThrottle={noop}
      />
    );
    const utils = render(<StoreProvider><Capture /></StoreProvider>);
    act(() => dispatch({
      type: ACTIONS.SET_SESSION_FIELD,
      field: 'live',
      value: { ...makeLiveState(), live: { timing: 12, knock: false, ...reading } },
    }));
    utils.rerender(<StoreProvider><Capture />{node}</StoreProvider>);
    return utils;
  }
  const gauge = (label) => screen.getByText(label).parentElement.textContent;

  it('reads the port bank\'s duty and pulse width when it is the busier one', () => {
    mountReading({ pw: 2.4, duty: 20, portPw: 17.7, portDuty: 96 });
    expect(gauge('DUTY')).toContain('96');
    expect(gauge('INJ PW')).toContain('17.7');
  });

  it('reads the direct bank when there is no kit (the port fields are zero)', () => {
    mountReading({ pw: 6.1, duty: 42, portPw: 0, portDuty: 0 });
    expect(gauge('DUTY')).toContain('42');
    expect(gauge('INJ PW')).toContain('6.1');
  });
});

describe('LiveEcuPanel data-log channels', () => {
  function FitKit() {
    const [, dispatch] = useBuild();
    return (
      <button type="button" onClick={() => {
        dispatch({ type: ACTIONS.SET_ENGINE_CONFIG_PATCH, patch: { injection: 'direct' } });
        dispatch({ type: ACTIONS.SET_BUILD_FIELD, field: 'portKit', value: { injIdx: INJECTOR_OPTS.findIndex((o) => o.cc === 1300), ecuInjectorCc: 1300 } });
      }}>fit kit</button>
    );
  }

  it('offers the port kit channels only once a kit is fitted', () => {
    mount(<><FitKit /><LiveEcuPanel /></>);
    expect(screen.queryByRole('button', { name: 'Port kit pulse width' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Port kit duty' })).toBeNull();
    fireEvent.click(screen.getByText('fit kit'));
    expect(screen.getByRole('button', { name: 'Port kit pulse width' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Port kit duty' })).toBeTruthy();
  });
});

describe('StatsScreen', () => {
  it('shows the career off the store, and says so when there is no pull to report', () => {
    mount(<StatsScreen active onToggle={noop} scores={null} />);
    expect(screen.getByText('BEST PULL')).toBeTruthy();
    expect(screen.getByText('TOTAL SCORE')).toBeTruthy();
    expect(screen.getByText(/No dyno pull logged yet/)).toBeTruthy();
  });

  it('reports which section it is when its header is clicked', () => {
    const onToggle = vi.fn();
    mount(<StatsScreen active={false} onToggle={onToggle} scores={null} />);
    fireEvent.click(screen.getByText('Sandbox Stats & Last Pull'));
    expect(onToggle).toHaveBeenCalledWith('stats');
  });

  // Fabricated figures, as in dyno-screens.test.jsx: no real scoring output for the
  // default engine lands on these.
  const scores = { pull: 4321, wasBest: true, tuning: { score: 91 }, engineer: { score: 12 } };

  it('heads the last-pull tiles plainly while they are still about the car on screen', () => {
    mountWithResult(<StatsScreen active onToggle={noop} scores={scores} />);
    expect(screen.getByText('LAST PULL')).toBeTruthy();
    expect(screen.queryByText(/HAS CHANGED/)).toBeNull();
  });

  it('says the build has changed rather than dropping the tiles or re-grading them', () => {
    // HOME has no room for a paragraph, so the heading IS the disclosure here. The
    // figures stay: they are the previous pull, which is the thing the player is
    // comparing against. What must never happen is showing them under a bare "LAST
    // PULL" as though they described the build now selected.
    mountWithResult(<StatsScreen active onToggle={noop} scores={scores} scoresStale />);
    expect(screen.getByText('LAST PULL · SETUP HAS CHANGED SINCE')).toBeTruthy();
    expect(screen.getByText('4321')).toBeTruthy();
  });
});

describe('HealthScreen', () => {
  it('meters the three components off the store', () => {
    mount(<HealthScreen active onToggle={noop} overallHealth={100} needsMafRecal={false} />);
    expect(screen.getAllByRole('meter')).toHaveLength(3);
    // The MAF warning belongs to the build, not to wear, so it is absent on a stock one.
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('raises the MAF warning when the shell says the plumbing moved', () => {
    mount(<HealthScreen active onToggle={noop} overallHealth={100} needsMafRecal />);
    expect(within(screen.getByRole('note')).getByText('FUEL')).toBeTruthy();
  });

  it('reports which section it is when its header is clicked', () => {
    const onToggle = vi.fn();
    mount(<HealthScreen active={false} onToggle={onToggle} overallHealth={100} needsMafRecal={false} />);
    fireEvent.click(screen.getByText('Engine Health'));
    expect(onToggle).toHaveBeenCalledWith('health');
  });
});

describe('LearnScreen', () => {
  it('renders the guide with no store read at all', () => {
    // Deliberately NOT wrapped in a store: this screen is constant, and a store read
    // creeping into it is exactly what would put it back in the 20 Hz re-render path.
    render(<LearnScreen active onToggle={noop} />);
    expect(screen.getByText('PART 1 · FUNDAMENTALS')).toBeTruthy();
    expect(screen.getByText('PART 3 · THE TUNING PROCESS')).toBeTruthy();
  });

  it('is memoised, so a live-engine tick does not walk all thirty-nine articles', () => {
    // A performance contract with no other observable effect: with the memo in place
    // React skips this subtree when its props have not changed, and without it there
    // is no rendered difference to assert on — only twenty needless passes a second
    // over the largest block of markup on the tab. Asserting the wrapper is the only
    // way to notice the memo being dropped.
    //
    // The memo is only worth anything while `onToggle` stays referentially stable; see
    // `toggleDashSection` in EcuLab.jsx, which is written the way it is for this.
    expect(LearnScreen.$$typeof).toBe(Symbol.for('react.memo'));
  });

  it('reports which section it is when its header is clicked', () => {
    const onToggle = vi.fn();
    render(<LearnScreen active={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByText('Learn How It Works'));
    expect(onToggle).toHaveBeenCalledWith('learn');
  });
});

describe('RealCarScreen', () => {
  it('carries the reference build\'s real-world articles and names its own section', () => {
    const onToggle = vi.fn();
    render(<RealCarScreen active onToggle={onToggle} />);
    for (const title of [
      'What the tables are called on real software',
      'A real tuning session, in order',
      'Reading a real log — it is messier than this one',
      'What this simulator cannot teach you',
    ]) expect(screen.getByText(title)).toBeTruthy();
    fireEvent.click(screen.getByText('Taking It To A Real Car'));
    expect(onToggle).toHaveBeenCalledWith('realcar');
  });
});

describe('the Learn guide', () => {
  it('opens its maths part with the reference build\'s plain-English symbol key', () => {
    render(<LearnScreen active onToggle={() => {}} />);
    expect(screen.getByText('Symbol key — plain-English version')).toBeTruthy();
  });

  it('explains what the dyno\'s two numbers are before its reading list', () => {
    render(<LearnScreen active onToggle={() => {}} />);
    expect(screen.getByText('37. Horsepower and torque: two views of one number')).toBeTruthy();
    expect(screen.getByText('38. Further reading on engine management')).toBeTruthy();
    expect(screen.getByText('39. What this simulator simplifies')).toBeTruthy();
  });
});

describe('ChallengesScreen', () => {
  /** A probe that hands the test the store's dispatch, as mountWithResult does. */
  function mountWithDispatch(node) {
    /** @type {Function} */
    let dispatch;
    const Capture = () => {
      const [, d] = useSession();
      dispatch = d;
      return null;
    };
    const utils = render(<StoreProvider><Capture />{node}</StoreProvider>);
    return { ...utils, dispatch: (a) => act(() => dispatch(a)) };
  }

  it('lists every challenge, with its car and goal', () => {
    mount(<ChallengesScreen active onToggle={noop} />);
    for (const c of CHALLENGES) {
      expect(screen.getByText(c.title)).toBeTruthy();
      expect(screen.getByText(c.goal)).toBeTruthy();
      expect(screen.getByRole('button', { name: `Start ${c.title}` })).toBeTruthy();
    }
  });

  it('toggles its own section', () => {
    const onToggle = vi.fn();
    mount(<ChallengesScreen active={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: /Challenges/ }));
    expect(onToggle).toHaveBeenCalledWith('challenges');
  });

  it('asks before replacing an engine on the bench, and CANCEL changes nothing', () => {
    mount(<ChallengesScreen active onToggle={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start A mile high' }));
    expect(screen.getByText('This replaces the engine on your bench.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(screen.queryByText('This replaces the engine on your bench.')).toBeNull();
    expect(screen.queryByText('ACTIVE')).toBeNull();
  });

  it('starts once confirmed, and shows the last grade on the running card', () => {
    const { dispatch } = mountWithDispatch(<ChallengesScreen active onToggle={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start A mile high' }));
    fireEvent.click(screen.getByRole('button', { name: 'REPLACE MY ENGINE' }));
    expect(screen.getByText('ACTIVE')).toBeTruthy();
    const c = CHALLENGES.find((x) => x.id === 'mile-high');
    dispatch({
      type: ACTIONS.CHALLENGE_GRADED, id: 'mile-high', verdict: 'fail',
      results: c.checks.map((check) => ({ check, pass: check.kind !== 'complaint', measured: check.kind === 'complaint' ? '211 whp; 240 needed' : 'fine' })),
    });
    expect(screen.getByText('NOT YET')).toBeTruthy();
    expect(screen.getByText('211 whp; 240 needed')).toBeTruthy();
  });

  it('ticks a passed challenge', () => {
    const { dispatch } = mountWithDispatch(<ChallengesScreen active onToggle={noop} />);
    dispatch({ type: ACTIONS.RESTORE_CHALLENGES, challenges: { passed: ['breathe'] } });
    expect(screen.getByText('PASSED')).toBeTruthy();
    expect(screen.getByText(CHALLENGES.find((x) => x.id === 'breathe').teaches)).toBeTruthy();
  });
});
