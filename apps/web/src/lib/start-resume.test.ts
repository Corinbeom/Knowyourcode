import { describe, expect, it } from "vitest";
import { parsePendingStart } from "./start-resume";

describe("parsePendingStart", () => {
  const now = Date.UTC(2026, 7, 2, 8, 0, 0);

  it("restores a recent URL, mode, and audience", () => {
    expect(parsePendingStart(JSON.stringify({
      url: "  https://github.com/example/project  ",
      mode: "commit",
      audience: "review",
      createdAt: now - 60_000
    }), now)).toEqual({
      url: "https://github.com/example/project",
      mode: "commit",
      audience: "review",
      createdAt: now - 60_000
    });
  });

  it("rejects expired drafts", () => {
    expect(parsePendingStart(JSON.stringify({
      url: "https://github.com/example/project",
      mode: "project",
      audience: "interview",
      createdAt: now - 20 * 60 * 1000 - 1
    }), now)).toBeNull();
  });

  it("rejects malformed enum values and timestamps", () => {
    expect(parsePendingStart(JSON.stringify({
      url: "https://github.com/example/project",
      mode: "repository",
      audience: "memorize",
      createdAt: now
    }), now)).toBeNull();
    expect(parsePendingStart("not-json", now)).toBeNull();
  });
});
