# MCP Serverless Builder

Turbo 기반 모노레포 (Next.js + NestJS)로 MCP 서버를 프로젝트 단위로 빌드/배포하는 실험용 스켈레톤입니다.

## 구조
- `apps/web`: Next.js + Mantine + Zustand 프론트엔드. 프로젝트 CRUD / 코드 편집 / 스냅샷 / 배포 트리거 UI.
- `apps/platform-api`: NestJS API. **TypeORM (PostgreSQL, synchronize: true)** 기반으로 프로젝트/코드/배포 메타데이터 관리 + Redis/BullMQ 큐 enqueue + 웹훅 시크릿 검증.
- `apps/build-worker`: BullMQ 워커. 큐에서 배포 작업 소비 → 모의 빌드/런칭 후 플랫폼 API 상태 엔드포인트에 업데이트(시크릿 헤더 포함).
- `apps/runtime-api`: 플랫폼 API의 배포 상태를 조회하고 활성 배포 엔드포인트로 프록시하는 스텁.
- `packages/contracts`: 공용 타입.
- `packages/shared`: 공용 유틸 및 큐 이름 상수 (`QUEUE_DEPLOYMENTS`).

## DB & 큐 설정
- PostgreSQL: `apps/platform-api/.env` → `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mcp_builder`
- Redis: `REDIS_URL=redis://localhost:6379`
- 웹훅 시크릿: `DEPLOYMENT_WEBHOOK_SECRET=local-secret` (platform-api & build-worker 동일하게 설정)

## 실행 (개발 모드)
```bash
# Redis와 Postgres가 로컬에서 실행 중이어야 합니다.
npm install
npm run dev -- --filter=platform-api  # http://localhost:4001
npm run dev -- --filter=build-worker  # 워커: Redis 구독 후 상태 업데이트
npm run dev -- --filter=runtime-api   # http://localhost:4002 (옵션)
npm run dev -- --filter=web           # http://localhost:4000
```
환경변수 예시:
- platform-api: `DATABASE_URL`, `REDIS_URL`, `DEPLOYMENT_WEBHOOK_SECRET`
- build-worker: `REDIS_URL`, `PLATFORM_API_URL`(기본 http://localhost:4001), `RUNTIME_HOST`(기본 http://localhost), `RUNTIME_PORT_START`(기본 9100), `DEPLOYMENT_WEBHOOK_SECRET`
- web: `NEXT_PUBLIC_PLATFORM_API_URL` (기본 `http://localhost:4001`), `NEXT_PUBLIC_RUNTIME_API_URL` (기본 `http://localhost:4002`)

## 워크플로
1. 프론트에서 코드 스냅샷 생성 → 플랫폼 API 저장 (`CodeSnapshot`).
2. 배포 트리거 → 플랫폼 API `Deployment` 생성 후 Redis 큐 enqueue, 상태 `building`으로 세팅.
3. `build-worker`가 작업 처리 → (모의) 빌드 → 런타임 포트 할당 → `active` 상태와 `endpointUrl`/로그를 플랫폼 API 웹훅에 업데이트(시크릿 헤더 포함).
4. 프론트는 배포 목록을 폴링하며 로그/상태/엔드포인트를 표시.

## 다음 단계 제안
1. 워커에 실제 빌드/패키징(도커/Zip) 및 프로세스 관리/헬스체크 추가.
2. 런타임 API 프록시에 스트리밍/헤더 보존, 인증, 라우팅 캐시를 붙여 안정화.
3. 상태 웹훅에 HMAC 검증, 로그 append API 고도화.
4. MCP 매니페스트/Capability 엔드포인트 추가, 인증/권한, CI/CD/테스트 강화.
