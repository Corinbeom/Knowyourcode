# KnowYourCode

**내가 만든 코드, 면접에서 설명할 수 있을까?** GitHub 저장소나 커밋을 넣으면 실제 코드로 질문을 만들어 이해도를 확인해 주는 서비스.

👉 **https://knowyourcode.cloud**

<p>
  <img src="docs/images/repo-mode.png" alt="저장소 분석 결과 화면" width="260">
  <img src="docs/images/commit-mode.png" alt="커밋 질문 풀이 화면" width="260">
</p>

<sub>BlueHour 저장소와 커밋을 실제로 분석한 화면입니다.</sub>

## 할 수 있는 것

- **저장소 모드**: 저장소 URL을 넣으면 구조·요청 흐름·데이터 흐름 리포트와 질문이 나와요. 답하면 코드 근거와 함께 피드백을 받아요.
- **커밋 모드**: 커밋 URL을 넣으면 변경 의도, 영향 범위, 리뷰 포인트를 정리하고 코드 리뷰처럼 질문해요. 문항마다 다시 볼 파일을 알려줘요.
- **코드 미리보기**: 질문에 답할 때 관련 코드 조각을 바로 볼 수 있어요.

GitHub 계정으로 로그인해요. 비공개 저장소는 분석할 때마다 동의를 받고, 코드는 서버 DB에 저장하지 않아요. 코드에 섞인 비밀값처럼 보이는 문자열은 분석 전에 가려요.

## 구조

```mermaid
flowchart LR
  user["브라우저"] --> web["웹 · BFF<br/>Next.js · Vercel"]
  web -->|내부 요청| api["분석 API<br/>FastAPI · OCI"]
  api --> gh["GitHub API"]
  api --> redis[("Redis<br/>사용량 한도")]
  api --> llm["Gemini<br/>(비면 Groq)"]
```

| 경로 | 역할 | 기술 |
| --- | --- | --- |
| [`apps/web/`](apps/web) | 화면, GitHub 로그인, API 프록시 | Next.js 15, TypeScript, Auth.js, Sentry, PostHog |
| [`apps/api/`](apps/api) | 코드 수집·선별, 질문 생성, 답변 평가, 사용량 한도 | FastAPI, Python 3.12, Redis |

생성된 질문은 경로와 코드 조각을 원본과 대조해요. 근거가 맞지 않거나 겹치면 다른 근거로 다시 만들고, 모델 응답이 비거나 깨지면 모델 없이 만든 기본 질문으로 대체해요.

## 로컬 실행

필요한 것: Node.js 20+, Python 3.12+.

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env.local
```

LLM 키는 둘 중 한 곳에만 넣어도 돼요. API는 `apps/api/.env.local` → `apps/api/.env` → `apps/web/.env.local` 순서로 읽어요.

```bash
npm install
npm run dev                  # 웹: http://localhost:3000
```

```bash
python3 -m venv apps/api/.venv && source apps/api/.venv/bin/activate
pip install -r apps/api/requirements.txt
npm run api:dev              # API: http://127.0.0.1:8000
```

웹이 API를 쓰게 하려면 `apps/web/.env.local`에 `BACKEND_API_URL=http://127.0.0.1:8000`을 넣어요. 없으면 로컬에서는 Next.js 안의 대체 분석이 돌고, 운영에서는 503으로 실패해요.

## 테스트

| 대상 | 명령 |
| --- | --- |
| 웹 | `npm run typecheck && npm run build` |
| API | `cd apps/api && python -m unittest discover tests` |

## 배포

웹은 Vercel(Root Directory `apps/web`), API는 OCI 서버에 올려요. `main`에 API 변경이 들어가면 GitHub Actions가 서버에 접속해 코드를 받고 서비스를 다시 띄워요.

운영 환경 변수, 보안 설정, 서버 준비는 [docs/deployment.md](docs/deployment.md)에 있어요.

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/deployment.md](docs/deployment.md) | 운영 환경 변수, 보안 설정, API 자동 배포 |
| [docs/roadmap.md](docs/roadmap.md) | 피드백 요약과 작업 우선순위 |
| [AGENTS.md](AGENTS.md) | 코드 작업 규칙 |
