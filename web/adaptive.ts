/**
 * CastFlow adaptive quality (SmoothFrame / AdaptiveLatency).
 * Steps bitrate, resolution and frame rate down together when the measured
 * encode rate or network cannot sustain the target, with hysteresis to avoid
 * oscillation. Pure: no browser APIs, fully unit-testable.
 */

export interface QualityState {
  /** 0 = requested profile; higher = more conservative. */
  level: number;
  stable: number;
  badStreak: number;
}

export interface QualityInput {
  targetFps: number;
  measuredEncodeFps: number | null;
  /** fractionLost from RTCP (0..1) */
  loss: number;
  /** jitter in seconds from RTCP */
  jitterSec: number;
  /** encoder queue delay in milliseconds */
  queueDelayMs?: number;
  maxLevel?: number;
}

export interface QualityDecision {
  level: number;
  fps: number;
  maxBitrateBps: number;
  scaleResolutionDownBy: number;
  reason: string | null;
}

export const BITRATE_STEPS = [12e6, 8e6, 4e6, 2e6] as const;
export const SCALE_STEPS = [1, 1.25, 1.5, 2] as const;
export const FPS_STEPS = [120, 90, 60, 45, 30, 24] as const;

export function initialQuality(): QualityState {
  return { level: 0, stable: 0, badStreak: 0 };
}

/** Largest ladder FPS <= targetFps, or smallest ladder value if below 24. */
export function ladderFps(targetFps: number): number {
  const candidates = FPS_STEPS.filter((value) => value <= targetFps);
  return candidates.length ? Math.max(...candidates) : 24;
}

export function qualityAt(
  level: number,
  targetFps: number,
  requestedBitrateBps: number,
): QualityDecision {
  const index = Math.min(level, BITRATE_STEPS.length - 1);
  const fps =
    level === 0
      ? targetFps
      : Math.min(ladderFps(targetFps), FPS_STEPS[Math.min(level + 1, FPS_STEPS.length - 1)]!);
  return {
    level: index,
    fps,
    maxBitrateBps: Math.min(requestedBitrateBps, BITRATE_STEPS[index]),
    scaleResolutionDownBy: SCALE_STEPS[index],
    reason: null,
  };
}

export function adaptQuality(
  state: QualityState,
  input: QualityInput,
): { state: QualityState; decision: QualityDecision } {
  const maxLevel = Math.min(input.maxLevel ?? BITRATE_STEPS.length - 1, BITRATE_STEPS.length - 1);
  const networkBad = input.loss > 0.02 || input.jitterSec > 0.05;
  const encoderStarved =
    input.measuredEncodeFps !== null &&
    input.targetFps > 30 &&
    input.measuredEncodeFps < input.targetFps * 0.7;

  if (networkBad || encoderStarved) {
    const badStreak = state.badStreak + 1;
    // Need 3 consecutive bad polls before stepping down (avoid jitter).
    if (badStreak >= 3 && state.level < maxLevel) {
      const level = state.level + 1;
      return {
        state: { level, stable: 0, badStreak: 0 },
        decision: {
          ...qualityAt(level, input.targetFps, BITRATE_STEPS[0]),
          reason: networkBad ? "network loss/jitter" : "encoder below target FPS",
        },
      };
    }
    return { state: { ...state, badStreak, stable: 0 }, decision: qualityAt(state.level, input.targetFps, BITRATE_STEPS[0]) };
  }

  const stable = state.stable + 1;
  // 30 stable polls (~30 s) before recovering one step.
  if (stable >= 30 && state.level > 0) {
    const level = state.level - 1;
    return {
      state: { level, stable: 0, badStreak: 0 },
      decision: { ...qualityAt(level, input.targetFps, BITRATE_STEPS[0]), reason: "conditions recovered" },
    };
  }
  return {
    state: { ...state, stable, badStreak: 0 },
    decision: qualityAt(state.level, input.targetFps, BITRATE_STEPS[0]),
  };
}
