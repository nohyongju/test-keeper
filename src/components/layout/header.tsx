"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";

interface HeaderProps {
  userName: string;
}

export function Header({ userName }: HeaderProps) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="flex h-14 items-center justify-end gap-3 border-b bg-background px-6">
      <span className="text-sm text-muted-foreground">{userName}</span>
      <Button variant="ghost" size="sm" onClick={handleLogout}>
        <LogOut className="mr-1 h-4 w-4" />
        로그아웃
      </Button>
    </header>
  );
}
