# webview-bridge-harness

Flutter WebView 브릿지를 브라우저에서 목(Mock)으로 대체해, 네이티브 앱 없이 웹 화면을 개발·검증하는 Next.js 15 기반 샌드박스입니다.

![Harness Dashboard](docs/harness-dashboard.png)

## 무엇인가

Flutter 앱이 `flutter_inappwebview`로 웹 페이지를 임베드할 때, 웹 측은 `window.flutter_inappwebview.callHandler`로 네이티브 함수(로그인·결제·다운로드 등)를 호출하고, Flutter는 `window.*` 콜백을 통해 웹으로 이벤트를 보냅니다.

이 하네스는 그 브릿지를 브라우저 안에서 완전히 목으로 대체합니다. 네이티브 앱 없이 웹 화면의 브릿지 연동을 개발·테스트할 수 있습니다.

## 주요 기능

- **목 브릿지 런타임** — `public/webview-bridge-mock.js`가 React 하이드레이션 이전에 `window.flutter_inappwebview.callHandler`와 `window.__WEBVIEW_HARNESS__`를 설치합니다
- **대시보드** (`/harness/webview`) — 핸들러 응답 모드(성공/실패/취소) 제어, 실시간 브릿지 로그, 네이티브 콜 프리셋, 네이티브→웹 콜백 에미터를 포함한 컨트롤 패널
- **샘플 앱** (`/sample`) — appInfo · 로그인 · IAP · 파일 다운로드 호출을 시연하는 타겟 페이지

## 시작하기

```bash
npm install
npm run dev        # → http://localhost:3000
```

**http://localhost:3000/harness/webview** 를 열면 오른쪽 iframe에 샘플 앱이 로드됩니다.

## 프로젝트 구조

```
public/
  webview-bridge-mock.js   ← 목 런타임 (자신의 프로젝트에 그대로 복사)
src/app/
  layout.tsx               ← 하이드레이션 전 목 스크립트 로드
  page.tsx                 ← 랜딩 페이지
  harness/
    webview/page.tsx       ← 하네스 대시보드
    webview-login-result/  ← 로그인 성공 결과 페이지
  sample/page.tsx          ← 샘플 타겟 앱
```

## 내 프로젝트에 적용하기

### 1. 목 런타임 복사

`public/webview-bridge-mock.js`를 자신의 프로젝트 `public/` 폴더에 복사합니다.

### 2. React 하이드레이션 전에 로드

루트 `layout.tsx`에 추가합니다:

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

`?webviewHarness=1` 파라미터가 있거나 `/harness/webview`로 시작하는 경로에서만 로드되므로 프로덕션에는 영향이 없습니다.

### 3. 프리셋 커스텀

`src/app/harness/webview/page.tsx` 상단의 배열만 수정하면 됩니다:

```ts
// Flutter → 웹 콜백 프리셋 (native-to-web)
const callbackPresets = [
  { label: "트랙 재생", callbackName: "onFlutterPlayTrack", args: ["101"] },
  // 여기에 추가
];

// 웹 → 네이티브 핸들러 프리셋 (web-to-native)
const nativeCallPresets = [
  { label: "appInfo", handlerName: "appInfo", args: undefined, icon: Smartphone },
  // 여기에 추가
];
```

### 4. 핸들러 추가

`public/webview-bridge-mock.js`의 `resolveHandler()` 함수에 추가합니다:

```js
// 프로젝트 전용 핸들러를 여기에 추가
if (name === "myCustomHandler") {
  return { success: true };
}
```

## 핸들러 모드

| 핸들러 | 지원 모드 |
|---|---|
| `login` | `success` · `fail` · `missing-token` |
| `openInAppPurchase` | `success` · `fail` · `cancel` |
| `downloadFiles` | `success` · `fail` |

모드는 대시보드 사이드바에서 변경하며, `localStorage`에 저장되어 iframe 내비게이션 이후에도 유지됩니다.

## `window.__WEBVIEW_HARNESS__` API

목 런타임이 노출하는 공개 API입니다. 대시보드나 자동화 테스트 스크립트에서 사용할 수 있습니다:

```ts
__WEBVIEW_HARNESS__.getConfig()                          // 현재 설정 조회
__WEBVIEW_HARNESS__.setConfig(config)                    // 설정 실시간 변경
__WEBVIEW_HARNESS__.getLogs()                            // 브릿지 로그 배열
__WEBVIEW_HARNESS__.clearLogs()                          // 로그 초기화
__WEBVIEW_HARNESS__.callHandler(name, args?)             // 핸들러 직접 호출
__WEBVIEW_HARNESS__.emitFlutterCallback(name, ...args)   // native→web 콜백 발화
__WEBVIEW_HARNESS__.emitPaymentMessage(type)             // "PAYMENT_COMPLETE" | "PAYMENT_FAIL"
```

## 샘플 앱

![Sample App](docs/sample-app.png)

`/sample` 페이지는 최소 통합 패턴을 보여줍니다:

- 하네스 환경 여부 감지 (`window.flutter_inappwebview` 존재 확인)
- `useEffect`에서 `window.*` 콜백 등록
- `window.flutter_inappwebview.callHandler`로 브릿지 핸들러 호출
- 인페이지 브릿지 이벤트 로그로 결과 확인

실제 앱 페이지 작성 시 시작점으로 사용하세요.

## 라이선스

MIT
