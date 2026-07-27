from typing import Literal

from pydantic import BaseModel, Field


class AnalyzeCommitRequest(BaseModel):
    url: str
    privateRepoConsent: bool = False
    audience: Literal["builder", "interview", "review"] = "builder"


class AiUsage(BaseModel):
    provider: Literal["gemini", "groq", "fallback"]
    used: bool
    reason: str | None = None


class CommitInfo(BaseModel):
    owner: str
    repo: str
    sha: str
    shortSha: str
    url: str
    message: str
    author: str
    committedAt: str


class FileSummary(BaseModel):
    path: str
    reason: str
    excerpt: str = ""


class CodeEvidence(BaseModel):
    id: str
    path: str
    title: str
    reason: str
    excerpt: str = ""
    kind: str = "changed"
    quality: Literal["strong", "conditional", "weak"] | None = None


class CommitReport(BaseModel):
    oneLineSummary: str
    changeIntent: str
    impactScope: list[str]
    riskAreas: list[str]
    testSuggestions: list[str]
    changedFiles: list[FileSummary]


class CommitQuestion(BaseModel):
    id: str
    type: Literal["변경 의도", "변경 영향도", "테스트/리스크", "리뷰형"]
    question: str
    relatedFiles: list[str]
    evidenceSnippets: list[CodeEvidence] = Field(default_factory=list)


class CommitAnalysisResult(BaseModel):
    commit: CommitInfo
    analyzedAt: str
    fileCount: int
    totalAdditions: int
    totalDeletions: int
    audience: Literal["builder", "interview", "review"] = "builder"
    ai: AiUsage
    report: CommitReport
    questions: list[CommitQuestion]
    contextFiles: list[FileSummary]
    evidenceSnippets: list[CodeEvidence] = Field(default_factory=list)


class AnalyzeCommitResponse(BaseModel):
    analysis: CommitAnalysisResult
    limits: dict | None = None
