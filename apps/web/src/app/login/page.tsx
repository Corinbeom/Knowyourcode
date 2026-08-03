import { LoginGuide, type LoginGuideSource } from "./login-guide";

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ source?: string }>;
}) {
  const { source } = await searchParams;
  return <LoginGuide source={normalizeSource(source)} />;
}

function normalizeSource(source: string | undefined): LoginGuideSource {
  if (source === "start" || source === "setup") return source;
  return "auth_button";
}
