import { NextResponse } from "next/server";
import { authErrorResponse, requireBackendAuth } from "@/lib/backend-auth";
import { fetchGitHubRepoMetadata, parseGitHubCommitUrl, parseGitHubUrl } from "@/lib/github";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { url?: string; mode?: "project" | "commit" };
    if (!body.url) return NextResponse.json({ error: "GitHub URL을 입력해주세요." }, { status: 400 });

    const backendAuth = await requireBackendAuth(request, { requireGitHubToken: true });
    const input = body.mode === "commit" ? parseGitHubCommitUrl(body.url) : parseGitHubUrl(body.url);
    const metadata = await fetchGitHubRepoMetadata(input, backendAuth.githubAccessToken!);
    return NextResponse.json({ private: metadata.private });
  } catch (error) {
    const authError = authErrorResponse(error);
    if (authError) return authError;
    const message = error instanceof Error ? error.message : "저장소 접근 권한을 확인하지 못했습니다.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
