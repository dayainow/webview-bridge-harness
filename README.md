# webview-bridge-harness

A standalone Next.js 15 sandbox for developing and testing Flutter WebView bridge integrations — without a native app.

![Harness Dashboard](docs/harness-dashboard.png)

## What it is

When a Flutter app embeds a web page via `flutter_inappwebview`, it exposes a bridge (`window.flutter_inappwebview.callHandler`) that the web page uses to call native functions (login, IAP, downloads, etc.) and registers callbacks on `window.*` that Flutter calls back into.

This harness mocks that bridge in the browser so you can develop and test the web side completely independently of the native app.

## Features

- **Mock bridge runtime** — `public/webview-bridge-mock.js` installs `window.flutter_inappwebview.callHandler` and `window.__WEBVIEW_HARNESS__` before React hydration
- **Dashboard** (`/harness/webview`) — control panel with configurable handler modes (success / fail / cancel), live bridge log, native call presets, and native-to-web callback emitters
- **Sample app** (`/sample`) — reference target page demonstrating appInfo, login, IAP, and downloadFiles calls

## Getting started

```bash
npm install
npm run dev        # → http://localhost:3000
```

Open **http://localhost:3000/harness/webview** — the sample app loads in the iframe on the right.

## Project structure

```
public/
  webview-bridge-mock.js   ← mock runtime (copy this into your own project)
src/app/
  layout.tsx               ← loads mock script before hydration
  page.tsx                 ← landing page
  harness/
    webview/page.tsx       ← harness dashboard
    webview-login-result/  ← login success result page
  sample/page.tsx          ← sample target app
```

## Using in your own project

### 1. Copy the mock runtime

Copy `public/webview-bridge-mock.js` into your project's `public/` folder.

### 2. Load it before React hydration

In your root `layout.tsx`:

```tsx
<script dangerouslySetInnerHTML={{ __html: `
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
` }} />
```

The mock is only loaded when `?webviewHarness=1` is in the URL or the path starts with `/harness/webview`, so production is unaffected.

### 3. Customise presets

Edit the top of `src/app/harness/webview/page.tsx`:

```ts
// Callbacks Flutter sends → web (native-to-web)
const callbackPresets = [
  { label: "Play track",  callbackName: "onFlutterPlayTrack", args: ["101"] },
  // …add your own
];

// Handlers web calls → native (web-to-native)
const nativeCallPresets = [
  { label: "appInfo", handlerName: "appInfo", args: undefined, icon: Smartphone },
  // …add your own
];
```

### 4. Add your own handlers to the mock

In `public/webview-bridge-mock.js`, find the `resolveHandler()` function and add your project-specific handlers:

```js
// Add your own project handlers here
if (name === "myCustomHandler") {
  return { success: true };
}
```

## Handler modes

| Handler | Modes |
|---|---|
| `login` | `success` · `fail` · `missing-token` |
| `openInAppPurchase` | `success` · `fail` · `cancel` |
| `downloadFiles` | `success` · `fail` |

Modes are controlled from the dashboard sidebar and persist in `localStorage` so they survive iframe navigation.

## `window.__WEBVIEW_HARNESS__` API

The mock exposes a public API for the dashboard (and your own test scripts) to use:

```ts
__WEBVIEW_HARNESS__.getConfig()                          // read current config
__WEBVIEW_HARNESS__.setConfig(config)                    // update config live
__WEBVIEW_HARNESS__.getLogs()                            // array of bridge log entries
__WEBVIEW_HARNESS__.clearLogs()
__WEBVIEW_HARNESS__.callHandler(name, args?)             // call a handler programmatically
__WEBVIEW_HARNESS__.emitFlutterCallback(name, ...args)   // fire a native→web callback
__WEBVIEW_HARNESS__.emitPaymentMessage(type)             // "PAYMENT_COMPLETE" | "PAYMENT_FAIL"
```

## Sample app

![Sample App](docs/sample-app.png)

The sample app at `/sample` shows the minimum integration pattern:

- Detects whether it's running inside the harness (`window.flutter_inappwebview` present)
- Registers native-to-web callbacks on `window.*` in `useEffect`
- Calls bridge handlers with `window.flutter_inappwebview.callHandler`
- Logs all events to an in-page bridge event log

Use it as a starting template for your real app pages.

## License

MIT
