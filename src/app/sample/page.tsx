"use client";

/**
 * Sample app page — loaded inside the harness iframe.
 *
 * This page exercises the Flutter WebView bridge mock.
 * Replace these calls with your real app's bridge interactions.
 *
 * URL when running in harness: /sample?webviewHarness=1&webviewHarnessFrame=1
 */

import { useEffect, useState } from "react";

declare global {
  interface Window {
    flutter_inappwebview?: {
      callHandler: (name: string, args?: unknown) => Promise<unknown>;
    };
    // native-to-web callbacks (Flutter calls these on the window object)
    onFlutterPlayTrack?: (trackId: string) => void;
    onFlutterTogglePlayPause?: (isPlaying: boolean) => void;
    onFlutterShuffleModeChange?: (enabled: boolean) => void;
    onFlutterRepeatModeChange?: (mode: string) => void;
    onFlutterPlaylistRemove?: (trackId: string) => void;
    onFlutterPlaylistReorder?: (from: number, to: number) => void;
  }
}

function isAppEnv() {
  return typeof window !== "undefined" && !!window.flutter_inappwebview?.callHandler;
}

interface BridgeEvent {
  id: number;
  ts: string;
  label: string;
  data: string;
  ok: boolean;
}

let _seq = 0;

export default function SamplePage() {
  const [isApp, setIsApp] = useState(false);
  const [appInfo, setAppInfo] = useState<Record<string, unknown> | null>(null);
  const [loginResult, setLoginResult] = useState<string | null>(null);
  const [iapResult, setIapResult] = useState<string | null>(null);
  const [events, setEvents] = useState<BridgeEvent[]>([]);

  function addEvent(label: string, data: unknown, ok = true) {
    setEvents((prev) =>
      [
        {
          id: ++_seq,
          ts: new Date().toLocaleTimeString(),
          label,
          data: JSON.stringify(data, null, 2),
          ok,
        },
        ...prev,
      ].slice(0, 30),
    );
  }

  // ── On mount: detect environment + register native→web callbacks ──────────
  useEffect(() => {
    setIsApp(isAppEnv());

    // Register callbacks Flutter can invoke on window.*
    window.onFlutterPlayTrack = (trackId) => {
      addEvent("onFlutterPlayTrack", { trackId });
    };
    window.onFlutterTogglePlayPause = (isPlaying) => {
      addEvent("onFlutterTogglePlayPause", { isPlaying });
    };
    window.onFlutterShuffleModeChange = (enabled) => {
      addEvent("onFlutterShuffleModeChange", { enabled });
    };
    window.onFlutterRepeatModeChange = (mode) => {
      addEvent("onFlutterRepeatModeChange", { mode });
    };
    window.onFlutterPlaylistRemove = (trackId) => {
      addEvent("onFlutterPlaylistRemove", { trackId });
    };
    window.onFlutterPlaylistReorder = (from, to) => {
      addEvent("onFlutterPlaylistReorder", { from, to });
    };
  }, []);

  // ── Bridge call helpers ───────────────────────────────────────────────────
  async function callBridge(name: string, args?: unknown): Promise<unknown> {
    if (!window.flutter_inappwebview) throw new Error("Bridge not available");
    return window.flutter_inappwebview.callHandler(name, args);
  }

  async function handleGetAppInfo() {
    try {
      const result = (await callBridge("appInfo")) as Record<string, unknown>;
      setAppInfo(result);
      addEvent("appInfo", result);
    } catch (e) {
      addEvent("appInfo", String(e), false);
    }
  }

  async function handleLogin(provider: string) {
    try {
      const result = (await callBridge("login", provider)) as { accessToken?: string; socialType?: string };
      if (!result?.accessToken) throw new Error("accessToken missing in response");
      setLoginResult(`✓ ${result.socialType} — token: ${result.accessToken}`);
      addEvent("login", result);
    } catch (e) {
      setLoginResult(`✗ ${String(e)}`);
      addEvent("login", String(e), false);
    }
  }

  async function handleIAP() {
    try {
      const result = await callBridge("openInAppPurchase", {
        policyId: "1",
        amount: "1000",
        storeCode: "apple_sample_1000",
      });
      setIapResult(`✓ ${JSON.stringify(result)}`);
      addEvent("openInAppPurchase", result);
    } catch (e) {
      setIapResult(`✗ ${String(e)}`);
      addEvent("openInAppPurchase", String(e), false);
    }
  }

  async function handleDownload() {
    try {
      const result = await callBridge("downloadFiles", {
        urls: ["https://example.com/image1.jpg", "https://example.com/image2.jpg"],
      });
      addEvent("downloadFiles", result);
    } catch (e) {
      addEvent("downloadFiles", String(e), false);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <main className="min-h-screen bg-white p-5 text-neutral-900">
      {/* Environment badge */}
      <div className="mb-6 flex items-center gap-3">
        <h1 className="text-xl font-bold">Sample App</h1>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isApp
              ? "bg-emerald-100 text-emerald-700"
              : "bg-neutral-100 text-neutral-500"
          }`}
        >
          {isApp ? "⬡ App WebView" : "○ Browser"}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ── appInfo ────────────────────────────────────────────────── */}
        <Card title="App Info">
          <button onClick={handleGetAppInfo} className={btn("sky")}>
            callHandler("appInfo")
          </button>
          {appInfo && (
            <pre className="mt-3 rounded bg-neutral-50 p-3 text-xs text-neutral-700 overflow-auto">
              {JSON.stringify(appInfo, null, 2)}
            </pre>
          )}
        </Card>

        {/* ── Login ──────────────────────────────────────────────────── */}
        <Card title="Native Login">
          <div className="flex flex-wrap gap-2">
            {["kakao", "naver", "google", "apple"].map((p) => (
              <button key={p} onClick={() => handleLogin(p)} className={btn("neutral")}>
                {p}
              </button>
            ))}
          </div>
          {loginResult && (
            <p
              className={`mt-3 rounded p-2 text-xs ${
                loginResult.startsWith("✓")
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {loginResult}
            </p>
          )}
        </Card>

        {/* ── IAP ────────────────────────────────────────────────────── */}
        <Card title="In-App Purchase">
          <button onClick={handleIAP} className={btn("violet")}>
            callHandler("openInAppPurchase")
          </button>
          {iapResult && (
            <p
              className={`mt-3 rounded p-2 text-xs ${
                iapResult.startsWith("✓")
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {iapResult}
            </p>
          )}
        </Card>

        {/* ── Download ───────────────────────────────────────────────── */}
        <Card title="Download Files">
          <button onClick={handleDownload} className={btn("amber")}>
            callHandler("downloadFiles")
          </button>
        </Card>
      </div>

      {/* ── Event log ────────────────────────────────────────────────── */}
      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-neutral-700">Bridge Event Log</h2>
          <button
            onClick={() => setEvents([])}
            className="text-xs text-neutral-400 hover:text-neutral-600"
          >
            clear
          </button>
        </div>
        {events.length === 0 ? (
          <p className="text-sm text-neutral-400">No events yet — call a handler or trigger a native callback from the harness.</p>
        ) : (
          <ul className="space-y-2">
            {events.map((ev) => (
              <li
                key={ev.id}
                className={`rounded-lg border p-3 text-xs ${
                  ev.ok ? "border-neutral-200 bg-neutral-50" : "border-rose-200 bg-rose-50"
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  <span className={ev.ok ? "text-emerald-600" : "text-rose-600"}>
                    {ev.ok ? "✓" : "✗"}
                  </span>
                  <span className="font-mono">{ev.label}</span>
                  <span className="text-neutral-400">{ev.ts}</span>
                </div>
                <pre className="mt-1.5 max-h-24 overflow-auto text-neutral-600">{ev.data}</pre>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-neutral-200 p-4">
      <h2 className="mb-3 text-sm font-semibold text-neutral-700">{title}</h2>
      {children}
    </div>
  );
}

function btn(color: "sky" | "violet" | "amber" | "neutral") {
  const base = "rounded-lg px-4 py-2 text-sm font-medium transition ";
  const colors: Record<string, string> = {
    sky:     "bg-sky-500 text-white hover:bg-sky-400",
    violet:  "bg-violet-500 text-white hover:bg-violet-400",
    amber:   "bg-amber-500 text-white hover:bg-amber-400",
    neutral: "border border-neutral-300 text-neutral-700 hover:bg-neutral-100",
  };
  return base + colors[color];
}
