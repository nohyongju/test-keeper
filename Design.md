# Test Keeper — 설계 문서

> 다음 세션 재개를 위한 설계 및 진행 상황 스냅샷.
> 마지막 갱신: 2026-04-30

---

## 1. 프로젝트 개요

**목적**: TestRail을 사용할 수 없는 환경에서 사내용으로 동등한 테스트 케이스 관리 도구를 자체 구축.

**핵심 요구사항**:
- 테스트 케이스 작성/수정 (Suite → Section → Case 계층)
- Test Run 실행 (스냅샷 기반 결과 기록: Pass/Fail/Block 등)
- Test Plan / Milestone 관리
- 담당자 배정
- 결함 추적 (Jira 연동)
- 리포트/대시보드 (진행률, 커버리지)
- 기존 엑셀 테스트 케이스 일괄 업로드 (1회성, 추후)

**규모/환경**:
- 사용자 100명 규모 (사내)
- Windows 환경 개발
- 추후 사내 LDAP SSO 연동 예정 (현재는 admin/admin 하드코딩)

---

## 2. 기술 스택 결정

| 영역 | 선택 | 비고 |
|------|------|------|
| Frontend | Next.js 15.1+ (App Router) + React 19 + TypeScript | 단일 코드베이스 풀스택 |
| UI | Tailwind CSS + shadcn/ui | Radix 기반, 접근성 우수 |
| ORM | **TypeORM** | Prisma의 Oracle 지원이 Preview라 제외 |
| DB | **Oracle** | 사내 표준 |
| Driver | `oracledb` | Oracle Instant Client 필요 |
| Auth | JWT 쿠키 (`jose`) | 0단계 admin/admin 하드코딩 → 추후 LDAP |
| Validation | Zod | 입력 검증 |
| Forms | React Hook Form + `@hookform/resolvers` | |
| 데이터 fetch | TanStack Query | 클라이언트 캐싱 |
| 첨부 저장 | 로컬 파일시스템 `./uploads/` | S3 등 외부 스토리지 안 씀 |
| 다국어 | 없음 (한국어 only) | |

### 주요 결정 근거
- **TypeORM 선택 이유**: Prisma는 모던하지만 Oracle 지원이 Preview 단계(2026-01 기준)로 100명 규모 운영에 부적합. TypeORM은 oracledb와 안정적으로 동작하며 Decorator 기반이라 Spring/JPA 경험자에게 친숙.
- **Next.js 15.1+ 선택 이유**: 15.0.x는 React 19 Stable 미지원. 15.1부터 stable React 19와 호환.
- **JWT 쿠키 방식**: stateless하고 LDAP으로 교체할 때 provider 패턴만 갈아끼우면 됨.

---

## 3. 데이터 모델

### 핵심 테이블 (1단계에서 엔티티 작성 예정)

```
USERS
  id, username, password_hash, name, email, role(admin|user),
  ldap_dn?, created_at, updated_at

SUITES
  id, name, description, mode(single|multi),
  created_by, created_at

SECTIONS               -- 재귀 트리
  id, suite_id, parent_id?, name, position, depth,
  created_at

TEST_CASES
  id, section_id, title,
  preconditions, steps, expected_result,
  priority(low|medium|high|critical),
  type(functional|regression|smoke|...),
  refs,                -- Jira 스토리 키 CSV (예: "PROJ-123,PROJ-124")
  assignee_id?, created_by, created_at, updated_at

MILESTONES
  id, name, description, start_date, due_date,
  is_completed, parent_id?      -- 부모-자식 마일스톤 가능

TEST_PLANS
  id, milestone_id?, name, description, created_by, created_at

TEST_RUNS
  id, plan_id?, suite_id, name, description,
  assignee_id?, is_completed,
  started_at, completed_at, created_by

TEST_RUN_RESULTS
  id, run_id, case_id,
  case_snapshot_json,           -- 실행 시점 케이스 동결 (TestRail 방식)
  status(untested|passed|failed|blocked|retest),
  comment, executed_by, executed_at,
  defect_keys                   -- Jira 이슈 키 CSV

DEFECTS
  id, run_result_id, jira_issue_key, jira_issue_url,
  status_cached, last_synced_at

ATTACHMENTS
  id, entity_type, entity_id,
  file_path, original_name, mime_type, size,
  uploaded_by, created_at

AUDIT_LOGS
  id, user_id, action, entity_type, entity_id,
  payload_json, created_at
```

