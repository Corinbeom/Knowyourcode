"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { track } from "@vercel/analytics";
import { DEFAULT_QUESTION_TYPES, saveAnalysisSetup } from "@/lib/analysis-session";
import { captureProductEvent } from "@/lib/product-analytics";
import type { AnalysisAudience } from "@/lib/types";
import { effectiveRemaining, formatResetTime, type QuotaStatus } from "@/lib/quota";
import {
  clearPendingStart,
  consumePendingStart,
  loadPendingStart,
  savePendingStart,
  type StartDraft,
  type StartMode
} from "@/lib/start-resume";
import { AuthButton } from "../auth-button";
import { StartQuestionPreview } from "./start-question-preview";

const MODE_GUIDES = {
  project: {
    label: "Project Mode",
    title: "전체 프로젝트 구조를 이해하고 있는지 확인합니다.",
    description: "저장소 전체를 분석해 요청 흐름, 데이터 흐름, 변경 영향도 질문을 생성합니다.",
    placeholder: "https://github.com/username/project",
    inputLabel: "GitHub repository URL",
    button: "프로젝트 테스트 시작 →"
  },
  commit: {
    label: "Commit Mode",
    title: "이번 변경을 설명할 수 있는지 확인합니다.",
    description: "특정 커밋 diff를 분석해 변경 의도, 영향 범위, 테스트 리스크 질문을 생성합니다.",
    placeholder: "https://github.com/username/project/commit/abc123",
    inputLabel: "GitHub commit URL",
    button: "커밋 테스트 시작 →"
  }
} satisfies Record<StartMode, {
  label: string;
  title: string;
  description: string;
  placeholder: string;
  inputLabel: string;
  button: string;
}>;

const AUDIENCE_OPTIONS: {
  value: AnalysisAudience;
  label: string;
  title: string;
  description: string;
}[] = [
  {
    value: "builder",
    label: "빌더",
    title: "직접 고치고 운영하기",
    description: "코드 흐름과 수정·운영 리스크를 중심으로 확인합니다."
  },
  {
    value: "interview",
    label: "취업",
    title: "내 프로젝트 설명하기",
    description: "설계 의도와 기술 선택을 면접 답변처럼 점검합니다."
  },
  {
    value: "review",
    label: "실무",
    title: "리뷰와 영향 범위 보기",
    description: "변경 영향, 테스트 공백, 리뷰 포인트를 우선 확인합니다."
  }
];

