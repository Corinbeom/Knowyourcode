import { getToken } from "next-auth/jwt";

export async function getGitHubAccessToken(request: Request): Promise<string> {
  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
    secureCookie: process.env.NODE_ENV === "production"
  });
  const accessToken = token?.githubAccessToken;

  if (typeof accessToken !== "string" || !accessToken) {
    throw new Error("GITHUB_REAUTH_REQUIRED");
  }
  return accessToken;
}
