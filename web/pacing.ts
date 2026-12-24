/** Measured frame pacing (V6 SmoothFrame / ZeroLag). No synthetic frames. */

/** Count frames presented later than `budgetMs` after their expected display time. */
export function countLateFrames(
  samples: ReadonlyArray<{ expected: number; presented: number }>,
  budgetMs: number,
): number {
  return samples.filter(
    (s) =>
      Number.isFinite(s.expected) &&
      Number.isFinite(s.presented) &&
      s.presented - s.expected > budgetMs,
  ).length;
}

/** Max observed lateness in ms, or null when none was recorded. */
export function maxLateMs(
  samples: ReadonlyArray<{ expected: number; presented: number }>,
): number | null {
  let worst: number | null = null;
  for (const s of samples) {
    if (!Number.isFinite(s.expected) || !Number.isFinite(s.presented)) continue;
    const delta = s.presented - s.expected;
    if (worst === null || delta > worst) worst = delta;
  }
  return worst;
}

export function pushPacingSample(
  buffer: Array<{ expected: number; presented: number }>,
  sample: { expected: number; presented: number },
  max = 120,
): void {
  buffer.push(sample);
  if (buffer.length > max) buffer.shift();
}