### 핵심 설계 포인트
- **`case_snapshot_json`** : Test Run 실행 시점에 케이스 내용을 JSON으로 동결. 이후 케이스를 수정해도 과거 Run 결과의 무결성이 보장됨 (TestRail 동일 방식).
- **`refs`** (TestCase) vs **`defect_keys`** (TestRunResult) : 케이스에 연결된 스토리 키 = 사전 연결, 결함 키 = 실패 후 생성된 이슈.
- **재귀 Section**: `parent_id`로 무제한 깊이 트리. `depth`/`position`은 정렬·렌더 캐시용.
- **권한**: 0단계는 단일 admin만 존재. 추후 role 기반 확장.

---

## 4. 폴더 구조

```
test-keeper/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── layout.tsx
│   │   │   └── login/page.tsx
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── suites/                 # 1단계
│   │   │   ├── runs/                   # 2단계
│   │   │   ├── plans/                  # 3단계
│   │   │   ├── milestones/             # 3단계
│   │   │   └── reports/                # 5단계
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── login/route.ts
│   │   │   │   └── logout/route.ts
│   │   │   ├── suites/                 # 1단계
│   │   │   ├── cases/                  # 1단계
│   │   │   ├── runs/                   # 2단계
│   │   │   ├── upload/                 # 1단계
│   │   │   └── jira/                   # 4단계
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                         # shadcn (button/input/label/card)
│   │   └── layout/                     # sidebar/header
│   ├── lib/
│   │   ├── auth/
│   │   │   ├── session.ts              # JWT sign/verify
│   │   │   └── providers.ts            # admin/admin → 추후 LDAP
│   │   ├── db/
│   │   │   ├── data-source.ts          # TypeORM DataSource
│   │   │   ├── entities/               # 1단계에서 추가
│   │   │   └── migrations/             # 1단계에서 추가
│   │   ├── jira/                       # 4단계
│   │   └── utils.ts
│   └── middleware.ts                   # 라우트 보호
├── uploads/                            # 첨부 (gitignored)
├── .env.local                          # 환경변수 (gitignored)
├── .env.example                        # 템플릿
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── components.json                     # shadcn 설정
└── README.md
```

### 인증 / 라우트 보호 흐름
1. `src/middleware.ts` 가 모든 요청 가로챔
2. `/login` / `/api/auth/login` 외에는 JWT 쿠키(`tk_session`) 검증
3. 미인증 페이지 요청 → `/login?from=...` 리다이렉트
4. 미인증 API 요청 → 401 JSON
5. 로그인 성공 시 `setSessionCookie`로 8시간 유효 쿠키 발급

---

## 5. 단계별 로드맵

| 단계 | 범위 | 상태 |
|------|------|------|
| **0** | 스캐폴드 + 로그인(admin/admin) + 레이아웃 | ✅ **완료** |
| **1** | 데이터 모델 + Suite/Section/Case CRUD + 첨부 | 🔜 다음 작업 |
| **2** | Test Run (스냅샷 기반 결과 기록) | 대기 |
| **3** | Milestone + Test Plan + 담당자 배정 | 대기 |
| **4** | Jira 연동 (사용자 입력 대기) | 대기 |
| **5** | 대시보드 / 리포트 (진행률, 커버리지) | 대기 |
| 6 | (옵션) 엑셀 임포트 마법사 | 후순위 |
| 7 | (옵션) 사내 LDAP 어댑터로 인증 교체 | 후순위 |

---

## 6. 0단계 완료 내역 (2026-04-30)

### ✅ 완료된 작업
- Next.js 15.5 + React 19 + TypeScript 스캐폴드
- TypeORM + oracledb 의존성 (DataSource는 1단계부터 실제 사용)
- Tailwind + shadcn/ui (Button/Input/Label/Card)
- JWT 쿠키 인증 (`jose` 라이브러리)
- `admin/admin` 하드코딩 provider (env에서 변경 가능, LDAP 어댑터로 교체 가능 구조)
- 미들웨어 라우트 보호 (`/login` 외 전부 인증 필요)
- 사이드바 (대시보드/케이스/Run/Plan/Milestone/리포트) + 헤더 (로그아웃)
- 빌드 통과 (`next build` 성공, 8개 페이지 정적 생성, 미들웨어 40KB)

### ⚠️ 빌드 중 만난 이슈와 해결
1. **React 19 RC peer dependency 충돌** → React 19 stable + Next.js 15.1+ 로 업그레이드
2. **`useSearchParams()` Suspense 누락** → `<Suspense fallback={null}>`로 감싸서 해결
3. **`.env.local` 미생성** → `.env.dev`는 Next.js가 자동 로드하지 않음. `.env.local`로 이름 변경/복사 필요. **이 부분이 마지막 미해결 이슈일 수 있음 — 다음 세션에서 확인.**

