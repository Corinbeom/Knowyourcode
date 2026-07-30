import type { CodeEvidence } from "./types";

export function buildFullPathQuestionDisplay(
  question: string,
  snippets: CodeEvidence[]
): { question: string; paths: string[] } {
  return {
    question,
    paths: [...new Set(snippets.map((snippet) => snippet.path).filter(Boolean))]
      .filter((path) => path.includes("/") || path.includes("."))
      .slice(0, 3)
  };
}
