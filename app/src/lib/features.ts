import { isAIConfigured } from './ai';

/**
 * Features hidden to keep Assisy focused on capture, plan, do and review.
 * Their saved data is left untouched, so setting a flag to true restores the
 * feature with everything the user had.
 */
interface FeatureFlags {
  /** Article reader, plus its results in search, goals and the weekly review. */
  feed: boolean;
  /** Weight, waist and other measurements on the Habits page. */
  bodyMetrics: boolean;
  /** Pomodoro timer in the menu. */
  focusTimer: boolean;
  /**
   * AI beyond the three kept: morning briefing, task breakdown, weekly review.
   * Includes the check-in reflection and the mood trend it feeds.
   */
  extraAI: boolean;
}

export const FEATURES: FeatureFlags = {
  feed: false,
  bodyMetrics: false,
  focusTimer: false,
  extraAI: false,
};

export function isExtraAIEnabled(): boolean {
  return FEATURES.extraAI && isAIConfigured();
}
