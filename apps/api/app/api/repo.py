from fastapi import APIRouter, Depends, Header, HTTPException

from app.observability import set_api_sentry_context
from app.schemas.repo import AnalyzeRepoRequest, AnalyzeRepoResponse
from app.security import authenticated_quota_limiter, consume_authenticated_quota
from app.services.github_repo import fetch_repo_files, fetch_repo_metadata, parse_github_repo_url
from app.services.llm import generate_repo_analysis
from app.services.repo_analysis import (
    build_fallback_repo_analysis,
    build_repo_static_context,
    normalize_focus,
    normalize_question_level,
    normalize_question_targets,
    normalize_question_types,
)

router = APIRouter()
repo_quota_limit = authenticated_quota_limiter("analysis")


@router.post("/analyze", response_model=AnalyzeRepoResponse)
def analyze_repo(
    payload: AnalyzeRepoRequest,
    quota: dict = Depends(repo_quota_limit),
    github_access_token: str | None = Header(default=None, alias="X-KYC-GitHub-Access-Token"),
) -> dict:
    set_api_sentry_context(mode="project", route="/analyze", provider="api")
    try:
        repo = parse_github_repo_url(payload.url)
        metadata = fetch_repo_metadata(repo, github_access_token)
        if metadata["private"] and not payload.privateRepoConsent:
            raise HTTPException(status_code=428, detail={"message": "프라이빗 저장소 코드의 AI 전송 안내에 동의해주세요.", "code": "PRIVATE_REPO_CONSENT_REQUIRED"})
        files = fetch_repo_files(repo, github_access_token)
        if not files:
            raise HTTPException(status_code=422, detail="분석 가능한 텍스트 파일을 찾지 못했습니다.")

        focus = normalize_focus(payload.focus)
        question_level = normalize_question_level(payload.questionLevel)
        question_types = normalize_question_types(payload.questionTypes)
        question_targets = normalize_question_targets(payload.questionTargets)

        context = build_repo_static_context(repo, files, focus, question_level, question_types, question_targets, payload.audience)
        fallback = build_fallback_repo_analysis(context)
        analysis = generate_repo_analysis(context, fallback)
        if not analysis.get("questions"):
            raise HTTPException(status_code=422, detail=analysis.get("ai", {}).get("reason") or "분석 가능한 실행 흐름이 부족합니다.")
        return {"analysis": analysis, "limits": consume_authenticated_quota(quota)}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