export default function StartPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const startViewTrackedRef = useRef(false);
  const [mode, setMode] = useState<StartMode>("project");
  const [url, setUrl] = useState("");
  const [quota, setQuota] = useState<QuotaStatus | null>(null);
  const [quotaError, setQuotaError] = useState("");
  const [isCheckingRepository, setIsCheckingRepository] = useState(false);
  const [pendingPrivateCommit, setPendingPrivateCommit] = useState<StartDraft | null>(null);
  const [audience, setAudience] = useState<AnalysisAudience>("builder");
  const resumeAttempted = useRef(false);
  const guide = MODE_GUIDES[mode];
  const analysisRemaining = effectiveRemaining(quota?.analysis);
  const isQuotaExhausted = analysisRemaining !== null && analysisRemaining <= 0;

  const startCommitAnalysis = useCallback((commitUrl: string, selectedAudience: AnalysisAudience, privateRepoConsent = false) => {
    track("commit_submitted", { source: "start" });
    const consent = privateRepoConsent ? "&privateRepoConsent=1" : "";
    router.push(`/commit/analyzing?url=${encodeURIComponent(commitUrl)}${consent}&audience=${selectedAudience}`);
  }, [router]);

  const continueAuthenticatedStart = useCallback(async (draft: StartDraft) => {
    if (draft.mode === "project") {
      track("repo_submitted", { source: "start" });
      saveAnalysisSetup({
        url: draft.url,
        focus: "balanced",
        questionLevel: "standard",
        questionTypes: DEFAULT_QUESTION_TYPES,
        questionTargets: "",
        privateRepoConsent: false,
        audience: draft.audience
      });
      router.push("/setup");
      return;
    }

    setIsCheckingRepository(true);
    try {
      const response = await fetch("/api/repository-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: draft.url, mode: draft.mode })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "저장소 접근 권한을 확인하지 못했습니다.");

      if (data.private === true) {
        setPendingPrivateCommit(draft);
        return;
      }
      startCommitAnalysis(draft.url, draft.audience);
    } catch (error) {
      setQuotaError(error instanceof Error ? error.message : "저장소 접근 권한을 확인하지 못했습니다.");
    } finally {
      setIsCheckingRepository(false);
    }
  }, [router, startCommitAnalysis]);

  useEffect(() => {
    const pending = loadPendingStart();
    if (!pending) return;
    setMode(pending.mode);
    setUrl(pending.url);
    setAudience(pending.audience);
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || resumeAttempted.current) return;
    const pending = consumePendingStart();
    if (!pending) return;

    resumeAttempted.current = true;
    setMode(pending.mode);
    setUrl(pending.url);
    setAudience(pending.audience);
    void continueAuthenticatedStart(pending);
  }, [continueAuthenticatedStart, status]);

  useEffect(() => {
    if (status === "loading" || startViewTrackedRef.current) return;
    startViewTrackedRef.current = true;
    captureProductEvent("start_viewed", {
      mode,
      audience,
      authenticated: Boolean(session?.user?.githubId),
      source: "start"
    });
  }, [audience, mode, session?.user?.githubId, status]);

  useEffect(() => {
    if (!session?.user?.githubId) {
      setQuota(null);
      return;
    }

    let cancelled = false;
    fetch("/api/quota", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "사용량 정보를 가져오지 못했습니다.");
        if (!cancelled) {
          setQuota(data.limits);
          setQuotaError("");
        }
      })
      .catch((error) => {
        if (!cancelled) setQuotaError(error instanceof Error ? error.message : "사용량 정보를 가져오지 못했습니다.");
      });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.githubId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return;

    captureProductEvent("start_submitted", {
      mode,
      audience,
      authenticated: Boolean(session?.user?.githubId),
      source: "start"
    });
    const draft = { url: trimmedUrl, mode, audience } satisfies StartDraft;

    if (!session?.user?.githubId) {
      if (!savePendingStart(draft)) {
        setQuotaError("로그인 후 입력을 복원하지 못했습니다. 브라우저 저장소 사용을 허용한 뒤 다시 시도해주세요.");
        return;
      }
      track("login_required", { source: "start", mode });
      router.push("/login?source=start");
      return;
    }
    if (isQuotaExhausted) return;
    clearPendingStart();
    await continueAuthenticatedStart(draft);
  }

  function selectMode(nextMode: StartMode) {
    setMode(nextMode);
    track(nextMode === "commit" ? "commit_mode_selected" : "project_mode_selected", { source: "start" });
  }

  return (
    <main>
      <SiteNav />
      <section className="start-page">
        <div className="start-page__header">
          <p className="section-label">시작하기</p>
          <h1>무엇을 기준으로 코드 이해도를 테스트할까요?</h1>
          <p>전체 저장소를 볼 수도 있고, 특정 커밋 하나만 골라 변경 내용을 검증할 수도 있습니다.</p>
        </div>

        <div className="start-layout">
          <section className="start-onboarding">
            <ModeCard
              mode="project"
              selected={mode}
              title="Project Mode"
              description="포트폴리오, MVP, 새 코드베이스처럼 전체 구조를 설명해야 할 때 사용합니다."
              meta="질문 3~5개 · 구조/흐름/영향도"
              onSelect={selectMode}
            />
            <ModeCard
              mode="commit"
              selected={mode}
              title="Commit Mode"
              description="실무 코드리뷰처럼 이번 변경의 의도와 영향 범위를 설명해야 할 때 사용합니다."
              meta="질문 2~4개 · 변경 의도/리스크"
              onSelect={selectMode}
            />
          </section>

          <StartQuestionPreview mode={mode} audience={audience} />
          <SecurityOnboarding />

          <form className="start-form" onSubmit={handleSubmit}>
            <div>
              <p className="section-label">{guide.label}</p>
              <h2>{guide.title}</h2>
              <p>{guide.description}</p>
            </div>
            <label htmlFor="githubUrl">{guide.inputLabel}</label>
            <div className="repo-input-wrap">
              <span>github</span>
              <input
                id="githubUrl"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={guide.placeholder}
                autoFocus
              />
            </div>
            {mode === "commit" ? <CommitUrlHelp /> : <ProjectModeHelp />}
            <fieldset className="audience-control">
              <legend>리포트 목적</legend>
              <p className="audience-control__description">지금 코드 이해도를 확인하려는 이유를 선택하세요.</p>
              <div className="audience-card-grid">
                {AUDIENCE_OPTIONS.map((option) => (
                  <label
                    className={audience === option.value ? "audience-card is-selected" : "audience-card"}
                    key={option.value}
                  >
                    <input
                      type="radio"
                      name="audience"
                      value={option.value}
                      checked={audience === option.value}
                      onChange={() => setAudience(option.value)}
                    />
                    <span className="audience-card__label">{option.label}</span>
                    <strong>{option.title}</strong>
                    <small>{option.description}</small>
                    <span className="audience-card__check" aria-hidden="true">✓</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <QuotaNotice quota={quota} error={quotaError} />
            <p className="data-disclosure">
              코드 일부와 답변은 AI 분석에 사용될 수 있으며, 민감 파일과 secret-like 값은 제외하거나 마스킹합니다.
            </p>
            <button className="primary-button" type="submit" disabled={!url.trim() || isQuotaExhausted || isCheckingRepository}>
              {isCheckingRepository ? "저장소 접근 확인 중..." : isQuotaExhausted ? "오늘 분석 가능 횟수를 모두 사용했습니다" : status === "authenticated" ? guide.button : "GitHub 로그인 후 시작 →"}
            </button>
          </form>
        </div>
      </section>
      {pendingPrivateCommit ? <PrivateCommitConsent onAccept={() => startCommitAnalysis(pendingPrivateCommit.url, pendingPrivateCommit.audience, true)} onCancel={() => setPendingPrivateCommit(null)} /> : null}
    </main>
  );
}

function PrivateCommitConsent({ onAccept, onCancel }: { onAccept: () => void; onCancel: () => void }) {
  return (
    <div className="private-consent-backdrop" role="presentation">
      <section className="private-consent-dialog" role="dialog" aria-modal="true" aria-labelledby="private-commit-consent-title">
        <p className="section-label">Private repository</p>
        <h2 id="private-commit-consent-title">비공개 커밋을 분석할까요?</h2>
        <p>변경 코드와 답변은 분석을 위해 LLM provider로 전송될 수 있습니다. 민감 파일과 secret-like 값은 제외하거나 마스킹하며, 코드와 분석 결과를 서버 DB에 저장하지 않습니다.</p>
        <div className="private-consent-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>취소</button>
          <button className="primary-button" type="button" onClick={onAccept}>동의하고 분석 시작 →</button>
        </div>
      </section>
    </div>
  );
}

function SecurityOnboarding() {
  return (
    <section className="security-onboarding" aria-label="분석 전 보안 안내">
      <p className="section-label">분석 전 알아두기</p>
      <ul>
        <li>접근 권한이 있는 public/private GitHub repository와 commit을 분석합니다.</li>
        <li>코드 조각과 답변은 AI 분석/평가를 위해 LLM provider로 전송될 수 있습니다.</li>
        <li>민감 파일과 token-like 값은 분석 전에 제외하거나 [REDACTED]로 마스킹합니다.</li>
        <li>분석 결과와 답변은 서버 DB에 저장하지 않고 현재 브라우저 세션에 임시 보관합니다.</li>
        <li>화면 진행 단계와 선택 모드 같은 비식별 이용 이벤트만 수집하며, 저장소 URL·코드·답변은 제품 분석 도구로 보내지 않습니다.</li>
        <li>private repository 분석 시 GitHub 권한과 코드의 AI 전송 안내 동의를 별도로 확인합니다.</li>
      </ul>
    </section>
  );
}

function QuotaNotice({ quota, error }: { quota: QuotaStatus | null; error: string }) {
  if (error) return <p className="quota-notice is-warning">{error}</p>;
  const remaining = effectiveRemaining(quota?.analysis);
  if (remaining === null) {
    return <p className="quota-notice">GitHub 로그인 후 오늘 남은 분석 횟수를 확인할 수 있습니다.</p>;
  }

  return (
    <p className={remaining <= 0 ? "quota-notice is-warning" : "quota-notice"}>
      오늘 남은 분석 {remaining}회 · {formatResetTime(quota?.analysis.user.resetAt)} 초기화
    </p>
  );
}

function ModeCard({
  mode,
  selected,
  title,
  description,
  meta,
  onSelect
}: {
  mode: StartMode;
  selected: StartMode;
  title: string;
  description: string;
  meta: string;
  onSelect: (mode: StartMode) => void;
}) {
  return (
    <button className={selected === mode ? "start-mode-card is-selected" : "start-mode-card"} type="button" onClick={() => onSelect(mode)}>
      <span>{title}</span>
      <strong>{description}</strong>
      <small>{meta}</small>
    </button>
  );
}

function ProjectModeHelp() {
  return (
    <div className="start-help">
      <strong>Project Mode는 이렇게 진행됩니다.</strong>
      <ol>
        <li>분석 권한이 있는 GitHub repository URL을 입력합니다.</li>
        <li>분석 관점, 난이도, 질문 유형을 선택합니다.</li>
        <li>질문에 답변하면 코드 근거 기반 리포트를 확인합니다.</li>
      </ol>
    </div>
  );
}

function CommitUrlHelp() {
  return (
    <div className="start-help">
      <strong>Commit URL은 어디서 가져오나요?</strong>
      <ol>
        <li>GitHub 저장소에서 Commits를 엽니다.</li>
        <li>분석하고 싶은 커밋을 클릭합니다.</li>
        <li>주소창의 /commit/sha URL을 복사합니다.</li>
      </ol>
    </div>
  );
}

function SiteNav() {
  return (
    <nav className="site-nav">
      <div className="site-nav__inner">
        <button className="brand brand-button" type="button" onClick={() => window.location.assign("/")}>
          <span className="brand__mark">KYC</span>
          <span>KnowYourCode</span>
        </button>
        <AuthButton />
      </div>
    </nav>
  );
}
