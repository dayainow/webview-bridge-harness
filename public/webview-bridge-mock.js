/**
 * webview-bridge-mock.js
 *
 * Drop this file into /public of any Next.js (or static) project.
 * It mocks window.flutter_inappwebview.callHandler so you can develop
 * and test Flutter WebView bridge calls in a normal browser.
 *
 * Activation: load this script before React hydration when either:
 *   - the pathname starts with /harness/webview, OR
 *   - the query string contains webviewHarness=1
 *
 * Customisation: extend resolveHandler() at the bottom with your own
 * native handler names and return values.
 */
(function () {
  var HARNESS_QUERY = "webviewHarness";
  var CONFIG_KEY = "webviewHarness:config";

  function isHarnessActive() {
    try {
      var params = new URLSearchParams(window.location.search);
      return (
        window.location.pathname.indexOf("/harness/webview") === 0 ||
        params.get(HARNESS_QUERY) === "1"
      );
    } catch (_) {
      return false;
    }
  }

  if (!isHarnessActive()) return;

  // ─── Default config ──────────────────────────────────────────────────────
  // Override any field via the harness dashboard or localStorage directly.
  var defaultConfig = {
    enabled: true,
    latencyMs: 80,

    // appInfo: shape your app sends back from the native side.
    // Change these defaults to match your project's native contract.
    appInfo: {
      isApp: 1,
      device: "iOS",          // "iOS" | "Android"
      appType: "my-app",      // arbitrary string your app uses
      pushToken: "mock-push-token",
      version: "1.0.0-harness",
      store: "apple",         // "apple" | "google"
      isReview: false,
    },

    // Handler behaviour modes
    loginMode: "success",           // "success" | "fail" | "missing-token"
    iapMode: "success",             // "success" | "fail" | "cancel"
    downloadMode: "success",        // "success" | "fail"
    unknownHandlerMode: "success",  // "success" | "fail"
  };

  function mergeConfig(config) {
    var appInfo = Object.assign({}, defaultConfig.appInfo, config && config.appInfo);
    return Object.assign({}, defaultConfig, config || {}, { appInfo: appInfo });
  }

  function readConfig() {
    try {
      return mergeConfig(JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}"));
    } catch (_) {
      return mergeConfig({});
    }
  }

  function writeConfig(config) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(mergeConfig(config)));
  }

  var state = {
    config: readConfig(),
    logs: [],
    productIds: [],
  };

  // ─── Utilities ───────────────────────────────────────────────────────────
  function clone(value) {
    if (value === undefined) return undefined;
    try { return JSON.parse(JSON.stringify(value)); } catch (_) { return String(value); }
  }

  function log(entry) {
    var nextEntry = Object.assign(
      { id: Date.now() + "-" + Math.random().toString(16).slice(2), at: new Date().toISOString() },
      entry,
    );
    state.logs = [nextEntry].concat(state.logs).slice(0, 120);
    try {
      window.dispatchEvent(new CustomEvent("webview-harness:log", { detail: nextEntry }));
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          { type: "WEBVIEW_HARNESS_LOG", payload: nextEntry },
          window.location.origin,
        );
      }
    } catch (_) {}
  }

  function rejected(message) {
    var error = new Error(message);
    error.__webviewHarness = true;
    throw error;
  }

  // ─── Built-in handler implementations ────────────────────────────────────
  function handleLogin(args) {
    if (state.config.loginMode === "fail") rejected("Mock native login failed");
    if (state.config.loginMode === "missing-token") return { socialType: args || "social" };
    return {
      accessToken: "mock-native-access-token-" + (args || "social"),
      socialType: args || "social",
    };
  }

  function handleInAppPurchase(args) {
    if (state.config.iapMode === "fail") rejected("Mock in-app purchase failed");
    if (state.config.iapMode === "cancel") rejected("Mock in-app purchase cancelled");
    return {
      transactionId: "mock-transaction-" + Date.now(),
      policyId: args && args.policyId,
      amount: args && args.amount,
      storeCode: args && args.storeCode,
    };
  }

  function handleDownloadFiles(args) {
    if (state.config.downloadMode === "fail") rejected("Mock native download failed");
    var urls = (args && args.urls) || [];
    return { downloaded: urls.length, urls: urls };
  }

  // ─── Handler dispatch ────────────────────────────────────────────────────
  // Add your own project handlers here.
  function resolveHandler(handlerName, args) {
    switch (handlerName) {
      // ── Universal handlers (keep as-is) ──
      case "appInfo":
        return state.config.appInfo;
      case "login":
        return handleLogin(args);
      case "setTokens":
        localStorage.setItem("webviewHarness:lastTokens", JSON.stringify(args || {}));
        return { stored: true };
      case "clearTokens":
        localStorage.removeItem("webviewHarness:lastTokens");
        return { cleared: true };
      case "setupInAppPurchase":
        state.productIds = (args && args.productIds) || [];
        return { productIds: state.productIds };
      case "openInAppPurchase":
        return handleInAppPurchase(args);
      case "downloadFiles":
        return handleDownloadFiles(args);

      // ── Music player handlers (sample — remove if unused) ──
      case "showPlaylist":
      case "showLyrics":
      case "updatePlaylist":
      case "updatePlayState":
      case "hidePlaylist":
      case "notifyPlayTrack":
      case "updateShuffleMode":
      case "updateRepeatMode":
        return { ok: true, handlerName: handlerName, args: args };

      // ── Fallback ──
      default:
        if (state.config.unknownHandlerMode === "fail") {
          rejected("Unknown mock handler: " + handlerName);
        }
        return { ok: true, handlerName: handlerName, args: args };
    }
  }

  // ─── Bridge installation ─────────────────────────────────────────────────
  function installBridge() {
    if (!state.config.enabled) {
      delete window.flutter_inappwebview;
      log({ direction: "system", handlerName: "disabled" });
      return;
    }

    window.flutter_inappwebview = {
      callHandler: function (handlerName, args) {
        var latencyMs = Math.max(0, Number(state.config.latencyMs) || 0);
        log({ direction: "web-to-native", handlerName: handlerName, args: clone(args) });

        return new Promise(function (resolve, reject) {
          window.setTimeout(function () {
            try {
              var result = resolveHandler(handlerName, args);
              log({ direction: "native-to-web", handlerName: handlerName, result: clone(result) });
              resolve(result);
            } catch (error) {
              log({
                direction: "native-error",
                handlerName: handlerName,
                error: error && error.message ? error.message : String(error),
              });
              reject(error);
            }
          }, latencyMs);
        });
      },
    };

    log({ direction: "system", handlerName: "installed", result: clone(state.config.appInfo) });
  }

  // ─── Native-to-web callback emitter ─────────────────────────────────────
  // Trigger these from the harness dashboard to simulate native events.
  // Add your own callback names (e.g. onFlutterDeepLink) as needed.
  function emitFlutterCallback(callbackName) {
    var args = Array.prototype.slice.call(arguments, 1);
    var callback = window[callbackName];
    log({
      direction: "native-callback",
      handlerName: callbackName,
      args: clone(args),
      result: typeof callback === "function" ? "called" : "missing",
    });
    if (typeof callback === "function") return callback.apply(window, args);
    return undefined;
  }

  // ─── Payment popup message emitter ──────────────────────────────────────
  function emitPaymentMessage(type) {
    var event = new MessageEvent("message", { data: { type: type }, origin: window.location.origin });
    window.dispatchEvent(event);
    log({ direction: "window-message", handlerName: type });
  }

  // ─── Public API (window.__WEBVIEW_HARNESS__) ─────────────────────────────
  window.__WEBVIEW_HARNESS__ = {
    getConfig: function () { return clone(state.config); },
    setConfig: function (nextConfig) {
      state.config = mergeConfig(nextConfig);
      writeConfig(state.config);
      installBridge();
      return clone(state.config);
    },
    resetConfig: function () {
      state.config = mergeConfig({});
      writeConfig(state.config);
      installBridge();
      return clone(state.config);
    },
    getLogs: function () { return clone(state.logs); },
    clearLogs: function () { state.logs = []; },
    callHandler: function (handlerName, args) {
      return window.flutter_inappwebview.callHandler(handlerName, args);
    },
    emitFlutterCallback: emitFlutterCallback,
    emitPaymentMessage: emitPaymentMessage,
  };

  writeConfig(state.config);
  installBridge();
})();
