import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareAppPayload,
  shouldPromptForReview,
} from './growthHelpers';

describe('shouldPromptForReview', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');

  it('returns false before user reaches export or shift milestones', () => {
    assert.equal(
      shouldPromptForReview({
        completedExports: 1,
        totalEntries: 4,
        lastPromptAt: null,
        promptCount: 0,
        now,
      }),
      false
    );
  });

  it('returns true once user reaches 2 completed exports or 5 logged entries', () => {
    assert.equal(
      shouldPromptForReview({
        completedExports: 2,
        totalEntries: 1,
        lastPromptAt: null,
        promptCount: 0,
        now,
      }),
      true
    );
    assert.equal(
      shouldPromptForReview({
        completedExports: 0,
        totalEntries: 5,
        lastPromptAt: null,
        promptCount: 0,
        now,
      }),
      true
    );
  });

  it('respects 60-day cooldown and maximum 3 prompts guard', () => {
    assert.equal(
      shouldPromptForReview({
        completedExports: 3,
        totalEntries: 10,
        lastPromptAt: '2026-11-15T12:00:00.000Z', // 36 days ago
        promptCount: 1,
        now,
      }),
      false
    );
    assert.equal(
      shouldPromptForReview({
        completedExports: 3,
        totalEntries: 10,
        lastPromptAt: '2026-10-01T12:00:00.000Z', // 81 days ago
        promptCount: 1,
        now,
      }),
      true
    );
    assert.equal(
      shouldPromptForReview({
        completedExports: 5,
        totalEntries: 20,
        lastPromptAt: '2025-01-01T12:00:00.000Z',
        promptCount: 3,
        now,
      }),
      false
    );
  });
});

describe('buildShareAppPayload', () => {
  it('returns localized share messages for de and en', () => {
    const deShare = buildShareAppPayload('de', 'https://play.google.com/store/apps/details?id=com.arbeitszeitrechner.app');
    const enShare = buildShareAppPayload('en', null);

    assert.match(deShare.message, /Arbeitszeit Rechner/);
    assert.match(deShare.message, /com\.arbeitszeitrechner\.app/);
    assert.match(enShare.message, /Arbeitszeit Rechner/);
  });
});
