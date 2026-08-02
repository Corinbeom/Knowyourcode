import { describe, expect, it } from "vitest";

import { redactProductAnalyticsEvent, sanitizeProductAnalyticsProperties } from "./product-analytics";

describe("product analytics", () => {
  it("keeps only the approved low-cardinality funnel properties", () => {
    expect(sanitizeProductAnalyticsProperties({
      mode: "project",
      audience: "interview",
      authenticated: false,
      source: "start",
      repositoryUrl: "https://github.com/private/repository",
      code: "const secret = 'never send this'",
      answer: "private answer",
      githubId: "105149196"
    })).toEqual({
      mode: "project",
      audience: "interview",
      authenticated: false,
      source: "start"
    });
  });

  it("drops invalid enum values instead of forwarding arbitrary strings", () => {
    expect(sanitizeProductAnalyticsProperties({
      mode: "repository",
      audience: "unknown",
      source: "https://example.com",
      authenticated: "yes"
    })).toEqual({});
  });

  it("removes automatic URL and referrer properties before PostHog sends an event", () => {
    expect(redactProductAnalyticsEvent({
      uuid: "event-id",
      event: "analysis_started",
      properties: {
        mode: "commit",
        $current_url: "https://knowyourcode.cloud/commit/analyzing?url=https%3A%2F%2Fgithub.com%2Fprivate%2Frepository",
        $referrer: "https://github.com/private/repository",
        $pathname: "/commit/analyzing",
        $set_once: {
          $initial_current_url: "https://knowyourcode.cloud/start?repo=private",
          safe: "value"
        }
      },
      $set_once: {
        $initial_referrer: "https://github.com/private/repository",
        is_internal: false
      }
    })).toEqual({
      uuid: "event-id",
      event: "analysis_started",
      properties: {
        mode: "commit",
        $pathname: "/commit/analyzing",
        $set_once: { safe: "value" }
      },
      $set_once: { is_internal: false }
    });
  });
});
