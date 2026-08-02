import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { createHmac } from "node:crypto";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    GitHub({
      authorization: { params: { scope: "read:user user:email repo" } }
    })
  ],
  callbacks: {
    jwt({ token, profile, account }) {
      if (profile) {
        token.githubId = String(profile.id);
        token.githubLogin = typeof profile.login === "string" ? profile.login : token.name ?? "github-user";
        token.analyticsId = analyticsIdForGithubUser(token.githubId);
        token.isInternal = internalGithubIds().has(token.githubId);
      }
      if (account?.access_token) {
        token.githubAccessToken = account.access_token;
      }
      return token;
    },
    session({ session, token }) {
      session.user.githubId = String(token.githubId ?? "");
      session.user.githubLogin = String(token.githubLogin ?? session.user.name ?? "github-user");
      session.user.analyticsId = String(token.analyticsId ?? "");
      session.user.isInternal = token.isInternal === true;
      return session;
    }
  }
});

function analyticsIdForGithubUser(githubId: string): string {
  const secret = process.env.ANALYTICS_HASH_SECRET || process.env.AUTH_SECRET;
  if (!secret || !githubId) return "";
  return createHmac("sha256", secret).update(`github:${githubId}`).digest("hex").slice(0, 32);
}

function internalGithubIds(): Set<string> {
  return new Set(
    (process.env.ANALYTICS_INTERNAL_GITHUB_IDS || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
  );
}
