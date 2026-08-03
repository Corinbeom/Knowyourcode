import type { StartMode } from "@/lib/start-resume";
import type { AnalysisAudience } from "@/lib/types";

type Preview = {
  question: string;
  file: string;
  code: string[];
  level: "안정적 이해" | "대체로 이해" | "부분 이해" | "보강 필요";
  feedback: string;
  criterion: string;
};

const PREVIEWS: Record<StartMode, Record<AnalysisAudience, Preview>> = {
  project: {
    builder: {
      question: "분석 요청이 들어온 뒤 저장소 수집, 질문 생성, 응답 반환까지 어떤 함수 순서로 이어지나요? 이 흐름을 수정할 때 함께 확인할 곳도 설명해보세요.",
      file: "src/app/api/analyze/route.ts",
      code: [
        "const repo = await fetchRepository(input);",
        "const context = buildStaticContext(repo);",
        "const analysis = await generateAnalysis(context);",
        "return NextResponse.json(analysis);"
      ],
      level: "대체로 이해",
      feedback: "주요 호출 순서는 맞습니다. 다만 generateAnalysis 실패 시 fallback 경로와 quota 반영 시점을 함께 연결해야 합니다.",
      criterion: "실제 함수 순서와 수정 영향 범위를 연결했는지 봅니다."
    },
    interview: {
      question: "buildStaticContext와 generateAnalysis의 책임을 분리한 이유를 설명하고, 한 함수에서 처리하는 방식과 비교해 어떤 선택이 더 나은지 말해보세요.",
      file: "src/app/api/analyze/route.ts",
      code: [
        "const context = buildStaticContext(repo, files);",
        "const analysis = await generateAnalysis(",
        "  context,",
        "  context.audience",
        ");"
      ],
      level: "안정적 이해",
      feedback: "책임 분리는 설명했지만, 정적 컨텍스트를 별도로 만드는 것이 테스트와 fallback 품질에 주는 이점을 코드 근거로 보완하면 좋습니다.",
      criterion: "설계 선택 이유와 대안을 코드 근거로 설명했는지 봅니다."
    },
    review: {
      question: "generateAnalysis 호출이 실패해 기본 분석으로 전환될 때, 장애 원인과 사용자 영향 범위를 어떤 로그와 반환 흐름부터 추적하시겠어요?",
      file: "src/app/api/analyze/route.ts",
      code: [
        "try {",
        "  return await generateAnalysis(context);",
        "} catch (error) {",
        "  return buildFallbackAnalysis(context);",
        "}"
      ],
      level: "대체로 이해",
      feedback: "fallback 반환은 짚었지만 provider 오류, quota 차감, 클라이언트의 기본 분석 표시 여부까지 관측 지점을 넓혀야 합니다.",
      criterion: "장애 추적 순서와 운영 영향, 관측 지점을 연결했는지 봅니다."
    }
  },
  commit: {
    builder: {
      question: "이 커밋에서 전송 결과를 먼저 받은 뒤 기록하도록 바뀐 이유는 무엇이며, 호출부와 테스트에는 어떤 수정이 함께 필요할까요?",
      file: "src/services/report-delivery.ts",
      code: [
        "- return sendReport(payload);",
        "+ const result = await sendReport(payload);",
        "+ await recordDelivery(result.id);",
        "+ return result;"
      ],
      level: "대체로 이해",
      feedback: "변경 의도는 맞게 설명했습니다. recordDelivery가 실패했을 때 재전송 여부와 호출부의 반환 타입 변경도 확인해야 합니다.",
      criterion: "diff의 의도와 함께 수정해야 할 호출부를 찾았는지 봅니다."
    },
    interview: {
      question: "sendReport 결과를 기다린 뒤 recordDelivery를 추가한 설계 선택을 설명해보세요. 별도 비동기 작업으로 분리하는 대안과 어떤 차이가 있나요?",
      file: "src/services/report-delivery.ts",
      code: [
        "const result = await sendReport(payload);",
        "await recordDelivery(result.id);",
        "return result;"
      ],
      level: "안정적 이해",
      feedback: "일관성 확보 의도는 잘 설명했습니다. 응답 지연과 실패 격리 관점에서 비동기 분리 대안의 trade-off를 덧붙이면 더 좋습니다.",
      criterion: "변경 이유와 대안의 trade-off를 명확히 설명했는지 봅니다."
    },
    review: {
      question: "sendReport는 성공했지만 recordDelivery가 실패하면 어떤 중복 전송이나 데이터 불일치가 생길 수 있나요? 이 커밋에 필요한 테스트를 제안해보세요.",
      file: "src/services/report-delivery.ts",
      code: [
        "const result = await sendReport(payload);",
        "await recordDelivery(result.id);",
        "return result;"
      ],
      level: "대체로 이해",
      feedback: "부분 실패 가능성은 찾았습니다. 재시도 시 idempotency 보장과 전송 성공·기록 실패 조합의 회귀 테스트를 구체화해야 합니다.",
      criterion: "부분 실패, 중복 처리, 테스트 공백을 찾았는지 봅니다."
    }
  }
};

export function StartQuestionPreview({ mode, audience }: { mode: StartMode; audience: AnalysisAudience }) {
  const preview = PREVIEWS[mode][audience];

  return (
    <section className="start-question-preview" aria-live="polite">
      <header className="start-question-preview__chrome">
        <span className="start-question-preview__dot" aria-hidden="true" />
        <span>quiz / 미리보기</span>
        <small>1 of {mode === "project" ? 5 : 4}</small>
      </header>
      <div className="start-question-preview__body">
        <div className="start-question-preview__heading">
          <p className="section-label">이런 질문을 받습니다</p>
          <span>{mode === "project" ? "Project" : "Commit"} · {audienceLabel(audience)}</span>
        </div>
        <h3>{preview.question}</h3>

        <div className="start-preview-code">
          <div>
            <span>코드 근거</span>
            <code>{preview.file}</code>
          </div>
          <pre><code>{preview.code.join("\n")}</code></pre>
        </div>

        <div className="start-preview-answer">
          <span>내 답변</span>
          <p>위 코드의 파일과 함수 이름을 근거로 직접 설명합니다...</p>
        </div>

        <div className="start-preview-feedback">
          <div>
            <span>답변 후 피드백 예시</span>
            <strong>{preview.level}</strong>
          </div>
          <p>{preview.feedback}</p>
          <small>{preview.criterion}</small>
        </div>
      </div>
    </section>
  );
}

function audienceLabel(audience: AnalysisAudience): string {
  if (audience === "interview") return "취업";
  if (audience === "review") return "실무";
  return "빌더";
}
