import type { SessionMode } from '../types';

// TEM-276 PostHog contract. Each list below is the full allowlist for its field: anything
// not listed here is never sent.

// EU Cloud host (approved). The key comes from EXPO_PUBLIC_POSTHOG_KEY; empty keeps analytics off.
export const POSTHOG_HOST = 'https://eu.i.posthog.com';
export const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
export const CONSENT_STORAGE_KEY = 'tempo_analytics_consent';

export const ONBOARDING_STEP_IDS = [
  'hook',
  'goal',
  'rhythm',
  'escape_routes',
  'guided_rep',
  'baseline_reveal',
  'paywall',
] as const;
export const REP_START_SOURCES = ['recommended', 'quick_rep', 'scheduled', 'planned'] as const;
export const SESSION_MODES = ['Intense', 'Moderate', 'Light', 'Recovery'] as const satisfies readonly SessionMode[];
export const REP_SAVE_OUTCOMES = ['clean', 'returned', 'escaped', 'recovery'] as const;
export const DURATION_BUCKETS = ['<60s', '60-299s', '300-899s', '900s+'] as const;
export const FEATURE_IDS = [
  'start_rep',
  'quick_rep',
  'urge_surf',
  'emergency_urge',
  'plan_session',
  'recovery',
  'reminders',
  'analytics',
  'export_data',
  'clear_data',
  'category_management',
  'customize_rep',
  'ritual',
  'shutdown',
  'log_edit',
  'focus_tank',
  'unfinished_rep',
  'upgrade',
  'challenges',
] as const;
// Route names from AppScreen (screens/types.ts). Params and query strings are stripped before the check.
export const SCREEN_NAMES = [
  'onboarding',
  'dashboard',
  'customize',
  'ritual',
  'log',
  'profile',
  'recovery',
  'timer',
  'rate',
  'unfinishedRep',
  'shutdown',
  'settings',
  'signUp',
  'signIn',
  'resetPassword',
  'categoryManagement',
] as const;

// A property is either a static value list or 'boolean'.
export type PropertySpec = readonly string[] | 'boolean';

export const CUSTOM_EVENT_PROPERTIES: Record<string, Record<string, PropertySpec>> = {
  onboarding_started: {},
  onboarding_step_viewed: { step_id: ONBOARDING_STEP_IDS },
  onboarding_step_completed: { step_id: ONBOARDING_STEP_IDS },
  onboarding_exited: { step_id: ONBOARDING_STEP_IDS },
  onboarding_completed: {},
  rep_started: { source: REP_START_SOURCES, mode: SESSION_MODES },
  rep_saved: { outcome: REP_SAVE_OUTCOMES, countable: 'boolean', duration_bucket: DURATION_BUCKETS },
  feature_used: { feature_id: FEATURE_IDS },
};

// Events the SDK emits itself. Any other SDK event is dropped in before_send.
export const LIFECYCLE_EVENTS = [
  'Application Installed',
  'Application Updated',
  'Application Opened',
  'Application Became Active',
  'Application Backgrounded',
] as const;
// Lifecycle extras. The 'url' that Application Opened carries is a deep link and is never listed.
export const LIFECYCLE_PROPERTIES = ['previous_version', 'previous_build', '$react_native_version'] as const;
// SDK-set properties kept on every event. Screen size, feature flags and replay fields are not listed.
export const ENVELOPE_PROPERTIES = [
  '$lib',
  '$lib_version',
  '$session_id',
  '$process_person_profile',
  '$is_identified',
  '$geoip_disable',
  '$app_version',
  '$app_build',
  '$app_namespace',
  '$os_name',
  '$os_version',
  '$device_type',
] as const;
