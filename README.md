# Test Keeper

사내용 테스트 케이스 관리 도구. TestRail의 핵심 기능(Suite/Section/Case 계층, Test Run 스냅샷, Plan/Milestone, Jira 연동, 대시보드)을 단계적으로 자체 구현한다.

## Stack

- Next.js 15 (App Router) / React 19 / TypeScript
- TypeORM + `oracledb` (Oracle DB)
- Tailwind CSS + shadcn/ui
- 인증: JWT 쿠키 (현재 0단계는 admin/admin 하드코딩, 추후 LDAP)

## 0단계 — 셋업 & 로그인

### 1. 의존성 설치

```bash
npm install
```

> `oracledb`는 Oracle Instant Client가 시스템에 설치되어 있어야 정상 동작합니다.
> Windows에서는 [Oracle Instant Client](https://www.oracle.com/database/technologies/instant-client/winx64-64-downloads.html)를 받아 PATH에 추가하세요.

### 2. 환경변수 설정

`.env.example`을 `.env.local`로 복사한 뒤 값을 채웁니다.

```bash
copy .env.example .env.local
```

필수 항목:
- `ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE_NAME`, `ORACLE_USER`, `ORACLE_PASSWORD`
- `JWT_SECRET` (16자 이상 랜덤 문자열)

> 0단계는 DB 연결이 없어도 로그인/레이아웃 확인이 가능합니다. DB는 1단계부터 사용합니다.

### 3. 개발 서버 실행

```bash
npm run dev
```

http://localhost:3000 → `/login`으로 리다이렉트.

기본 계정: **admin / admin** (`.env.local`에서 변경 가능)

## 폴더 구조

```
src/
├── app/
│   ├── (auth)/login/         # 로그인 페이지
│   ├── (dashboard)/          # 인증된 사용자 영역
│   │   ├── dashboard/
│   │   ├── suites/           # (1단계)
│   │   ├── runs/             # (2단계)
│   │   ├── plans/            # (3단계)
│   │   ├── milestones/       # (3단계)
│   │   └── reports/          # (5단계)
│   └── api/                  # Route Handlers
├── components/
│   ├── ui/                   # shadcn 컴포넌트
│   └── layout/               # Sidebar, Header
├── lib/
│   ├── auth/                 # 세션, 인증 provider
│   ├── db/                   # TypeORM DataSource (1단계에서 entities 추가)
│   └── utils.ts
└── middleware.ts             # 라우트 보호
```

## 로드맵

- [x] 0단계: 스캐폴드 + 로그인 + 레이아웃
- [ ] 1단계: 데이터 모델 + Suite/Section/Case CRUD
- [ ] 2단계: Test Run (스냅샷 기반)
- [ ] 3단계: Milestone + Test Plan + 담당자 배정
- [ ] 4단계: Jira 연동 (입력 대기 중)
- [ ] 5단계: 대시보드 / 리포트
