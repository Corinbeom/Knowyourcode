import { describe, expect, it } from "vitest";

import { sanitizeRepoAnalysis } from "./repo-question-sanitizer";
import type { AnalysisAudience, AnalysisResult, CodeEvidence } from "./types";

const evidence: CodeEvidence[] = [
  {
    id: "cli-request",
    path: "career_alerts/cli.py",
    title: "career_alerts/cli.py · request flow",
    reason: "CLI 요청 진입",
    excerpt: "def main(request):\n    payload = request.json()\n    return fetch_notification(payload)",
    kind: "entry",
    quality: "strong"
  },
  {
    id: "discord-request",
    path: "career_alerts/notify/discord.py",
    title: "career_alerts/notify/discord.py · request flow",
    reason: "Discord 알림 호출",
    excerpt: "def fetch_notification(payload):\n    return payload.send()",
    kind: "service",
    quality: "strong"
  }
];

function analysisFixture(audience: AnalysisAudience): AnalysisResult {
  return {
    audience,
    evidenceSnippets: evidence,
    questions: [{
      id: "q2",
      type: "요청 흐름",
      question: "근거가 없어 sanitizer가 다시 만들어야 하는 질문",
      relatedFiles: [],
      evidenceSnippets: []
    }]
  } as unknown as AnalysisResult;
}

describe("sanitizeRepoAnalysis", () => {
  it("repairs malformed copy even when the backend question is otherwise allowed", () => {
    const analysis = analysisFixture("builder");
    analysis.questions[0] = {
      ...analysis.questions[0],
      question: "career_alerts/cli.py의 코드 조각에서 career_alerts/notify/discord.py의 코드 조각로 요청이 이어집니다.",
      relatedFiles: evidence.map((snippet) => snippet.path),
      evidenceSnippets: evidence
    };

    const result = sanitizeRepoAnalysis(analysis);

    expect(result.questions[0].question).toContain("코드 조각으로");
    expect(result.questions[0].question).not.toContain("코드 조각로");
  });

  it("uses a valid directional particle when rebuilding a request-flow question", () => {
    const result = sanitizeRepoAnalysis(analysisFixture("builder"));

    expect(result.questions[0].question).toContain("코드 조각으로");
    expect(result.questions[0].question).not.toContain("코드 조각로");
  });

  it("preserves audience differentiation when rebuilding the same Q2", () => {
    const interview = sanitizeRepoAnalysis(analysisFixture("interview")).questions[0].question;
    const review = sanitizeRepoAnalysis(analysisFixture("review")).questions[0].question;

    expect(interview).toContain("면접");
    expect(review).toContain("실무 장애");
    expect(interview).not.toBe(review);
  });
});
