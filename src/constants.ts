/**
 * Shared constants for claude-code-monitor
 */

/** Package name used for npx commands */
export const PACKAGE_NAME = 'claude-code-monitor';

/** Session timeout in milliseconds (30 minutes) */
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

/** TTY cache TTL in milliseconds (10 seconds - reduced for faster cleanup) */
export const TTY_CACHE_TTL_MS = 10_000;

/** Maximum number of entries in TTY cache */
export const MAX_TTY_CACHE_SIZE = 50;

/** Debounce delay for useSessions updates in milliseconds */
export const SESSION_UPDATE_DEBOUNCE_MS = 100;

/** Debounce delay for JSON file writes in milliseconds */
export const WRITE_DEBOUNCE_MS = 50;

/** Periodic refresh interval for timeout detection in milliseconds (30 seconds) */
export const SESSION_REFRESH_INTERVAL_MS = 30_000;

/** WSL polling interval for file watching in milliseconds */
export const WSL_POLLING_INTERVAL_MS = 500;

/** Hook event types supported by Claude Code */
export const HOOK_EVENTS = [
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'Notification',
  'Stop',
] as const;

export type HookEventName = (typeof HOOK_EVENTS)[number];
