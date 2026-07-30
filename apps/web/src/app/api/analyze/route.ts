import { NextResponse } from "next/server";
import { generateAnalysis } from "@/lib/ai";
import { fetchGitHubRepoMetadata, fetchRepoFiles, parseGitHubUrl } from "@/lib/github";
import { authErrorResponse, requireBackendAuth, type BackendAuth } from "@/lib/backend-auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { buildFallbackAnalysis, buildStaticContext } from "@/lib/repo-analysis";
import { sanitizeRepoAnalysis } from "@/lib/repo-question-sanitizer";
import { captureBackendResponseError, captureRouteError } from "@/lib/sentry";
import { backendApiUrl, webRuntimeConfigErrorResponse } from "@/lib/web-runtime-config";
import type { AnalysisAudience, AnalysisFocus, QuestionLevel, QuestionType } from "@/lib/types";

export const runtime = "nodejs";
const ANALYZE_LIMIT_PER_HOUR = Number(process.env.ANALYZE_LIMIT_PER_HOUR ?? 5);
const QUESTION_TYPES: QuestionType[] = ["구조 이해", "요청 흐름", "데이터 흐름", "변경 영향도", "면접형"];

export async function POST(request: Request) {
  try {
    const configError = webRuntimeConfigErrorResponse();
    if (configError) return configError;

    const body = (await request.json()) as {
      url?: string;
      focus?: AnalysisFocus;
      questionLevel?: QuestionLevel;
      questionTypes?: QuestionType[];
      questionTargets?: string[] | string;
      privateRepoConsent?: boolean;
      audience?: AnalysisAudience;
    };
    if (!body.url) {
      return NextResponse.json({ error: "GitHub URL을 입력해주세요." }, { status: 400 });
    }

    const backendAuth = await getBackendAuth(request);
    if (backendAuth instanceof Response) return backendAuth;

    const focus = normalizeFocus(body.focus);
    const questionLevel = normalizeQuestionLevel(body.questionLevel);
    const questionTypes = normalizeQuestionTypes(body.questionTypes);
    const questionTargets = normalizeQuestionTargets(body.questionTargets);

    const proxied = await proxyAnalyzeRepo(
      {
        url: body.url,
        focus,
        questionLevel,
        questionTypes,
        questionTargets,
        privateRepoConsent: body.privateRepoConsent === true,
        audience: normalizeAudience(body.audience)
      },
      backendAuth
    );
    if (proxied) return proxied;

    const rateLimit = consumeRateLimit(request, {
      namespace: "analyze",
      limit: ANALYZE_LIMIT_PER_HOUR
    });
    if (rateLimit.response) return rateLimit.response;

    const repo = parseGitHubUrl(body.url);
    const metadata = await fetchGitHubRepoMetadata(repo, backendAuth.githubAccessToken!);
    if (metadata.private && body.privateRepoConsent !== true) {
      return NextResponse.json({ error: "프라이빗 저장소 코드의 AI 전송 안내에 동의해주세요.", code: "PRIVATE_REPO_CONSENT_REQUIRED" }, { status: 428 });
    }
    const files = await fetchRepoFiles(repo, backendAuth.githubAccessToken);

    if (!files.length) {
      return NextResponse.json(
        { error: "분석 가능한 텍스트 파일을 찾지 못했습니다." },
        { status: 422 }
      );
    }

    const context = buildStaticContext(repo, files, focus, questionLevel, questionTypes, questionTargets, normalizeAudience(body.audience));
    const fallback = buildFallbackAnalysis(
      repo,
      files.length,
      focus,
      questionLevel,
      questionTypes,
      questionTargets,
      context.contextFiles,
      context.tree,
      context.packageInfo,
      context.evidenceSnippets,
      context.audience
    );
    const analysis = await generateAnalysis(context, fallback);
    analysis.audience = normalizeAudience(body.audience);
    if (!analysis.questions.length) {
      return NextResponse.json(
        { error: analysis.ai.reason ?? "분석 가능한 실행 흐름이 부족합니다." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      analysis: sanitizeRepoAnalysis(analysis),
      limits: {
        analyze: rateLimit.meta
      }
    });
  } catch (error) {
    captureRouteError(error, {
      mode: "project",
      route: "/api/analyze",
      provider: "web-local"
    });
    const message = error instanceof Error ? error.message : "분석 중 오류가 발생했습니다.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

function normalizeAudience(audience: AnalysisAudience | undefined): AnalysisAudience {
  return audience === "interview" || audience === "review" ? audience : "builder";
}

function normalizeFocus(focus: AnalysisFocus | undefined): AnalysisFocus {
  if (focus === "frontend" || focus === "backend") return focus;
  return "balanced";
}

function normalizeQuestionLevel(questionLevel: QuestionLevel | undefined): QuestionLevel {
  if (questionLevel === "basic" || questionLevel === "deep") return questionLevel;
  return "standard";
}

function normalizeQuestionTypes(input: QuestionType[] | undefined): QuestionType[] {
  if (!Array.isArray(input)) return QUESTION_TYPES;
  const selected = input.filter((type): type is QuestionType => QUESTION_TYPES.includes(type));
  return selected.length ? [...new Set(selected)] : QUESTION_TYPES;
}

function normalizeQuestionTargets(input: string[] | string | undefined): string[] {
  const rawTargets = Array.isArray(input) ? input : (input ?? "").split(/[,;\n]/);
  return rawTargets
    .map((target) => target.trim())
    .filter(Boolean)
    .map((target) => target.slice(0, 32))
    .filter((target, index, targets) => targets.indexOf(target) === index)
    .slice(0, 5);
}

async function proxyAnalyzeRepo(
  body: {
    url: string;
    focus: AnalysisFocus;
    questionLevel: QuestionLevel;
    questionTypes: QuestionType[];
    questionTargets: string[];
    privateRepoConsent: boolean;
    audience: AnalysisAudience;
  },
  backendAuth: BackendAuth
): Promise<NextResponse | null> {
  const backendUrl = backendApiUrl();
  if (!backendUrl) return null;

  const response = await fetch(`${backendUrl}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...backendAuth.headers },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    captureBackendResponseError("/api/analyze", "project", response.status);
    const detail = data.detail as { message?: unknown; code?: unknown } | string | undefined;
    const message = typeof detail === "string" ? detail : typeof detail?.message === "string" ? detail.message : data.error ?? "분석 중 오류가 발생했습니다.";
    const code = typeof data.code === "string" ? data.code : typeof detail === "object" && typeof detail?.code === "string" ? detail.code : undefined;
    return NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status: response.status });
  }

  return NextResponse.json({
    ...data,
    analysis: data.analysis ? sanitizeRepoAnalysis(data.analysis) : data.analysis,
    limits: { backend: data.limits }
  });
}

async function getBackendAuth(request: Request): Promise<BackendAuth | Response> {
  try {
    return await requireBackendAuth(request, { requireGitHubToken: true });
  } catch (error) {
    return authErrorResponse(error) ?? NextResponse.json({ error: "인증 처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
