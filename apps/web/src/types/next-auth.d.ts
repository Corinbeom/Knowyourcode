import "next-auth";
import "next-auth/jwt";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    githubId?: string;
    githubLogin?: string;
    analyticsId?: string;
    isInternal?: boolean;
  }

  interface Session {
    user: {
      githubId: string;
      githubLogin: string;
      analyticsId: string;
      isInternal: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    githubId?: string;
    githubLogin?: string;
    githubAccessToken?: string;
    analyticsId?: string;
    isInternal?: boolean;
  }
}
