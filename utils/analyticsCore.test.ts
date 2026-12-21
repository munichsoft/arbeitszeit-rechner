import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAnalyticsTracker,
  filterBeforeSendEvent,
  sanitizeAnalyticsProps,
  sanitizeLogAttributes,
} from './analyticsCore';

describe('sanitizeAnalyticsProps', () => {
  it('keeps allowlisted primitive properties and strips PII or unapproved keys', () => {
    const cleaned = sanitizeAnalyticsProps('shift_logged', {
      method: 'manual',
      entry_type: 'work',
      has_notes: true,
      notes: 'Secret patient notes',
      userName: 'Anna',
      userEmail: 'anna@example.com',
      hourlyRate: 28,
      client: 'Clinic',
      nested: { foo: 'bar' },
    });

    assert.deepEqual(cleaned, {
      method: 'manual',
      entry_type: 'work',
      has_notes: true,
    });
  });

  it('drops non-finite numbers and empty strings while preserving booleans and valid numbers', () => {
    const cleaned = sanitizeAnalyticsProps('report_exported', {
      format: 'pdf',
      custom_name: false,
      include_earnings: true,
      entry_count: 12,
      project_count: Number.NaN,
      source: '   ',
    });

    assert.deepEqual(cleaned, {
      format: 'pdf',
      custom_name: false,
      include_earnings: true,
      entry_count: 12,
    });
  });

  it('strips all properties from zero-property events such as backup_exported', () => {
    const cleaned = sanitizeAnalyticsProps('backup_exported', {
      userName: 'Max',
      notes: 'Backup details',
      enabled: true,
    });

    assert.deepEqual(cleaned, {});
  });
});

describe('createAnalyticsTracker', () => {
  it('does not call adapter when analytics is disabled', () => {
    const sent: Array<{ event: string; props: Record<string, string | number | boolean> }> = [];
    const tracker = createAnalyticsTracker({
      isEnabled: () => false,
      send: (event, props) => {
        sent.push({ event, props });
      },
    });

    const result = tracker.track('app_opened', { language: 'de', theme: 'system' });
    assert.equal(result, false);
    assert.equal(sent.length, 0);
  });

  it('sanitizes properties and delegates to adapter when enabled', () => {
    const sent: Array<{ event: string; props: Record<string, string | number | boolean> }> = [];
    const tracker = createAnalyticsTracker({
      isEnabled: () => true,
      send: (event, props) => {
        sent.push({ event, props });
      },
    });

    const result = tracker.track('job_created', {
      source: 'entry_modal',
      notes: 'Must not leak',
    });

    assert.equal(result, true);
    assert.deepEqual(sent, [
      {
        event: 'job_created',
        props: { source: 'entry_modal' },
      },
    ]);
  });

  it('swallows adapter errors cleanly so analytics never breaks user flows', () => {
    const tracker = createAnalyticsTracker({
      isEnabled: () => true,
      send: () => {
        throw new Error('Network failure');
      },
    });

    assert.doesNotThrow(() => {
      const ok = tracker.track('backup_exported');
      assert.equal(ok, false);
    });
  });
});

describe('sanitizeLogAttributes', () => {
  it('keeps allowlisted primitives and drops unapproved or PII attributes', () => {
    const cleaned = sanitizeLogAttributes({
      opt_in: true,
      notes: 'Private backup data',
      userEmail: 'max@example.com',
      empty: '   ',
      badNum: Number.POSITIVE_INFINITY,
    });

    assert.deepEqual(cleaned, {
      opt_in: true,
    });
  });
});

describe('filterBeforeSendEvent', () => {
  it('drops all events including $exception when analytics are disabled', () => {
    const filtered = filterBeforeSendEvent(
      {
        event: '$exception',
        properties: { $exception_type: 'TypeError' },
      },
      false
    );

    assert.equal(filtered, null);
  });

  it('strips sensitive SDK metadata fields and redacts emails in $exception_list when enabled', () => {
    const filtered = filterBeforeSendEvent(
      {
        event: '$exception',
        properties: {
          $exception_type: 'Error',
          $device_name: "Anna's iPhone",
          $locale: 'de-DE',
          $timezone: 'Europe/Berlin',
          $exception_steps: [{ $message: 'step' }],
          $exception_list: [
            { type: 'Error', value: 'Failed for anna@example.com during sync' },
          ],
        },
      },
      true
    );

    assert.deepEqual(filtered, {
      event: '$exception',
      properties: {
        $exception_type: 'Error',
        $exception_list: [
          { type: 'Error', value: 'Failed for [redacted] during sync' },
        ],
      },
    });
  });
});
