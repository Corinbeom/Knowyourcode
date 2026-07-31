import { describe, expect, it } from "vitest";

import { audienceAdviceTitle } from "./evaluation-display";

describe("audienceAdviceTitle", () => {
  it("uses an audience-specific per-question advice title", () => {
    expect(audienceAdviceTitle("builder")).toBe("코드 설명 방향");
    expect(audienceAdviceTitle("interview")).toBe("면접 답변 방향");
    expect(audienceAdviceTitle("review")).toBe("실무 설명 방향");
  });
});
