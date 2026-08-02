"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { loadAnalysisSetup } from "@/lib/analysis-session";
import { beginGithubLogin, captureProductEvent, type ProductAnalyticsProperties } from "@/lib/product-analytics";
import { loadPendingStart, type StartMode } from "@/lib/start-resume";
import type { AnalysisAudience } from "@/lib/types";

export type LoginGuideSource = "start" | "setup" | "auth_button";

type SavedContext = {
  mode: StartMode;
  audience: AnalysisAudience;
};

const AUDIENCE_LABELS: Record<AnalysisAudience, string> = {
  builder: "빌더",
  interview: "취업",
  review: "실무"
};

export function LoginGuide({ source }: { source: LoginGuideSource }) {
  const router = useRouter();
  const { status } = useSession();
  const [savedContext, setSavedContext] = useState<SavedContext | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const viewTrackedRef = useRef(false);
  const returnTo = source === "setup" ? "/setup" : "/start";
  const backTo = source === "auth_button" ? "/" : returnTo;

  useEffect(() => {
    const context = readSavedContext(source);
    setSavedContext(context);

    if (status !== "loading" && !viewTrackedRef.current) {
      viewTrackedRef.current = true;
      captureProductEvent("login_guide_viewed", analyticsProperties(source, context, status === "authenticated"));
    }
  }, [source, status]);

  useEffect(() => {
    if (status === "authenticated") router.replace(returnTo);
  }, [returnTo, router, status]);

  function handleGithubLogin() {
    if (isSigningIn) return;
    setIsSigningIn(true);
    beginGithubLogin(analyticsProperties(source, savedContext));
    void signIn("github", { callbackUrl: returnTo });
  }

  return (
    <main>
      <nav className="site-nav">
        <div className="site-nav__inner login-nav">
          <Link className="brand login-brand" href="/">
            <span className="brand__mark">KYC</span>
            <span>KnowYourCode</span>
          </Link>
          <span className="login-nav__status">GitHub 인증 안내</span>
        </div>
      </nav>

      <section className="login-page">
        <div className="login-page__intro">
          <p className="section-label">GitHub sign in</p>
          <h1>분석을 시작하기 전에<br />로그인이 필요합니다.</h1>
          <p>
            유료 가입을 유도하기 위한 단계가 아닙니다. 제한된 AI 분석 횟수를 공정하게 제공하고,
            사용자가 접근할 수 있는 GitHub 저장소인지 확인하기 위해 사용합니다.
          </p>

          <div className="login-reasons" aria-label="GitHub 로그인이 필요한 이유">
            <article>
              <span>01</span>
              <div>
                <h2>하루 3회 이용 횟수 관리</h2>
                <p>GitHub 계정을 기준으로 무료 분석 횟수를 계산해 API 남용과 비용 급증을 막습니다.</p>
              </div>
            </article>
            <article>
              <span>02</span>
              <div>
                <h2>저장소 접근 권한 확인</h2>
                <p>GitHub에서 허용된 저장소를 조회하는 데만 사용하며 코드 수정, commit, push는 수행하지 않습니다.</p>
              </div>
            </article>
            <article>
              <span>03</span>
              <div>
                <h2>코드와 결과는 DB에 저장하지 않음</h2>
                <p>필요한 코드 조각만 마스킹 후 AI 평가에 사용하고, 분석 결과는 현재 브라우저 세션에만 보관합니다.</p>
              </div>
            </article>
          </div>
        </div>

        <aside className="login-card" aria-labelledby="login-card-title">
          <div className="login-card__chrome">
            <span className="login-card__signal" aria-hidden="true" />
            <span>authentication / github</span>
          </div>
          <div className="login-card__body">
            <p className="section-label">계속하기</p>
            <h2 id="login-card-title">GitHub 계정으로 인증</h2>
            <p>로그인 후 입력한 저장소와 선택한 분석 목적을 그대로 이어갑니다.</p>

            {savedContext ? (
              <div className="login-resume">
                <span>입력 내용 보존됨</span>
                <strong>{savedContext.mode === "project" ? "Project Mode" : "Commit Mode"}</strong>
                <small>리포트 목적 · {AUDIENCE_LABELS[savedContext.audience]}</small>
              </div>
            ) : null}

            <dl className="login-permissions">
              <div>
                <dt>사용</dt>
                <dd>프로필 식별 · 저장소 조회 · 이용 횟수 관리</dd>
              </div>
              <div>
                <dt>미사용</dt>
                <dd>코드 수정 · commit/push · PR/이슈 생성</dd>
              </div>
              <div>
                <dt>제품 분석</dt>
                <dd>진행 단계만 수집 · 저장소 URL/코드/답변 제외</dd>
              </div>
            </dl>

            <button className="primary-button login-card__button" type="button" onClick={handleGithubLogin} disabled={isSigningIn || status === "loading"}>
              {isSigningIn ? "GitHub로 이동 중..." : status === "authenticated" ? "분석 화면으로 돌아가는 중..." : "GitHub로 계속하기 →"}
            </button>
            <Link className="login-back" href={backTo}>← 이전 화면으로 돌아가기</Link>
          </div>
        </aside>
      </section>
    </main>
  );
}

function readSavedContext(source: LoginGuideSource): SavedContext | null {
  if (source === "start") {
    const pending = loadPendingStart();
    return pending ? { mode: pending.mode, audience: pending.audience } : null;
  }
  if (source === "setup") {
    const setup = loadAnalysisSetup();
    return setup ? { mode: "project", audience: setup.audience ?? "builder" } : null;
  }
  return null;
}

function analyticsProperties(source: LoginGuideSource, context: SavedContext | null, authenticated = false): ProductAnalyticsProperties {
  return {
    source,
    authenticated,
    ...(context ? { mode: context.mode, audience: context.audience } : {})
  };
}
