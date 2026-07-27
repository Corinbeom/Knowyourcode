import { auth } from "@/auth";
import { getGitHubAccessToken } from "@/lib/github-auth";

export type BackendAuth = {
  headers: Record<string, string>;
  user: {
    githubId: string;
    githubLogin: string;
  };
  githubAccessToken?: string;
};

export async function requireBackendAuth(request?: Request, options?: { requireGitHubToken?: boolean }): Promise<BackendAuth> {
  const session = await auth();
  const githubId = session?.user?.githubId;
  const githubLogin = session?.user?.githubLogin;

  if (!githubId || !githubLogin) {
    throw new Error("LOGIN_REQUIRED");
  }

  const proxySecret = process.env.API_PROXY_SECRET;
  const backendUrl = process.env.BACKEND_API_URL;
  if (backendUrl && !proxySecret) {
    throw new Error("API_PROXY_SECRET_MISSING");
  }

  const githubAccessToken = options?.requireGitHubToken ? await getGitHubAccessToken(request ?? new Request("http://localhost")) : undefined;

  return {
    user: { githubId, githubLogin },
    githubAccessToken,
    headers: {
      ...(proxySecret ? { "X-KYC-Proxy-Secret": proxySecret } : {}),
      "X-KYC-User-Id": githubId,
      "X-KYC-User-Login": githubLogin,
      ...(githubAccessToken ? { "X-KYC-GitHub-Access-Token": githubAccessToken } : {})
    }
  };
}

export function authErrorResponse(error: unknown) {
  if (error instanceof Error && error.message === "LOGIN_REQUIRED") {
    return Response.json({ error: "GitHub 로그인 후 이용할 수 있습니다.", code: "LOGIN_REQUIRED" }, { status: 401 });
  }
  if (error instanceof Error && error.message === "API_PROXY_SECRET_MISSING") {
    return Response.json({ error: "API 프록시 보안 설정이 누락되었습니다." }, { status: 500 });
  }
  if (error instanceof Error && error.message === "GITHUB_REAUTH_REQUIRED") {
    return Response.json({ error: "프라이빗 저장소 접근 권한을 갱신해주세요.", code: "GITHUB_REAUTH_REQUIRED" }, { status: 401 });
  }
  return null;
}
