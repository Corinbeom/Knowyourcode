from typing import Literal

from pydantic import BaseModel, Field


AnalysisFocus = Literal["balanced", "frontend", "backend"]
AnalysisAudience = Literal["builder", "interview", "review"]
QuestionLevel = Literal["basic", "standard", "deep"]
QuestionType = Literal["구조 이해", "요청 흐름", "데이터 흐름", "변경 영향도", "면접형"]


class AnalyzeRepoRequest(BaseModel):
    url: str
    privateRepoConsent: bool = False
    focus: AnalysisFocus | None = None
    questionLevel: QuestionLevel | None = None
    questionTypes: list[QuestionType] | None = None
    questionTargets: list[str] | str | None = None
    audience: AnalysisAudience = "builder"


class AiUsage(BaseModel):
    provider: Literal["gemini", "groq", "fallback"]
    used: bool
    reason: str | None = None


class RepoInfo(BaseModel):
    owner: str
    repo: str
    branch: str | None = None
    url: str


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
    kind: str = "other"
    quality: Literal["strong", "conditional", "weak"] | None = None


class ProjectReport(BaseModel):
    oneLineSummary: str
    techStack: list[str]
    folderStructure: list[str]
    coreFeatures: list[str]
    requestFlow: str
    dataFlow: str
    keyFiles: list[FileSummary]
    difficulty: Literal["쉬움", "보통", "어려움"]
    riskyQuestions: list[str]


class UnderstandingQuestion(BaseModel):
    id: str
    type: QuestionType
    question: str
    relatedFiles: list[str]
    evidenceSnippets: list[CodeEvidence] = Field(default_factory=list)


class RepoAnalysisResult(BaseModel):
    repo: RepoInfo
    analyzedAt: str
    fileCount: int
    focus: AnalysisFocus
    questionLevel: QuestionLevel
    questionTypes: list[QuestionType]
    questionTargets: list[str]
    audience: AnalysisAudience = "builder"
    ai: AiUsage
    report: ProjectReport
    questions: list[UnderstandingQuestion]
    contextFiles: list[FileSummary]
    evidenceSnippets: list[CodeEvidence] = Field(default_factory=list)


class AnalyzeRepoResponse(BaseModel):
    analysis: RepoAnalysisResult
    limits: dict | None = None
