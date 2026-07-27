export type RepoInfo = {
  owner: string;
  repo: string;
  branch?: string;
  url: string;
};

export type SourceFile = {
  path: string;
  content: string;
  size: number;
};

export type AnalysisFocus = "balanced" | "frontend" | "backend";
export type QuestionLevel = "basic" | "standard" | "deep";
export type QuestionType = "구조 이해" | "요청 흐름" | "데이터 흐름" | "변경 영향도" | "면접형";
export type AnalysisAudience = "builder" | "interview" | "review";

export type FileSummary = {
  path: string;
  reason: string;
  excerpt: string;
};

export type CodeEvidence = {
  id: string;
  path: string;
  title: string;
  reason: string;
  excerpt: string;
  kind: string;
  quality?: "strong" | "conditional" | "weak";
};

export type ProjectReport = {
  oneLineSummary: string;
  techStack: string[];
  folderStructure: string[];
  coreFeatures: string[];
  requestFlow: string;
  dataFlow: string;
  keyFiles: FileSummary[];
  difficulty: "쉬움" | "보통" | "어려움";
  riskyQuestions: string[];
};

export type UnderstandingQuestion = {
  id: string;
  type: QuestionType;
  question: string;
  relatedFiles: string[];
  evidenceSnippets?: CodeEvidence[];
};

export type CommitInfo = {
  owner: string;
  repo: string;
  sha: string;
  shortSha: string;
  url: string;
  message: string;
  author: string;
  committedAt: string;
};

export type CommitFileStatus = "added" | "modified" | "removed" | "renamed" | "copied" | "changed" | "unchanged";

export type CommitFileChange = {
  path: string;
  previousPath?: string;
  status: CommitFileStatus;
  additions: number;
  deletions: number;
  changes: number;
  patch: string;
};

export type CommitQuestionType = "변경 의도" | "변경 영향도" | "테스트/리스크" | "리뷰형";

export type CommitQuestion = {
  id: string;
  type: CommitQuestionType;
  question: string;
  relatedFiles: string[];
  evidenceSnippets?: CodeEvidence[];
};

export type CommitReport = {
  oneLineSummary: string;
  changeIntent: string;
  impactScope: string[];
  riskAreas: string[];
  testSuggestions: string[];
  changedFiles: FileSummary[];
};

export type CommitAnalysisResult = {
  commit: CommitInfo;
  analyzedAt: string;
  fileCount: number;
  totalAdditions: number;
  totalDeletions: number;
  audience?: AnalysisAudience;
  ai: AiUsage;
  report: CommitReport;
  questions: CommitQuestion[];
  contextFiles: FileSummary[];
  evidenceSnippets?: CodeEvidence[];
};

export type AnalysisResult = {
  repo: RepoInfo;
  analyzedAt: string;
  fileCount: number;
  focus: AnalysisFocus;
  questionLevel: QuestionLevel;
  questionTypes: QuestionType[];
  questionTargets: string[];
  audience?: AnalysisAudience;
  ai: AiUsage;
  report: ProjectReport;
  questions: UnderstandingQuestion[];
  contextFiles: FileSummary[];
  evidenceSnippets?: CodeEvidence[];
};

export type AiUsage = {
  provider: "gemini" | "groq" | "fallback";
  used: boolean;
  reason?: string;
};

export type EvaluationResult = {
  score: number;
  scoreReason: string;
  understood: string[];
  missing: string[];
  incorrect: string[];
  relatedFiles: string[];
  reviewCode: string[];
  betterAnswer: string;
  interviewAnswerDirection: string;
  followUpQuestion: string;
  evaluationStatus?: "graded" | "invalid_question";
  answerType?: "substantive" | "insufficient" | "question_challenge";
  invalidReason?: string;
  evidenceReferences?: Array<{ path: string; scope: string; finding: string }>;
};

export type QuizAnswer = {
  questionId: string;
  answer: string;
};

export type QuestionEvaluation = EvaluationResult & {
  questionId: string;
};

export type QuizEvaluationResult = {
  averageScore: number;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  reviewFiles: string[];
  questionEvaluations: QuestionEvaluation[];
};