### 📂 생성된 핵심 파일 (30개)
- 설정: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `components.json`, `.env.example`, `.gitignore`, `README.md`
- 앱: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- 인증: `src/app/(auth)/layout.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`, `src/lib/auth/session.ts`, `src/lib/auth/providers.ts`, `src/middleware.ts`
- 대시보드: `src/app/(dashboard)/layout.tsx`, `src/app/(dashboard)/dashboard/page.tsx`
- 컴포넌트: `src/components/ui/{button,input,label,card}.tsx`, `src/components/layout/{sidebar,header}.tsx`
- DB: `src/lib/db/data-source.ts` (Oracle 설정만, 엔티티는 1단계에서)
- 유틸: `src/lib/utils.ts`

---

## 7. 환경 설정

### 필수 환경변수 (`.env.local`)

> ⚠️ 파일명은 반드시 `.env.local`. `.env.dev`는 Next.js가 자동 로드하지 않음.

```env
# Oracle
ORACLE_HOST=developerdb.spectra.co.kr
ORACLE_PORT=1521
ORACLE_SERVICE_NAME=yjnoh_bbs
ORACLE_USER=yjnoh_bbs
ORACLE_PASSWORD=yjnoh_bbs

# Auth
JWT_SECRET=<16자 이상 랜덤 문자열>
HARDCODED_ADMIN_USERNAME=admin
HARDCODED_ADMIN_PASSWORD=admin

# 첨부
UPLOADS_DIR=./uploads

# Jira (4단계, 현재 미사용)
# JIRA_BASE_URL=
# JIRA_EMAIL=
# JIRA_API_TOKEN=
# JIRA_DEFAULT_PROJECT_KEY=
```

### 시스템 요구사항
- Node.js 20+ (현재 v20.19.0 검증)
- **Oracle Instant Client** (Windows 64bit): `oci.dll`이 PATH에 있어야 `oracledb` 정상 동작
  - 다운로드: https://www.oracle.com/database/technologies/instant-client/winx64-64-downloads.html
  - Basic 또는 Basic Light 압축 해제 → 폴더를 시스템 PATH에 추가

### 실행
```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # 프로덕션 빌드
npm run typecheck    # 타입체크만
```

IntelliJ에서는 `package.json`의 `"dev"` 옆 ▶ 클릭으로 실행 가능.

---

## 8. 다음 세션에서 시작할 작업 (1단계)

### 1-A. 데이터 모델 정의
- `src/lib/db/entities/` 아래에 위 데이터 모델의 엔티티들을 TypeORM Decorator로 작성
- 관계 (`@ManyToOne`, `@OneToMany`, `@Tree`) 설정
- Section은 `@Tree("closure-table")` 또는 `materialized-path` 검토 (Oracle 제약 고려)

### 1-B. 마이그레이션
- `npm run migration:generate -- src/lib/db/migrations/InitialSchema`
- `npm run migration:run` 으로 Oracle 적용
- Oracle Instant Client 동작 검증 필요

### 1-C. Suite/Section/Case CRUD API
- `app/api/suites/route.ts` (GET, POST)
- `app/api/suites/[id]/route.ts` (GET, PATCH, DELETE)
- `app/api/suites/[id]/sections/...` (트리 조작)
- `app/api/cases/...` (CRUD + 검색)
- 권한 체크: `getSession()` → 401 없으면 통과 (현재 admin만)

### 1-D. UI
- `app/(dashboard)/suites/page.tsx` : Suite 리스트
- `app/(dashboard)/suites/[id]/page.tsx` : 좌측 트리 (Section) + 우측 케이스 리스트
- `app/(dashboard)/suites/[id]/cases/[caseId]/page.tsx` : 케이스 상세/편집
- 트리 컴포넌트: shadcn에 없으므로 Radix Accordion 또는 자체 구현
- 첨부 업로드: `app/api/upload/route.ts` (FormData) → `./uploads/<entity>/<id>/...` 저장

### 1-E. 검색/필터
- 케이스명 / refs(Jira키) / 담당자 / priority / status 필터
- URL query string 기반 (북마크/공유 가능)

---

## 9. 향후 단계 메모

### 2단계 (Test Run)
- Run 생성 시 선택한 Suite의 모든 Case를 스냅샷으로 복사 → `TEST_RUN_RESULTS` 행 생성
- 결과 입력 보드: 케이스 클릭 → 우측에 Pass/Fail/Block/Retest 버튼 + 코멘트 + 첨부
- 진행률 = `완료된 결과 / 전체 결과`

