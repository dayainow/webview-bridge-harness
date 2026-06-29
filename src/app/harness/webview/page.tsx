"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  LogIn,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

type DeviceType = "iOS" | "Android";
type StoreType = "apple" | "google";
type LoginMode = "success" | "fail" | "missing-token";
type ResultMode = "success" | "fail";
type IapMode = "success" | "fail" | "cancel";

interface HarnessConfig {
  enabled: boolean;
  latencyMs: number;
  appInfo: {
    isApp: number;
    device: DeviceType;
    appType: string;
    pushToken: string;
    version: string;
    store: StoreType;
    isReview: boolean;
  };
  loginMode: LoginMode;
  iapMode: IapMode;
  downloadMode: ResultMode;
  unknownHandlerMode: ResultMode;
}

interface HarnessLog {
  id: string;
  at: string;
  direction: string;
  handlerName: string;
  args?: unknown;
  result?: unknown;
  error?: string;
}

interface HarnessApi {
  getConfig: () => HarnessConfig;
  setConfig: (config: HarnessConfig) => HarnessConfig;
  resetConfig: () => HarnessConfig;
  getLogs: () => HarnessLog[];
  clearLogs: () => void;
  callHandler: (handlerName: string, args?: unknown) => Promise<unknown>;
  emitFlutterCallback: (callbackName: string, ...args: unknown[]) => unknown;
  emitPaymentMessage: (type: "PAYMENT_COMPLETE" | "PAYMENT_FAIL") => void;
}

declare global {
  interface Window {
    __WEBVIEW_HARNESS__?: HarnessApi;
  }
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

const defaultConfig: HarnessConfig = {
  enabled: true,
  latencyMs: 80,
  appInfo: {
    isApp: 1,
    device: "iOS",
    appType: "my-app",
    pushToken: "mock-push-token",
    version: "1.0.0-harness",
    store: "apple",
    isReview: false,
  },
  loginMode: "success",
  iapMode: "success",
  downloadMode: "success",
  unknownHandlerMode: "success",
};

const CONFIG_KEY = "webviewHarness:config";

// ─── Callback presets (native → web) ──────────────────────────────────────────
// Edit these to match the Flutter callbacks your project uses.

const callbackPresets = [
  { label: "Track 101",     callbackName: "onFlutterPlayTrack",        args: ["101"] },
  { label: "Remove 101",    callbackName: "onFlutterPlaylistRemove",   args: ["101"] },
  { label: "Reorder 0→2",   callbackName: "onFlutterPlaylistReorder",  args: [0, 2] },
  { label: "Shuffle On",    callbackName: "onFlutterShuffleModeChange", args: [true] },
  { label: "Repeat One",    callbackName: "onFlutterRepeatModeChange",  args: ["one"] },
  { label: "Toggle Play",   callbackName: "onFlutterTogglePlayPause",   args: [true] },
] as const;

// ─── Native call presets (web → native) ───────────────────────────────────────
// Edit these to match the handlers your project calls from JS.

const nativeCallPresets = [
  { label: "appInfo",       handlerName: "appInfo",           args: undefined,                                                                icon: Smartphone },
  { label: "login:kakao",   handlerName: "login",             args: "kakao",                                                                  icon: LogIn },
  { label: "openIAP",       handlerName: "openInAppPurchase", args: { policyId: "1", amount: "1000", storeCode: "apple_item_1000" },           icon: CreditCard },
  { label: "downloadFiles", handlerName: "downloadFiles",     args: { urls: ["https://example.com/a.png", "https://example.com/b.png"] },      icon: Download },
] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function readStoredConfig(): HarnessConfig {
  if (typeof window === "undefined") return defaultConfig;
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}");
    return { ...defaultConfig, ...raw, appInfo: { ...defaultConfig.appInfo, ...raw?.appInfo } };
  } catch {
    return defaultConfig;
  }
}

