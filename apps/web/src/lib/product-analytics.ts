"use client";

import type { CaptureResult } from "posthog-js";

export type ProductMode = "project" | "commit";
export type ProductAudience = "builder" | "interview" | "review";
export type ProductAnalyticsSource = "landing" | "nav" | "start" | "setup" | "analyzing" | "quiz" | "result" | "auth_button";

export type ProductAnalyticsEvent =
  | "start_viewed"
  | "start_submitted"
  | "login_guide_viewed"
  | "github_login_started"
  | "github_login_completed"
  | "setup_viewed"
  | "analysis_started"
  | "analysis_completed"
  | "quiz_started"
  | "result_viewed";

export type ProductAnalyticsProperties = {
  mode?: ProductMode;
  audience?: ProductAudience;
  authenticated?: boolean;
  source?: ProductAnalyticsSource;
};

type LoginMarker = ProductAnalyticsProperties & {
  startedAt: number;
};

const LOGIN_MARKER_KEY = "knowyourcode:analytics:github-login";
const LOGIN_MARKER_TTL_MS = 30 * 60 * 1000;
const MODES = new Set<ProductMode>(["project", "commit"]);
const AUDIENCES = new Set<ProductAudience>(["builder", "interview", "review"]);
const SOURCES = new Set<ProductAnalyticsSource>(["landing", "nav", "start", "setup", "analyzing", "quiz", "result", "auth_button"]);
const URL_PROPERTY_NAMES = new Set([
  "$current_url",
  "$referrer",
  "$referring_domain",
  "$initial_current_url",
  "$initial_referrer",
  "$initial_referring_domain",
  "current_url",
  "referrer",
  "url"
]);
let posthogPromise: Promise<typeof import("posthog-js").default> | null = null;

export function captureProductEvent(event: ProductAnalyticsEvent, properties: ProductAnalyticsProperties = {}): void {
  void loadPostHog().then((posthog) => {
    posthog?.capture(event, sanitizeProductAnalyticsProperties(properties));
  });
}

export function identifyProductUser(analyticsId: string, isInternal: boolean): void {
  if (!analyticsId) return;
  void loadPostHog().then((posthog) => {
    if (!posthog) return;
    posthog.identify(analyticsId, { is_internal: isInternal });
    posthog.register({ is_internal: isInternal });
  });
}

export function resetProductAnalytics(): void {
  void loadPostHog().then((posthog) => posthog?.reset());
}

export function beginGithubLogin(properties: ProductAnalyticsProperties): void {
  const marker: LoginMarker = {
    ...sanitizeProductAnalyticsProperties(properties),
    startedAt: Date.now()
  };
  try {
    window.sessionStorage.setItem(LOGIN_MARKER_KEY, JSON.stringify(marker));
  } catch {
    // Analytics must never block authentication.
  }
  captureProductEvent("github_login_started", properties);
}

export function completeGithubLogin(): void {
  let marker: LoginMarker | null = null;
  try {
    marker = parseLoginMarker(window.sessionStorage.getItem(LOGIN_MARKER_KEY));
    window.sessionStorage.removeItem(LOGIN_MARKER_KEY);
  } catch {
    return;
  }
  if (!marker || Date.now() - marker.startedAt > LOGIN_MARKER_TTL_MS) return;
  captureProductEvent("github_login_completed", {
    ...sanitizeProductAnalyticsProperties(marker),
    authenticated: true
  });
}

export function sanitizeProductAnalyticsProperties(input: Record<string, unknown>): ProductAnalyticsProperties {
  const output: ProductAnalyticsProperties = {};
  if (typeof input.mode === "string" && MODES.has(input.mode as ProductMode)) output.mode = input.mode as ProductMode;
  if (typeof input.audience === "string" && AUDIENCES.has(input.audience as ProductAudience)) output.audience = input.audience as ProductAudience;
  if (typeof input.authenticated === "boolean") output.authenticated = input.authenticated;
  if (typeof input.source === "string" && SOURCES.has(input.source as ProductAnalyticsSource)) output.source = input.source as ProductAnalyticsSource;
  return output;
}

export function redactProductAnalyticsEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event?.properties) return event;
  return {
    ...event,
    properties: redactUrlProperties(event.properties),
    ...(event.$set ? { $set: redactUrlProperties(event.$set) } : {}),
    ...(event.$set_once ? { $set_once: redactUrlProperties(event.$set_once) } : {})
  };
}

function parseLoginMarker(value: string | null): LoginMarker | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (typeof parsed.startedAt !== "number" || !Number.isFinite(parsed.startedAt)) return null;
    return {
      ...sanitizeProductAnalyticsProperties(parsed),
      startedAt: parsed.startedAt
    };
  } catch {
    return null;
  }
}

function analyticsEnabled(): boolean {
  return typeof window !== "undefined" && Boolean(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
}

function loadPostHog(): Promise<typeof import("posthog-js").default | null> {
  if (!analyticsEnabled()) return Promise.resolve(null);
  if (!posthogPromise) {
    posthogPromise = import("posthog-js").then(({ default: posthog }) => {
      posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN!, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
        defaults: "2026-05-30",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        person_profiles: "identified_only",
        before_send: redactProductAnalyticsEvent
      });
      return posthog;
    });
  }
  return posthogPromise;
}

function redactUrlProperties(properties: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(properties).flatMap(([key, value]) => {
      if (URL_PROPERTY_NAMES.has(key)) return [];
      if ((key === "$set" || key === "$set_once") && isPlainObject(value)) {
        return [[key, redactUrlProperties(value)]];
      }
      return [[key, value]];
    })
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