### 3단계 (Plan/Milestone)
- Milestone = 릴리스 단위
- Plan = 한 Milestone 안에 여러 Run 묶음 (예: Browser × OS 매트릭스)
- 담당자 배정: Run 단위 또는 Case 단위 (TBD)

### 4단계 (Jira) — 사용자 입력 대기
**필요 정보** (Task #7에 기록):
- Jira 인스턴스 URL (예: https://company.atlassian.net)
- 인증 방식: 개인 PAT 입력 vs 사내 봇 계정 1개 통합
- 기본 프로젝트 키 / 이슈 타입
- 이슈 생성 시 적용할 템플릿 (제목/본문 포맷)
- 양방향 동기화 여부 (이슈 상태 변경이 결과에 반영?)

**구현 범위**:
- 케이스에 Jira 스토리 키 입력 (자동완성 검색)
- 실패한 결과에서 "Jira 이슈 생성" 버튼 → 모달 → Jira API 호출 → `defect_keys`에 저장
- 이슈 상태 캐시 (배치 또는 webhook)

### 5단계 (대시보드)
- Run별 / Plan별 진행률 (도넛 차트)
- 커버리지: 전체 케이스 대비 실행된 케이스 비율
- 실패율 추세 (라인 차트, 최근 N회 Run)
- 담당자별 통계 테이블

### 6단계 (엑셀 임포트, 후순위)
- 참고 엑셀: `Cowork_릴리스테스트_TC (v1.0).xlsx`
  - 컬럼: `섹션 | 케이스명 | 전제조건 | 단계 | 예상결과 | 상태 | 비고 | 주체 | 담당자`
  - "섹션"은 `대화하기 > 공통 > 공통 UI > 사용자 선택 UI` 형태의 경로 문자열
- 임포트 마법사: 컬럼 매핑 → Suite 선택 → Section 자동 생성 → 케이스 생성

### 7단계 (LDAP)
- `providers.ts` 의 `authenticate()` 를 chain 패턴으로 확장
- ldapjs 또는 ldapts 사용
- `users` 테이블에 LDAP DN 저장, 첫 로그인 시 자동 생성

---

## 10. 의사결정 로그 (요약)

| 일시 | 결정 | 근거 |
|------|------|------|
| 2026-04-30 | 풀스택 웹앱으로 진행 | 100명 규모 + Jira 연동 + 대시보드 = 단순 CLI/엑셀 부적합 |
| 2026-04-30 | Next.js 풀스택 단일 코드베이스 | 작은 팀, TypeScript 통일 |
| 2026-04-30 | TypeORM (Prisma 제외) | Prisma의 Oracle 지원이 Preview |
| 2026-04-30 | admin/admin 하드코딩 → 추후 LDAP | MVP 빠른 시작 |
| 2026-04-30 | Jira 연동은 4단계로 미룸 | 사용자가 정보 미정, 입력 대기 TODO |
| 2026-04-30 | 첨부는 로컬 파일시스템 | S3/오브젝트스토리지 미요구 |
| 2026-04-30 | 다국어 미지원 | 한국어 only |
| 2026-04-30 | 엑셀 임포트는 6단계 후순위 | 1회성으로 클로드로 파싱 후 수동 업로드 가능 |

---

## 11. 미해결/주의 사항

- [ ] **`.env.local` 로딩 검증 필요**: 사용자가 `.env.dev`로 만들었던 흔적 있음. 다음 세션 시작 시 `.env.local`에 `JWT_SECRET`이 16자 이상으로 들어있는지, dev 서버 부팅 로그에 `Environments: .env.local`이 표시되는지 먼저 확인.
- [ ] **Oracle Instant Client 설치 여부 미확인**: 1단계에서 마이그레이션 실행 시 `oracledb` 가 동작하지 않으면 가장 먼저 의심.
- [ ] **JWT_SECRET 운영 교체**: 현재는 placeholder 값. 운영 배포 전 진짜 랜덤 값 필수.
- [ ] **Jira 정보 입력 대기** (Task #7): 4단계 진행 전에 URL/인증/프로젝트키 등 사용자 입력 필요.

---

## 12. 참고 자료

- 기존 엑셀 TC 시트 (참고용): `Cowork_릴리스테스트_TC (v1.0).xlsx` (Google Drive)
- TestRail 공식: https://www.testrail.com/
- Next.js 15 App Router: https://nextjs.org/docs/app
- TypeORM Oracle: https://typeorm.io/data-source-options#oracle-data-source-options
- shadcn/ui: https://ui.shadcn.com/
- Oracle Instant Client (Win64): https://www.oracle.com/database/technologies/instant-client/winx64-64-downloads.html
