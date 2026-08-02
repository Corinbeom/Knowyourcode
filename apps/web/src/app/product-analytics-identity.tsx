"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { completeGithubLogin, identifyProductUser } from "@/lib/product-analytics";

export function ProductAnalyticsIdentity() {
  const { data: session, status } = useSession();

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.analyticsId) return;
    identifyProductUser(session.user.analyticsId, session.user.isInternal === true);
    completeGithubLogin();
  }, [session?.user?.analyticsId, session?.user?.isInternal, status]);

  return null;
}
