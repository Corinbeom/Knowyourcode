import { describe, expect, it } from "vitest";

import { applyRepoAudienceLens, normalizePythonExcerpt } from "./repo-analysis";

describe("repo evidence excerpts", () => {
  it("gives the same CLI evidence a distinct Q2 intent per audience", () => {
    const question = {
      id: "q2",
      type: "요청 흐름" as const,
      question: "career_alerts/cli.py의 main 실행 흐름을 설명해주세요.",
      relatedFiles: ["career_alerts/cli.py"],
      evidenceSnippets: [{
        id: "cli-main",
        path: "career_alerts/cli.py",
        title: "career_alerts/cli.py · main",
        reason: "CLI 실행 흐름",
        excerpt: "def main():\n    return app()",
        kind: "entry" as const,
        quality: "strong" as const
      }]
    };

    const builder = applyRepoAudienceLens([question], "builder")[0].question;
    const interview = applyRepoAudienceLens([question], "interview")[0].question;
    const review = applyRepoAudienceLens([question], "review")[0].question;

    expect(new Set([builder, interview, review]).size).toBe(3);
    expect(interview).toContain("면접");
    expect(review).toContain("실무 장애");
  });

  it("removes an incomplete trailing Python expression", () => {
    const excerpt = [
      "def cli():",
      "    command = build_command()",
      "    result = send(",
      "... 이후 코드 생략 ..."
    ].join("\n");

    const normalized = normalizePythonExcerpt("career_alerts/cli.py", excerpt);

    expect(normalized).toContain("def cli():");
    expect(normalized).toContain("command = build_command()");
    expect(normalized).not.toContain("result = send(");
    expect(normalized.endsWith("# ... 이후 코드 생략 ...")).toBe(true);
  });
});
