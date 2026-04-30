import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticate } from "@/lib/auth/providers";
import { createSession, setSessionCookie } from "@/lib/auth/session";

const schema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const result = await authenticate(parsed.data.username, parsed.data.password);
  if (!result.ok) {
    return NextResponse.json(
      { error: "아이디 또는 비밀번호가 올바르지 않습니다." },
      { status: 401 },
    );
  }
  const token = await createSession(result.user);
  await setSessionCookie(token);
  return NextResponse.json({ ok: true, user: result.user });
}
