"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { track } from "@vercel/analytics";
import { saveCommitAnalysisResult } from "@/lib/analysis-session";
import { commitAnalysisTitle } from "@/lib/analysis-display";
import { beginGithubLogin, captureProductEvent, type ProductAudience } from "@/lib/product-analytics";

const ANALYSIS_STEPS = [
  ["커밋 diff 읽는 중", "GitHub commit metadata와 변경 파일을 가져옵니다."],
  ["변경 파일 정리 중", "추가, 삭제, rename, patch 제공 여부를 확인합니다."],
  ["변경 의도 추론 중", "커밋 메시지와 diff를 함께 읽어 핵심 의도를 정리합니다."],
  ["이해도 질문 생성 중", "변경 영향과 테스트 리스크를 확인할 질문을 만듭니다."]
];

export default function CommitAnalyzingPage() {
  return (
    <Suspense fallback={null}>
      <CommitAnalyzingContent />
    </Suspense>
  );
}

function CommitAnalyzingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const startedRef = useRef(false);
  const analyticsStartedRef = useRef(false);
  const activeStepRef = useRef(0);
  const url = searchParams.get("url") ?? "";
  const consentFromStart = searchParams.get("privateRepoConsent") === "1";
  const audience: ProductAudience = searchParams.get("audience") === "interview" || searchParams.get("audience") === "review" ? searchParams.get("audience") as ProductAudience : "builder";
  const [activeStep, setActiveStep] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [error, setError] = useState("");
  const [privateRepoConsent, setPrivateRepoConsent] = useState(false);
  const [consentRequired, setConsentRequired] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const isWaitingForApi = !isComplete && !error && activeStep === ANALYSIS_STEPS.length - 1;

  useEffect(() => {
    if (!url) {
      router.replace("/");
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;

    const interval = window.setInterval(() => {
      setActiveStep((step) => {
        const nextStep = Math.min(step + 1, ANALYSIS_STEPS.length - 1);
        activeStepRef.current = nextStep;
        return nextStep;
      });
    }, 1300);

    async function analyze() {
      if (!analyticsStartedRef.current) {
        analyticsStartedRef.current = true;
        captureProductEvent("analysis_started", {
          mode: "commit",
          audience,
          authenticated: true,
          source: "analyzing"
        });
      }
      const response = await fetch("/api/analyze-commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, privateRepoConsent: privateRepoConsent || consentFromStart, audience })
      });
      const data = await response.json();

      if (!response.ok) {
        if (data.code === "GITHUB_REAUTH_REQUIRED") {
          window.clearInterval(interval);
          beginGithubLogin({ mode: "commit", audience, authenticated: true, source: "analyzing" });
          await signIn("github", { callbackUrl: window.location.href });
          return;
        }
        if (data.code === "PRIVATE_REPO_CONSENT_REQUIRED") {
          setConsentRequired(true);
          window.clearInterval(interval);
          return;
        }
        setError(data.error ?? "커밋 분석에 실패했습니다.");
        window.clearInterval(interval);
        return;
      }

      saveCommitAnalysisResult(data.analysis);
      track("commit_analysis_completed", {
        fileCount: data.analysis?.fileCount ?? 0
      });
      captureProductEvent("analysis_completed", {
        mode: "commit",
        audience,
        authenticated: true,
        source: "analyzing"
      });
      window.clearInterval(interval);
      await playCompletionSteps();
      setIsComplete(true);
      window.setTimeout(() => {
        router.push("/commit/quiz");
      }, 700);
    }

    analyze().catch((caughtError) => {
      setError(caughtError instanceof Error ? caughtError.message : "커밋 분석 중 오류가 발생했습니다.");
      window.clearInterval(interval);
    });

    return () => window.clearInterval(interval);
  }, [audience, consentFromStart, privateRepoConsent, retryKey, router, url]);

  function acceptPrivateRepoConsent() {
    setPrivateRepoConsent(true);
    setConsentRequired(false);
    startedRef.current = false;
    setRetryKey((value) => value + 1);
  }

  async function playCompletionSteps() {
    for (let index = activeStepRef.current + 1; index < ANALYSIS_STEPS.length; index += 1) {
      await wait(450);
      activeStepRef.current = index;
      setActiveStep(index);
    }
  }

  return (
    <main>
      <SiteNav />
      <section className="analysis-page">
        <div className="analysis-stage__summary">
          <div className="analysis-orbit" aria-hidden="true">
            <span />
          </div>
          <div>
            <p className="section-label">Commit Mode</p>
            <h1 className="analysis-source-title">{commitAnalysisTitle(url)}</h1>
            <p className="analysis-source-url" title={url}>{url}</p>
            <div className="summary-chips">
              <span>커밋 단위 분석</span>
              <span>질문 2~4개</span>
              <span>변경 영향도</span>
            </div>
          </div>
        </div>
        <section className="analysis-progress">
          <div className="analysis-progress__header">
            <div>
              <p className="section-label">분석 진행 상황</p>
              <h2>{error ? "커밋 분석을 완료하지 못했습니다" : isComplete ? "커밋 분석이 완료되었습니다" : isWaitingForApi ? "변경 코드 근거를 정리하는 중입니다" : "변경 사항을 읽고 있습니다"}</h2>
              {isWaitingForApi ? (
                <p>커밋 diff가 크거나 LLM 응답이 늦으면 잠시 더 걸릴 수 있습니다.</p>
              ) : null}
            </div>
            <span>{Math.min(activeStep + 1, ANALYSIS_STEPS.length)} / {ANALYSIS_STEPS.length}</span>
          </div>
          <ol>
            {ANALYSIS_STEPS.map(([title, description], index) => {
              const status = isComplete || index < activeStep ? "done" : index === activeStep && !error ? "active" : "pending";
              return (
                <li className={`analysis-step is-${status}`} key={title}>
                  <span className="analysis-step__dot">{status === "done" ? "✓" : status === "active" ? "…" : ""}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{status === "pending" ? "대기 중" : index === ANALYSIS_STEPS.length - 1 && isWaitingForApi ? "변경 의도, 영향 범위, 테스트 리스크를 질문으로 묶고 있습니다." : description}</p>
                  </div>
                  <small>{status === "pending" ? "queued" : "commit diff"}</small>
                </li>
              );
            })}
          </ol>
        </section>
        {isComplete ? (
          <div className="analysis-error__actions">
            <button className="primary-button" type="button" onClick={() => router.push("/commit/quiz")}>
              커밋 테스트 시작 →
            </button>
          </div>
        ) : null}
        {consentRequired ? <PrivateRepoConsent onAccept={acceptPrivateRepoConsent} /> : null}
        {error ? (
          <div className="analysis-error">
            <p className="error">{error}</p>
            <div className="analysis-error__actions">
              <button className="primary-button" type="button" onClick={() => window.location.reload()}>
                다시 시도
              </button>
              <button className="secondary-button" type="button" onClick={() => router.push("/")}>
                처음으로 돌아가기
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function PrivateRepoConsent({ onAccept }: { onAccept: () => void }) {
  return (
    <div className="private-consent-backdrop" role="presentation">
      <section className="private-consent-dialog" role="dialog" aria-modal="true" aria-labelledby="private-commit-consent-title">
        <p className="section-label">Private repository</p>
        <h2 id="private-commit-consent-title">비공개 커밋을 분석할까요?</h2>
        <p>변경 코드와 답변은 분석을 위해 LLM provider로 전송될 수 있습니다. 민감 파일과 secret-like 값은 제외하거나 마스킹하며, 코드와 분석 결과를 서버 DB에 저장하지 않습니다.</p>
        <button className="primary-button" type="button" onClick={onAccept}>동의하고 분석 시작 →</button>
      </section>
    </div>
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function SiteNav() {
  return (
    <nav className="site-nav">
      <div className="site-nav__inner">
        <div className="brand">
          <span className="brand__mark">KYC</span>
          <span>KnowYourCode</span>
        </div>
      </div>
    </nav>
  );
}