function writeConfig(config: HarnessConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

function withHarnessQuery(path: string) {
  if (typeof window === "undefined") return path;
  const url = new URL(path || "/", window.location.origin);
  url.searchParams.set("webviewHarness", "1");
  url.searchParams.set("webviewHarnessFrame", "1");
  return `${url.pathname}${url.search}${url.hash}`;
}

function formatJson(value: unknown) {
  if (value === undefined) return "";
  return JSON.stringify(value, null, 2);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function WebviewHarnessPage() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [targetPath, setTargetPath] = useState("/sample");
  const [frameKey, setFrameKey] = useState(0);
  const [config, setConfig] = useState<HarnessConfig>(defaultConfig);
  const [logs, setLogs] = useState<HarnessLog[]>([]);
  const [lastResult, setLastResult] = useState("");
  const [currentFrameUrl, setCurrentFrameUrl] = useState("");
  const [customHandler, setCustomHandler] = useState("appInfo");
  const [customArgs, setCustomArgs] = useState("{}");

  useEffect(() => {
    const stored = readStoredConfig();
    setConfig(stored);
    writeConfig(stored);
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== "WEBVIEW_HARNESS_LOG") return;
      setLogs((current) => [event.data.payload, ...current].slice(0, 120));
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const frameSrc = useMemo(() => withHarnessQuery(targetPath), [targetPath]);

  const updateConfig = useCallback((nextConfig: HarnessConfig) => {
    setConfig(nextConfig);
    writeConfig(nextConfig);
    iframeRef.current?.contentWindow?.__WEBVIEW_HARNESS__?.setConfig(nextConfig);
  }, []);

  const patchConfig = useCallback(
    (patch: Partial<HarnessConfig>) => updateConfig({ ...config, ...patch }),
    [config, updateConfig],
  );

  const patchAppInfo = useCallback(
    (patch: Partial<HarnessConfig["appInfo"]>) =>
      updateConfig({ ...config, appInfo: { ...config.appInfo, ...patch } }),
    [config, updateConfig],
  );

  const reloadFrame = useCallback(() => {
    writeConfig(config);
    setCurrentFrameUrl("");
    setFrameKey((k) => k + 1);
  }, [config]);

  const resetHarness = useCallback(() => {
    setConfig(defaultConfig);
    writeConfig(defaultConfig);
    setLogs([]);
    setLastResult("");
    setFrameKey((k) => k + 1);
  }, []);

  const getFrameApi = useCallback(
    () => iframeRef.current?.contentWindow?.__WEBVIEW_HARNESS__,
    [],
  );

  const runNativeCall = useCallback(
    async (handlerName: string, args?: unknown) => {
      const api = getFrameApi();
      if (!api) { setLastResult("Harness API not ready — reload the frame first."); return; }
      try {
        const result = await api.callHandler(handlerName, args);
        setLastResult(formatJson(result));
      } catch (error) {
        setLastResult(error instanceof Error ? error.message : String(error));
      }
    },
    [getFrameApi],
  );

  const emitCallback = useCallback(
    (callbackName: string, args: readonly unknown[]) => {
      const api = getFrameApi();
      if (!api) { setLastResult("Harness API not ready — reload the frame first."); return; }
      const result = api.emitFlutterCallback(callbackName, ...args);
      setLastResult(result === undefined ? "undefined" : formatJson(result));
    },
    [getFrameApi],
  );

  const emitPaymentMessage = useCallback(
    (type: "PAYMENT_COMPLETE" | "PAYMENT_FAIL") => {
      const api = getFrameApi();
      if (!api) { setLastResult("Harness API not ready — reload the frame first."); return; }
      api.emitPaymentMessage(type);
      setLastResult(type);
    },
    [getFrameApi],
  );

  const clearTargetStorage = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.localStorage.removeItem("access_token");
    win.localStorage.removeItem("refresh_token");
    win.localStorage.removeItem("auth-storage");
    win.dispatchEvent(new CustomEvent("webview:harness:token-expired"));
    setLastResult("Cleared access_token, refresh_token, auth-storage");
  }, []);

  const runCustomHandler = useCallback(async () => {
    const trimmed = customArgs.trim();
    let parsed: unknown;
    if (trimmed) {
      try { parsed = JSON.parse(trimmed); }
      catch { setLastResult("Custom args must be valid JSON."); return; }
    }
    await runNativeCall(customHandler.trim(), parsed);
  }, [customArgs, customHandler, runNativeCall]);

  const copyFrameUrl = useCallback(async () => {
    await navigator.clipboard.writeText(`${window.location.origin}${frameSrc}`);
    setLastResult("Copied frame URL");
  }, [frameSrc]);

  const updateCurrentFrameUrl = useCallback(() => {
    try {
      const loc = iframeRef.current?.contentWindow?.location;
      if (!loc) return;
      setCurrentFrameUrl(`${loc.pathname}${loc.search}${loc.hash}`);
    } catch {
      setCurrentFrameUrl("Cross-origin frame");
    }
  }, []);

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="grid h-screen lg:grid-cols-[380px_minmax(0,1fr)]">

        {/* ── Sidebar ──────────────────────────────────────────────────── */}
        <aside className="overflow-y-auto border-b border-neutral-800 bg-neutral-900 p-4 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold">Webview Sandbox</h1>
              <p className="mt-1 text-xs text-neutral-400">Flutter bridge mock harness</p>
            </div>
            <button
              type="button"
              onClick={resetHarness}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-neutral-700 text-neutral-200 hover:bg-neutral-800"
              title="Reset harness"
            >
              <RotateCcw size={16} />
            </button>
          </div>

          {/* Target */}
          <section className="mt-5 rounded-lg border border-neutral-800 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Settings size={16} /> Target
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
                placeholder="/sample"
              />
              <button
                type="button"
                onClick={reloadFrame}
                title="Reload target"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-sky-500 text-white hover:bg-sky-400"
              >
                <RefreshCw size={16} />
              </button>
              <button
                type="button"
                onClick={copyFrameUrl}
                title="Copy target URL"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-neutral-700 hover:bg-neutral-800"
              >
                <Copy size={16} />
              </button>
            </div>
            <p className="mt-2 truncate font-mono text-xs text-neutral-500">
              Current: {currentFrameUrl || frameSrc}
            </p>
          </section>

          {/* App Info */}
          <section className="mt-4 rounded-lg border border-neutral-800 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Smartphone size={16} /> App Info
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <select
                value={config.appInfo.device}
                onChange={(e) => patchAppInfo({ device: e.target.value as DeviceType })}
                className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
              >
                <option value="iOS">iOS</option>
                <option value="Android">Android</option>
              </select>
              <select
                value={config.appInfo.store}
                onChange={(e) => patchAppInfo({ store: e.target.value as StoreType })}
                className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
              >
                <option value="apple">apple</option>
                <option value="google">google</option>
              </select>
              <input
                value={config.appInfo.version}
                onChange={(e) => patchAppInfo({ version: e.target.value })}
                className="col-span-2 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
                placeholder="version"
              />
              <label className="col-span-2 flex items-center gap-2 rounded-md border border-neutral-700 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={config.appInfo.isReview}
                  onChange={(e) => patchAppInfo({ isReview: e.target.checked })}
                />
                Review mode
              </label>
            </div>
          </section>

          {/* Handler Modes */}
          <section className="mt-4 rounded-lg border border-neutral-800 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Activity size={16} /> Handler Modes
            </div>
            <div className="mt-3 space-y-2">
              <label className="block text-xs text-neutral-400">login</label>
              <select
                value={config.loginMode}
                onChange={(e) => patchConfig({ loginMode: e.target.value as LoginMode })}
                className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
              >
                <option value="success">success</option>
                <option value="fail">fail</option>
                <option value="missing-token">missing-token</option>
              </select>
              <label className="block text-xs text-neutral-400">openInAppPurchase</label>
              <select
                value={config.iapMode}
                onChange={(e) => patchConfig({ iapMode: e.target.value as IapMode })}
                className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
              >
                <option value="success">success</option>
                <option value="fail">fail</option>
                <option value="cancel">cancel</option>
              </select>
              <label className="block text-xs text-neutral-400">downloadFiles</label>
              <select
                value={config.downloadMode}
                onChange={(e) => patchConfig({ downloadMode: e.target.value as ResultMode })}
                className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
              >
                <option value="success">success</option>
                <option value="fail">fail</option>
              </select>
            </div>
          </section>

          {/* Native Calls */}
          <section className="mt-4 rounded-lg border border-neutral-800 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Send size={16} /> Native Calls
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {nativeCallPresets.map((preset) => {
                const Icon = preset.icon;
                return (
                  <button
                    key={preset.handlerName}
                    type="button"
                    onClick={() => runNativeCall(preset.handlerName, preset.args)}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800"
                  >
                    <Icon size={14} /> {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 space-y-2">
              <input
                value={customHandler}
                onChange={(e) => setCustomHandler(e.target.value)}
                className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
                placeholder="handlerName"
              />
              <textarea
                value={customArgs}
                onChange={(e) => setCustomArgs(e.target.value)}
                className="h-20 w-full resize-none rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 font-mono text-xs"
                placeholder="{}"
              />
              <button
                type="button"
                onClick={runCustomHandler}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-sky-500 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-400"
              >
                <Play size={15} /> Run
              </button>
            </div>
          </section>

          {/* Native Events */}
          <section className="mt-4 rounded-lg border border-neutral-800 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare size={16} /> Native Events
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {callbackPresets.map((preset) => (
                <button
                  key={`${preset.callbackName}-${preset.label}`}
                  type="button"
                  onClick={() => emitCallback(preset.callbackName, preset.args)}
                  className="rounded-md border border-neutral-700 px-3 py-2 text-xs hover:bg-neutral-800"
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => emitPaymentMessage("PAYMENT_COMPLETE")}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-emerald-700 px-3 py-2 text-xs text-emerald-200 hover:bg-emerald-950"
              >
                <CheckCircle2 size={14} /> Payment OK
              </button>
              <button
                type="button"
                onClick={() => emitPaymentMessage("PAYMENT_FAIL")}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-amber-700 px-3 py-2 text-xs text-amber-200 hover:bg-amber-950"
              >
                <AlertTriangle size={14} /> Payment Fail
              </button>
              <button
                type="button"
                onClick={clearTargetStorage}
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-md border border-rose-800 px-3 py-2 text-xs text-rose-200 hover:bg-rose-950"
              >
                <Trash2 size={14} /> Clear Auth Storage
              </button>
            </div>
          </section>
        </aside>

        {/* ── Right: iframe + logs ──────────────────────────────────────── */}
        <section className="grid h-screen grid-rows-[minmax(0,1fr)_260px]">
          <div className="bg-neutral-900 p-3">
            <div className="h-full overflow-hidden rounded-lg border border-neutral-800 bg-white">
              <iframe
                key={frameKey}
                ref={iframeRef}
                src={frameSrc}
                onLoad={updateCurrentFrameUrl}
                title="Webview target"
                className="h-full w-full"
              />
            </div>
          </div>

          <div className="grid border-t border-neutral-800 bg-neutral-950 lg:grid-cols-[minmax(0,1fr)_360px]">
            {/* Bridge Log */}
            <div className="overflow-auto p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Bridge Log</h2>
                <button
                  type="button"
                  onClick={() => { getFrameApi()?.clearLogs(); setLogs([]); }}
                  title="Clear logs"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-neutral-700 hover:bg-neutral-800"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="space-y-2">
                {logs.length === 0 ? (
                  <p className="text-sm text-neutral-500">No bridge calls yet.</p>
                ) : (
                  logs.map((entry) => (
                    <div key={entry.id} className="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-neutral-500">{new Date(entry.at).toLocaleTimeString()}</span>
                        <span className="rounded bg-neutral-800 px-2 py-0.5 text-neutral-200">{entry.direction}</span>
                        <span className="font-mono text-sky-300">{entry.handlerName}</span>
                        {entry.error && <span className="text-rose-300">{entry.error}</span>}
                      </div>
                      {(entry.args !== undefined || entry.result !== undefined) && (
                        <pre className="mt-2 max-h-28 overflow-auto rounded bg-neutral-950 p-2 text-xs text-neutral-300">
                          {formatJson({ args: entry.args, result: entry.result })}
                        </pre>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Last Result */}
            <div className="border-t border-neutral-800 p-4 lg:border-l lg:border-t-0">
              <h2 className="text-sm font-semibold">Last Result</h2>
              <pre className="mt-3 h-[198px] overflow-auto rounded-md border border-neutral-800 bg-neutral-900 p-3 text-xs text-neutral-300">
                {lastResult || "Ready"}
              </pre>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
