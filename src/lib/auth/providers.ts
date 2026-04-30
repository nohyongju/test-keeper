import type { SessionPayload } from "./session";

/**
 * 인증 결과. provider가 이 형태로 반환하면 로그인 성공으로 간주.
 * 추후 LDAP 어댑터를 추가할 때 동일한 인터페이스로 맞춰서 갈아끼울 수 있음.
 */
export interface AuthResult {
  ok: true;
  user: SessionPayload;
}

export interface AuthFailure {
  ok: false;
  reason: string;
}

export type AuthOutcome = AuthResult | AuthFailure;

/**
 * 0단계: 환경변수에 박힌 admin/admin과 비교하는 단순 provider.
 * 추후 LdapProvider, DbProvider 등을 추가하고 우선순위 chain으로 묶을 예정.
 */
export async function authenticate(
  username: string,
  password: string,
): Promise<AuthOutcome> {
  const adminUser = process.env.HARDCODED_ADMIN_USERNAME ?? "admin";
  const adminPass = process.env.HARDCODED_ADMIN_PASSWORD ?? "admin";

  if (username === adminUser && password === adminPass) {
    return {
      ok: true,
      user: {
        sub: "admin",
        username: adminUser,
        name: "Administrator",
        role: "admin",
      },
    };
  }
  return { ok: false, reason: "INVALID_CREDENTIALS" };
}
