/**
 * Pure, framework-agnostic privacy-safe analytics core.
 * Strictly allowlists primitive properties so PII (names, emails, notes,
 * hourly rates, earnings, employer/project names) can never leave the device.
 */

import type { EntryType } from '../store/useTimeStore';
import type { Theme } from '../store/useSettingsStore';
import type { Language } from './i18n';

export type ReviewPromptTrigger = 'report_exported' | 'shift_milestone';
export type EmptyAnalyticsPayload = Record<never, never>;

export type AppLogMessage =
  | 'analytics initialized'
  | 'backup export completed'
  | 'backup export failed'
  | 'backup import completed'
  | 'backup import rejected as invalid';

export interface AnalyticsEventPayloadMap {
  app_opened: {
    language: Language;
    theme: Theme;
    enable_timer: boolean;
    reminder_enabled: boolean;
    project_count: number;
  };
  shift_logged: {
    method: 'manual' | 'timer' | 'copy_previous';
    entry_type: EntryType;
    has_notes: boolean;
  };
  job_created: {
    source: 'entry_modal' | 'settings';
  };
  report_exported: {
    format: 'pdf' | 'csv';
    custom_name: boolean;
    include_earnings: boolean;
    entry_count: number;
  };
  backup_exported: EmptyAnalyticsPayload;
  backup_imported: EmptyAnalyticsPayload;
  reminder_toggled: {
    enabled: boolean;
  };
  review_prompt_triggered: {
    trigger: ReviewPromptTrigger;
  };
  app_shared: {
    source: 'settings';
  };
}

export type AnalyticsEvent = keyof AnalyticsEventPayloadMap;
export type AnalyticsPrimitive = string | number | boolean;
export type AnalyticsProperties = Record<string, AnalyticsPrimitive>;

const EVENT_PROPERTY_ALLOWLIST: {
  [E in AnalyticsEvent]: ReadonlyArray<Extract<keyof AnalyticsEventPayloadMap[E], string>>;
} = {
  app_opened: ['language', 'theme', 'enable_timer', 'reminder_enabled', 'project_count'],
  shift_logged: ['method', 'entry_type', 'has_notes'],
  job_created: ['source'],
  report_exported: ['format', 'custom_name', 'include_earnings', 'entry_count'],
  backup_exported: [],
  backup_imported: [],
  reminder_toggled: ['enabled'],
  review_prompt_triggered: ['trigger'],
  app_shared: ['source'],
};

const ALLOWED_LOG_ATTRIBUTES: readonly string[] = ['opt_in'];

const STRIPPED_SDK_PROPERTY_KEYS: readonly string[] = [
  '$device_name',
  '$device_manufacturer',
  '$device_model',
  '$locale',
  '$timezone',
  '$exception_steps',
];

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function scrubExceptionList(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map(item => {
    if (!isPlainRecord(item) || typeof item.value !== 'string') return item;
    return {
      ...item,
      value: item.value.replace(EMAIL_PATTERN, '[redacted]'),
    };
  });
}

function pickAllowedPrimitives(
  allowedKeys: readonly string[],
  rawProps?: Record<string, unknown>
): AnalyticsProperties {
  if (!rawProps) return {};

  const cleaned: AnalyticsProperties = {};
  for (const key of allowedKeys) {
    if (!Object.prototype.hasOwnProperty.call(rawProps, key)) continue;
    const value = rawProps[key];

    if (typeof value === 'boolean') {
      cleaned[key] = value;
    } else if (typeof value === 'number') {
      if (Number.isFinite(value)) {
        cleaned[key] = value;
      }
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        cleaned[key] = trimmed;
      }
    }
  }

  return cleaned;
}

/**
 * Strips any unapproved keys, nested objects, non-finite numbers, and blank
 * strings so only safe allowlisted primitive properties are emitted.
 */
export function sanitizeAnalyticsProps(
  event: AnalyticsEvent,
  rawProps?: Record<string, unknown>
): AnalyticsProperties {
  return pickAllowedPrimitives(EVENT_PROPERTY_ALLOWLIST[event], rawProps);
}

/**
 * Allowlists primitive diagnostic log attributes so PII or backup file contents
 * cannot leak through structured logger calls.
 */
export function sanitizeLogAttributes(
  rawAttrs?: Record<string, unknown>
): AnalyticsProperties {
  return pickAllowedPrimitives(ALLOWED_LOG_ATTRIBUTES, rawAttrs);
}

/**
 * Final outbound telemetry gate used by PostHog `before_send`. Drops all events
 * (including autocaptured `$exception` payloads) when analytics are disabled,
 * and scrubs device/locale/breadcrumb keys plus emails inside `$exception_list`.
 */
export function filterBeforeSendEvent<
  T extends { event: string; properties?: Record<string, unknown> }
>(event: T, isEnabled: boolean): T | null {
  if (!isEnabled) return null;
  if (!event.properties) return event;

  const nextProperties: Record<string, unknown> = { ...event.properties };
  for (const key of STRIPPED_SDK_PROPERTY_KEYS) {
    delete nextProperties[key];
  }
  if (Object.prototype.hasOwnProperty.call(nextProperties, '$exception_list')) {
    nextProperties.$exception_list = scrubExceptionList(nextProperties.$exception_list);
  }

  const clone = { ...event };
  clone.properties = nextProperties as T['properties'];
  return clone;
}

export interface AnalyticsTrackerDeps {
  isEnabled: () => boolean;
  send: (event: AnalyticsEvent, props: AnalyticsProperties) => void;
}

export interface AnalyticsTracker {
  track: (event: AnalyticsEvent, rawProps?: Record<string, unknown>) => boolean;
}

/**
 * Builds a fail-safe analytics tracker that checks user opt-in, strips PII,
 * and catches adapter exceptions so telemetry never disrupts UI workflows.
 */
export function createAnalyticsTracker(deps: AnalyticsTrackerDeps): AnalyticsTracker {
  return {
    track: (event: AnalyticsEvent, rawProps?: Record<string, unknown>): boolean => {
      try {
        if (!deps.isEnabled()) return false;
        const safeProps = sanitizeAnalyticsProps(event, rawProps);
        deps.send(event, safeProps);
        return true;
      } catch {
        return false;
      }
    },
  };
}
