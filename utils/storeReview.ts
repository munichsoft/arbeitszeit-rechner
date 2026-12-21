import * as StoreReview from 'expo-store-review';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { trackEvent } from './analytics';
import type { ReviewPromptTrigger } from './analyticsCore';
import { shouldPromptForReview } from './growthHelpers';

let isReviewCheckInFlight = false;

function hasReviewEligibilityNow(): boolean {
  const {
    reportExportCount,
    lastReviewPromptAt,
    reviewPromptCount,
  } = useSettingsStore.getState();

  const completedEntriesCount = useTimeStore
    .getState()
    .entries.filter(entry => entry.endTime !== null).length;

  return shouldPromptForReview({
    completedExports: reportExportCount ?? 0,
    totalEntries: completedEntriesCount,
    lastPromptAt: lastReviewPromptAt ?? null,
    promptCount: reviewPromptCount ?? 0,
  });
}

/**
 * Checks activation milestones and cooldown rules with an in-flight mutex,
 * marks the prompt timestamp before presenting the OS sheet to prevent concurrent
 * duplicate triggers, and invokes the native in-app review prompt when available.
 * Never rejects.
 */
export async function maybeRequestStoreReview(
  trigger: ReviewPromptTrigger
): Promise<boolean> {
  if (isReviewCheckInFlight) return false;
  isReviewCheckInFlight = true;

  try {
    if (!hasReviewEligibilityNow()) return false;

    const isAvailable = await StoreReview.isAvailableAsync();
    if (!isAvailable || !hasReviewEligibilityNow()) return false;

    useSettingsStore.getState().markReviewPrompted(new Date().toISOString());
    await StoreReview.requestReview();
    trackEvent('review_prompt_triggered', { trigger });
    return true;
  } catch {
    return false;
  } finally {
    isReviewCheckInFlight = false;
  }
}

/**
 * Triggers the milestone review eligibility check only when a timer shift
 * actually saved (i.e. not discarded as a <60s ghost entry).
 */
export function notifyShiftCompletedReview(saved: boolean): void {
  if (saved) {
    void maybeRequestStoreReview('shift_milestone');
  }
}
