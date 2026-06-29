"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";

export default function WebviewLoginResultPage() {
  const [provider, setProvider] = useState("native");
  const [snapshot, setSnapshot] = useState({
    accessToken: null as string | null,
    refreshToken: null as string | null,
    authStorage: null as string | null,
  });

  useEffect(() => {
    setProvider(new URLSearchParams(window.location.search).get("provider") || "native");
    setSnapshot({
      accessToken: localStorage.getItem("access_token"),
      refreshToken: localStorage.getItem("refresh_token"),
      authStorage: localStorage.getItem("auth-storage"),
    });
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-950 px-5 text-neutral-100">
      <section className="w-full max-w-md rounded-lg border border-neutral-800 bg-neutral-900 p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
          <CheckCircle2 size={28} />
        </div>
        <h1 className="mt-5 text-xl font-semibold">Native login success</h1>
        <p className="mt-2 text-sm text-neutral-400">
          {provider} login returned a mock access token and the web auth state was stored.
        </p>
        <dl className="mt-6 space-y-3 text-sm">
          {[
            { label: "access_token",  value: snapshot.accessToken },
            { label: "refresh_token", value: snapshot.refreshToken },
            { label: "auth-storage",  value: snapshot.authStorage },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-md border border-neutral-800 bg-neutral-950 p-3">
              <dt className="text-xs text-neutral-500">{label}</dt>
              <dd className="mt-1 break-all font-mono text-emerald-200">{value || "missing"}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
