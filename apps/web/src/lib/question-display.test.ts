import { describe, expect, it } from "vitest";

import { buildFullPathQuestionDisplay } from "./question-display";

describe("question display paths", () => {
  it("preserves the canonical path in commit questions and context labels", () => {
    const path = "career_alerts/notify/discord.py";
    const display = buildFullPathQuestionDisplay(
      `${path}의 send_notification 변경 의도는 무엇인가요?`,
      [{
        id: "discord-send",
        path,
        title: `${path} · send_notification`,
        reason: "Discord 알림 전송",
        excerpt: "def send_notification(message): return client.send(message)",
        kind: "changed",
        quality: "strong"
      }]
    );

    expect(display.question).toContain(path);
    expect(display.paths).toEqual([path]);
  });
});
