import PostHog from 'posthog-react-native';
import type { PostHogEventProperties } from '@posthog/core';
import {
  createAnalyticsTracker,
  type AnalyticsEvent,
  type AnalyticsEventPayloadMap,
  type AnalyticsProperties,
  type AnalyticsTracker,
} from './analyticsCore';

const DEFAULT_POSTHOG_EU_HOST = 'https://eu.i.posthog.com';

let posthogClient: PostHog | null = null;
let analyticsOptIn = false;
let analyticsInitialized = false;

function getPostHogConfig(): { apiKey: string; host: string } | null {
  const apiKey = process.env.EXPO_PUBLIC_POSTHOG_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  const host = process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_POSTHOG_EU_HOST;
  return { apiKey, host };
}

function toPostHogProperties(props: AnalyticsProperties): PostHogEventProperties {
  const out: PostHogEventProperties = {};
  for (const [key, value] of Object.entries(props)) {
    out[key] = value;
  }
  return out;
}

function getOrCreateClient(optIn: boolean): PostHog | null {
  if (posthogClient) return posthogClient;
  if (!optIn) return null;
  const config = getPostHogConfig();
  if (!config) return null;

  posthogClient = new PostHog(config.apiKey, {
    host: config.host,
    personProfiles: 'never',
    disableGeoip: true,
    enableSessionReplay: false,
    disableSurveys: true,
    preloadFeatureFlags: false,
    disableRemoteFeatureFlags: true,
    captureAppLifecycleEvents: false,
    setDefaultPersonProperties: false,
    errorTracking: {
      autocapture: {
        uncaughtExceptions: true,
        unhandledRejections: true,
      },
    },
    customAppProperties: properties => ({
      $app_version: properties.$app_version ?? null,
      $app_build: properties.$app_build ?? null,
      $os_name: properties.$os_name ?? null,
      $os_version: properties.$os_version ?? null,
      $device_type: properties.$device_type ?? null,
    }),
    defaultOptIn: true,
    logs: {
      serviceName: 'arbeitszeit-rechner',
      environment: __DEV__ ? 'development' : 'production',
    },
  });

  return posthogClient;
}

async function applySdkConsent(client: PostHog, enabled: boolean): Promise<void> {
  if (enabled) {
    await client.optIn();
  } else {
    await client.optOut();
  }
}

const tracker: AnalyticsTracker = createAnalyticsTracker({
  isEnabled: () => analyticsInitialized && analyticsOptIn && getPostHogConfig() !== null,
  send: (event: AnalyticsEvent, props: AnalyticsProperties): void => {
    const client = getOrCreateClient(analyticsOptIn);
    if (!client) return;
    client.capture(event, toPostHogProperties(props));
  },
});

/**
 * Initializes the anonymous EU PostHog client when configured and opted in.
 * Avoids instantiating PostHog (and any remote-config request) while opted out
 * or when `EXPO_PUBLIC_POSTHOG_API_KEY` is unset.
 */
export async function initAnalytics(optIn = true): Promise<void> {
  analyticsOptIn = optIn;
  analyticsInitialized = true;
  if (__DEV__ && !getPostHogConfig()) {
    console.error(
      'EXPO_PUBLIC_POSTHOG_API_KEY variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once EXPO_PUBLIC_POSTHOG_API_KEY is configured'
    );
  }
  try {
    const client = getOrCreateClient(optIn);
    if (!client) return;
    await applySdkConsent(client, optIn);
    logAppEvent('info', 'analytics initialized', { opt_in: optIn });
  } catch {
    // Analytics must never interrupt app startup
  }
}

/**
 * Applies user opt-in / opt-out preference immediately and notifies PostHog SDK if active.
 */
export async function syncAnalyticsOptIn(enabled: boolean): Promise<void> {
  analyticsOptIn = enabled;
  analyticsInitialized = true;
  try {
    if (!posthogClient) return;
    await applySdkConsent(posthogClient, enabled);
  } catch {
    // Ignore SDK opt-in/out errors cleanly
  }
}

/**
 * Sends a purpose-written log line to PostHog Logs through the SDK's own logger.
 * Only lines emitted via this helper are exported; the app's other console output is not.
 * Never pass user data, file contents or secrets in `attributes`.
 */
export function logAppEvent(
  level: 'info' | 'warn' | 'error',
  message: string,
  attributes?: Record<string, string | number | boolean>
): void {
  if (!analyticsOptIn || !posthogClient) return;
  try {
    posthogClient.logger[level](message, attributes);
  } catch {
    // Logging must never interrupt the app
  }
}

/**
 * Captures a typed, PII-stripped product event when analytics is configured and enabled.
 */
export function trackEvent<E extends AnalyticsEvent>(
  event: E,
  ...args: keyof AnalyticsEventPayloadMap[E] extends never
    ? []
    : [props: AnalyticsEventPayloadMap[E]]
): boolean {
  const payload = args[0];
  const rawProps: Record<string, unknown> | undefined = payload ? { ...payload } : undefined;
  return tracker.track(event, rawProps);
}
