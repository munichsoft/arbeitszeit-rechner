import type { Language } from './i18n';

export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.arbeitszeitrechner.app';

const MIN_EXPORTS_FOR_REVIEW = 2;
const MIN_ENTRIES_FOR_REVIEW = 5;
const REVIEW_COOLDOWN_DAYS = 60;
const MAX_REVIEW_PROMPTS = 3;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ReviewEligibilityInput {
  completedExports: number;
  totalEntries: number;
  lastPromptAt: string | null;
  promptCount: number;
  now?: Date;
}

export interface ShareAppPayload {
  title: string;
  message: string;
}

/**
 * Determines whether the user has hit an activation milestone and respects
 * both the 60-day cooldown and the lifetime 3-prompt cap.
 */
export function shouldPromptForReview(input: ReviewEligibilityInput): boolean {
  if (input.promptCount >= MAX_REVIEW_PROMPTS) {
    return false;
  }

  const reachedMilestone =
    input.completedExports >= MIN_EXPORTS_FOR_REVIEW ||
    input.totalEntries >= MIN_ENTRIES_FOR_REVIEW;

  if (!reachedMilestone) {
    return false;
  }

  if (input.lastPromptAt !== null) {
    const lastMs = Date.parse(input.lastPromptAt);
    if (!Number.isFinite(lastMs)) {
      return false;
    }
    const nowMs = (input.now ?? new Date()).getTime();
    const elapsedDays = (nowMs - lastMs) / MS_PER_DAY;
    if (elapsedDays < REVIEW_COOLDOWN_DAYS) {
      return false;
    }
  }

  return true;
}

/**
 * Builds the localized bilingual share payload used by the Settings CTA.
 */
export function buildShareAppPayload(
  language: Language,
  storeLink?: string | null
): ShareAppPayload {
  const normalizedUrl = storeLink?.trim() ? storeLink.trim() : null;

  if (language === 'de') {
    const baseMessage =
      'Ich erfasse meine Arbeitszeiten und Berichte mit „Arbeitszeit Rechner“ – komplett offline auf dem Gerät und mit ArbZG-Prüfung.';
    return {
      title: 'Arbeitszeit Rechner empfehlen',
      message: normalizedUrl ? `${baseMessage}\n\n${normalizedUrl}` : baseMessage,
    };
  }

  const baseMessage =
    'I track my work hours and create PDF/CSV timesheets with "Arbeitszeit Rechner" – offline-first and with German labor law checks.';
  return {
    title: 'Recommend Arbeitszeit Rechner',
    message: normalizedUrl ? `${baseMessage}\n\n${normalizedUrl}` : baseMessage,
  };
}
