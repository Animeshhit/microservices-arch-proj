import * as React from "react";
import { Suspense } from "react";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { SiteHeader } from "@/components/site-header";
import { getSessionUser } from "@/lib/auth";

async function HeaderWithSession() {
  const user = await getSessionUser();
  return <SiteHeader user={user} />;
}

function HeaderFallback() {
  return (
    <header
      className="glass-chrome safe-top sticky top-0 z-40 h-16 border-b"
      aria-hidden="true"
    />
  );
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={<HeaderFallback />}>
        <HeaderWithSession />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 md:pt-8 md:pb-12">
        {children}
      </main>
      <Suspense fallback={null}>
        <MobileBottomNav />
      </Suspense>
    </div>
  );
}
