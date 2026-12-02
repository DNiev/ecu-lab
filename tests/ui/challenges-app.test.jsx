// @vitest-environment jsdom

/**
 * Sandbox challenges in the whole app: START from HOME puts the car on the bench and
 * the challenge bar on the screen, GRADE runs the real grader and brings the result
 * back to HOME, LEAVE takes the bar away, and the ticks come back from the save.
 */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { saveChallenges } from '../../src/storage.js';
import EcuLab from '../../src/ui/EcuLab.jsx';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const hadResizeObserver = 'ResizeObserver' in window;
if (!hadResizeObserver) window.ResizeObserver = ResizeObserverStub;
afterAll(() => {
  if (!hadResizeObserver) delete window.ResizeObserver;
});

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '#/dash/challenges';
});

const bar = () => screen.queryByRole('region', { name: 'Challenge' });

describe('sandbox challenges in the app', () => {
  it('starts straight away on an empty bench, shows the bar, and LEAVE takes it away', async () => {
    render(<EcuLab blankStart />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start A mile high' }));
    expect(screen.queryByText('This replaces the engine on your bench.')).toBeNull();
    expect(within(bar()).getByText('A mile high')).toBeTruthy();
    fireEvent.click(within(bar()).getByRole('button', { name: 'LEAVE' }));
    expect(bar()).toBeNull();
  });

  it('asks first once the bench has an engine, and CANCEL keeps the running challenge', async () => {
    render(<EcuLab blankStart />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start A mile high' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Pump-gas V8' }));
    expect(screen.getByText('This replaces the engine on your bench.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(within(bar()).getByText('A mile high')).toBeTruthy();
  });

  it('GRADE runs the grader and shows every check on HOME', async () => {
    render(<EcuLab blankStart />);
    fireEvent.click(await screen.findByRole('button', { name: 'Start Pump-gas V8' }));
    window.location.hash = '#/tune/spark';
    // hashchange is asynchronous: wait for the app to leave HOME before grading from elsewhere.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Start A mile high' })).toBeNull());
    fireEvent.click(within(bar()).getByRole('button', { name: 'GRADE' }));
    await waitFor(() => expect(window.location.hash).toBe('#/dash/challenges'));
    const grade = await screen.findByRole('list', { name: 'Last grade of Pump-gas V8' });
    expect(within(grade).getByText('325 whp; 360 needed')).toBeTruthy();
    expect(within(grade).getAllByText('NOT YET').length).toBeGreaterThan(0);
  }, 30_000);

  it('brings back the ticks from the save', async () => {
    await saveChallenges({ passed: ['breathe'] });
    render(<EcuLab blankStart />);
    expect(await screen.findByText('PASSED')).toBeTruthy();
  });
});
