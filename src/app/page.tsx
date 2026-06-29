import Link from "next/link";

export default function IndexPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <div className="text-center">
        <h1 className="text-2xl font-bold">Webview Bridge Harness</h1>
        <p className="mt-2 text-neutral-400 text-sm">
          Flutter WebView bridge mock for browser-based development
        </p>
      </div>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        <Link
          href="/harness/webview"
          className="rounded-lg bg-sky-500 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-sky-400"
        >
          Open Harness Dashboard
        </Link>
        <Link
          href="/sample"
          className="rounded-lg border border-neutral-700 px-4 py-3 text-center text-sm text-neutral-300 hover:bg-neutral-800"
        >
          View Sample App
        </Link>
      </div>
    </main>
  );
}
