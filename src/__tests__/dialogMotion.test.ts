import { describe, expect, it } from 'vitest';
import { dialogDurationMs } from '../shared/hooks/dialogMotion';

describe('dialog motion timing', () => {
  it.each([
    ['200ms', '.2s', 200],
    ['140ms', '.14s', 140],
    ['280ms', '.28s', 280],
    ['180ms', '.18s', 180],
    ['0ms', '0s', 0],
    ['1250ms', ' 1.25s ', 1250],
  ] as const)('converts %s and %s to the same Web Animations duration', (source, built, expected) => {
    expect(dialogDurationMs(source, 99)).toBe(expected);
    expect(dialogDurationMs(built, 99)).toBe(expected);
  });

  it.each(['', 'invalid', '-1s', '12px', '0.2'])('uses the fallback for "%s"', (value) => {
    expect(dialogDurationMs(value, 140)).toBe(140);
  });
});
