"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { resetProductAnalytics } from "@/lib/product-analytics";

export function AuthButton() {
  const router = useRouter();
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <span className="auth-status">로그인 확인 중</span>;
  }

  if (!session?.user?.githubId) {
    return (
      <button className="auth-button" type="button" onClick={() => router.push("/login?source=auth_button")}>
        GitHub 로그인
      </button>
    );
  }

  return (
    <div className="auth-user">
      {session.user.image ? (
        <Image src={session.user.image} alt="" width={24} height={24} unoptimized />
      ) : (
        <span>{session.user.githubLogin.slice(0, 1).toUpperCase()}</span>
      )}
      <strong>{session.user.githubLogin}</strong>
      <button type="button" onClick={() => {
        resetProductAnalytics();
        signOut();
      }}>
        로그아웃
      </button>
    </div>
  );
}
