import type { SessionMode } from '../types';
import { PAYWALL_PLANS } from './paywall';

// TEM-276 PostHog contract. Each list below is the full allowlist for its field: anything
// not listed here is never sent.

// Keep the approved EU project region and both client values in build environment configuration.
export const APPROVED_POSTHOG_HOST = 'https://eu.i.posthog.com';
export const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? '';
export const POSTHOG_KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
export const CONSENT_STORAGE_KEY = 'tempo_analytics_consent';
export const ANALYTICS_CONSENT_UI_ENABLED = true;
// Owner approved collection on 2026-12-11. Per-user consent still defaults off;
// events only flow for signed-in users who turn sharing on in Settings.
export const ANALYTICS_COLLECTION_ENABLED = true;

export const ONBOARDING_STEP_IDS = [
  'hook',
  'goal',
  'rhythm',
  'escape_routes',
  'guided_rep',
  'baseline_reveal',
  'paywall',
] as const;
export const REP_START_SOURCES = ['quick_rep', 'scheduled', 'planned', 'onboarding_sample'] as const;
export type RepStartSource = (typeof REP_START_SOURCES)[number];
export const SESSION_MODES = ['Intense', 'Moderate', 'Light', 'Recovery'] as const satisfies readonly SessionMode[];
export const REP_SAVE_OUTCOMES = ['clean', 'returned', 'escaped', 'recovery'] as const;
export const DURATION_BUCKETS = ['<60s', '60-299s', '300-899s', '900s+'] as const;
export const URGE_COUNT_BUCKETS = ['0', '1', '2+'] as const;
export const URGE_CONTEXTS = ['during_rep', 'outside_rep'] as const;
export const PAYWALL_SURFACES = ['onboarding', 'analytics', 'log', 'plan_session', 'settings', 'ritual'] as const;
export type PaywallSurface = (typeof PAYWALL_SURFACES)[number];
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
  urge_logged: { context: URGE_CONTEXTS },
  urge_surf_started: {},
  urge_surf_completed: {},
  rep_returned: {},
  reset_completed: {},
  analytics_viewed: {},
  paywall_viewed: { surface: PAYWALL_SURFACES },
  paywall_plan_selected: { surface: PAYWALL_SURFACES, plan: PAYWALL_PLANS },
  paywall_continue: { surface: PAYWALL_SURFACES, plan: PAYWALL_PLANS },
  paywall_dismissed: { surface: PAYWALL_SURFACES, plan: PAYWALL_PLANS },
  rep_started: { source: REP_START_SOURCES, mode: SESSION_MODES, planned_duration_bucket: DURATION_BUCKETS },
  rep_saved: { outcome: REP_SAVE_OUTCOMES, countable: 'boolean', duration_bucket: DURATION_BUCKETS, urge_count_bucket: URGE_COUNT_BUCKETS },
  log_entry_edited: {},
  analytics_consent_changed: { choice: ['granted'] },
  feedback_sent: {},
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
