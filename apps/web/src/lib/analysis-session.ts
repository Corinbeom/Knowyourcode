import type { AnalysisAudience, AnalysisFocus, AnalysisResult, CommitAnalysisResult, QuestionLevel, QuestionType, QuizAnswer, QuizEvaluationResult } from "./types";

export type AnalysisSetup = {
  url: string;
  focus: AnalysisFocus;
  questionLevel: QuestionLevel;
  questionTypes: QuestionType[];
  questionTargets: string;
  privateRepoConsent: boolean;
  audience: AnalysisAudience;
};

export type QuizSession = {
  currentQuestionIndex: number;
  answers: QuizAnswer[];
  evaluation: QuizEvaluationResult | null;
};

const SETUP_KEY = "knowyourcode.analysisSetup";
const RESULT_KEY = "knowyourcode.analysisResult";
const QUIZ_KEY = "knowyourcode.quizSession";
const COMMIT_RESULT_KEY = "knowyourcode.commitAnalysisResult";
const COMMIT_QUIZ_KEY = "knowyourcode.commitQuizSession";

export const DEFAULT_QUESTION_TYPES: QuestionType[] = ["구조 이해", "요청 흐름", "데이터 흐름", "변경 영향도", "면접형"];

export function saveAnalysisSetup(setup: AnalysisSetup) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SETUP_KEY, JSON.stringify(setup));
  clearAnalysisResult();
}

export function loadAnalysisSetup(): AnalysisSetup | null {
  if (typeof window === "undefined") return null;
  return parseJson<AnalysisSetup>(window.sessionStorage.getItem(SETUP_KEY));
}

export function saveAnalysisResult(analysis: AnalysisResult) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(RESULT_KEY, JSON.stringify(analysis));
  clearQuizSession();
}

export function loadAnalysisResult(): AnalysisResult | null {
  if (typeof window === "undefined") return null;
  return parseJson<AnalysisResult>(window.sessionStorage.getItem(RESULT_KEY));
}

export function clearAnalysisResult() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(RESULT_KEY);
  clearQuizSession();
}

export function saveQuizSession(session: QuizSession) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(QUIZ_KEY, JSON.stringify(session));
}

export function loadQuizSession(): QuizSession | null {
  if (typeof window === "undefined") return null;
  return parseJson<QuizSession>(window.sessionStorage.getItem(QUIZ_KEY));
}

export function clearQuizSession() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(QUIZ_KEY);
}

export function saveCommitAnalysisResult(analysis: CommitAnalysisResult) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(COMMIT_RESULT_KEY, JSON.stringify(analysis));
  clearCommitQuizSession();
}

export function loadCommitAnalysisResult(): CommitAnalysisResult | null {
  if (typeof window === "undefined") return null;
  return parseJson<CommitAnalysisResult>(window.sessionStorage.getItem(COMMIT_RESULT_KEY));
}

export function saveCommitQuizSession(session: QuizSession) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(COMMIT_QUIZ_KEY, JSON.stringify(session));
}

export function loadCommitQuizSession(): QuizSession | null {
  if (typeof window === "undefined") return null;
  return parseJson<QuizSession>(window.sessionStorage.getItem(COMMIT_QUIZ_KEY));
}

export function clearCommitQuizSession() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(COMMIT_QUIZ_KEY);
}

export function upsertQuizAnswer(answers: QuizAnswer[], questionId: string, answer: string): QuizAnswer[] {
  return [...answers.filter((item) => item.questionId !== questionId), { questionId, answer }];
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
