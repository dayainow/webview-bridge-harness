import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Webview Bridge Harness",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/*
          Loads the mock runtime before React hydration when:
          - pathname starts with /harness/webview, OR
          - query string contains webviewHarness=1

          Copy this script block into your own project's layout.tsx.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var params = new URLSearchParams(window.location.search);
                  var active =
                    window.location.pathname.indexOf('/harness/webview') === 0 ||
                    params.get('webviewHarness') === '1';
                  if (active) {
                    document.write('<script src="/webview-bridge-mock.js"><\\/script>');
                  }
                } catch (_) {}
              })();
            `,
          }}
        />
      </head>
      <body className="bg-neutral-950 text-neutral-100">{children}</body>
    </html>
  );
}
