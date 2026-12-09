# 배포와 운영 설정

웹은 Vercel, 분석 API는 OCI 서버에서 Nginx 뒤에 둬요.

## 웹 (Vercel)

- Root Directory: `apps/web`
- 필수: `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`, `API_PROXY_SECRET`, `BACKEND_API_URL`, 그리고 `GEMINI_API_KEY` 또는 선택한 LLM 공급자 키
- 사용 기록(선택): `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`. 내부 QA 계정은 `ANALYTICS_INTERNAL_GITHUB_IDS`에 쉼표로 구분해 넣어요. PostHog에는 저장소 URL·코드·답변을 보내지 않아요.
- 운영에서 `BACKEND_API_URL`이 없으면 Next.js 대체 분석을 하지 않고 503으로 실패해요. 필수 설정이 빠지면 보호 API가 시작 단계에서 실패해요.

## 분석 API (FastAPI)

운영 서버에는 최소한 아래 값을 넣어요.

```bash
API_ENV=production
API_DOCS_ENABLED=false
API_ALLOWED_ORIGINS=https://knowyourcode.cloud,https://www.knowyourcode.cloud,https://knowyourcode.vercel.app
API_AUTH_REQUIRED=true
API_PROXY_SECRET=...
API_TRUST_PROXY_HEADERS=true
USER_ANALYSIS_DAILY_LIMIT=3
USER_EVALUATION_DAILY_LIMIT=10
IP_ANALYSIS_DAILY_LIMIT=20
IP_EVALUATION_DAILY_LIMIT=50
MAX_EVALUATION_PAYLOAD_BYTES=250000
MAX_EVALUATION_QUESTIONS=10
MAX_EVALUATION_CONTEXT_FILES=20
MAX_EVALUATION_EVIDENCE_SNIPPETS=60
MAX_EVALUATION_EXCERPT_CHARS=5000
REDIS_URL=redis://127.0.0.1:6379/0
AI_PROVIDER=gemini
GEMINI_API_KEY=...
```

`API_ENV=production`에서 필수 보안 설정이 빠지면 API가 시작되지 않아요.

## 보안

- **프록시 요청만 허용**: `API_AUTH_REQUIRED=true`와 `API_PROXY_SECRET`으로 Next.js에서 온 요청만 받아요.
- **직접 노출 금지**: FastAPI는 Nginx나 로드밸런서 뒤에 둬요. 신뢰할 프록시 없이 노출해야 하면 `API_TRUST_PROXY_HEADERS=false`로 두어 클라이언트가 보낸 `x-forwarded-for`를 한도 키로 쓰지 않게 해요.
- **문서 비공개**: `API_DOCS_ENABLED=false`면 `/docs`, `/redoc`, `/openapi.json`을 닫아요.
- **민감 경로 차단**: Nginx에서 `.env`, `.git` 같은 경로는 FastAPI로 넘기지 않는 것을 권장해요.
- **사용량 한도**: GitHub 로그인 사용자 기준으로 Redis에 저장해요. 기본값은 하루 분석 3회, 평가 10회예요. IP별 한도도 따로 있어요.
- **요청 크기 제한**: `MAX_EVALUATION_*`로 payload 크기, 질문 수, 근거 파일·조각 수, 조각 길이를 제한해요.
- **코드 취급**: 공개·비공개 저장소 모두 비밀값처럼 보이는 문자열을 분석 전에 `[REDACTED]`로 가려요. 비공개 저장소는 분석마다 LLM 공급자 전송과 서버 DB 미저장 정책에 동의를 받아요. GitHub OAuth 토큰은 서버 세션과 웹→API 일회성 내부 요청에만 쓰고, 저장하거나 로그에 남기지 않아요.

## API 자동 배포

`.github/workflows/deploy-api.yml`은 `main`에 API 관련 변경이 push되면 SSH로 서버에 접속해 FastAPI 서비스를 갱신해요.

GitHub Actions secrets:

| 이름 | 내용 |
| --- | --- |
| `OCI_HOST` | 서버 주소 |
| `OCI_USER` | 접속 계정 |
| `OCI_SSH_KEY` | SSH 개인 키 |
| `OCI_APP_DIR` | 서버의 저장소 경로 |
| `API_PORT` | 생략하면 `8000` |
| `API_SERVICE_NAME` | 생략하면 `knowyourcode-api` |

배포 계정이 systemd 서비스 파일을 갱신하고 재시작할 수 있도록 sudoers에 필요한 명령만 허용해요. `systemctl`, `tee` 경로는 서버에서 `which`로 확인해요.

```txt
<배포 계정> ALL=(ALL) NOPASSWD: /usr/bin/tee /etc/systemd/system/knowyourcode-api.service, /usr/bin/systemctl daemon-reload, /usr/bin/systemctl enable knowyourcode-api, /usr/bin/systemctl restart knowyourcode-api, /usr/bin/systemctl is-active knowyourcode-api
```
