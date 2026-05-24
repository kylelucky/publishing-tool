# Publishing Tool

퍼블리셔를 위한 비주얼 디자인 에디터 (Electron 데스크탑 앱).

HTML 파일을 열고, 미리보기에서 요소를 클릭하면 색상·폰트·간격·레이아웃·HTML 구조를 즉시 수정할 수 있습니다. 변경사항은 깔끔한 CSS 파일로 내보낼 수 있습니다.

## 실행

```powershell
# PowerShell 실행 정책에 막힐 경우 cmd 사용
cmd /c "npm install"
cmd /c "npx electron ."
```

> 또는 `npm start` (시스템에 따라 실행정책 허용 필요)

## 주요 기능

| 영역 | 편집 가능 항목 |
|------|----------------|
| 색상 | 텍스트 색상, 배경 색상, 불투명도 |
| 타이포그래피 | 폰트 패밀리, 크기, 굵기, 줄간격, 자간, 정렬 |
| 간격 | 마진/패딩 (DevTools 스타일 박스 모델) |
| 레이아웃 | display, flex 속성, width/height, border-radius |
| HTML 구조 | innerHTML 직접 편집 |

### 워크플로우 기능

- **Undo / Redo** — `Ctrl+Z` / `Ctrl+Y` (`Ctrl+Shift+Z`) 또는 툴바 버튼. 모든 스타일 변경이 히스토리에 쌓이고, undo 시 원래 값으로 복귀하면 변경 카운트도 자동으로 차감됩니다.
- **원본 CSS 직접 수정** — 「원본 저장」 버튼이 HTML이 참조하는 `<link rel="stylesheet">` 파일을 자동 탐지해 해당 셀렉터의 declaration을 in-place로 수정 (없으면 파일 끝에 새 규칙 append). 확인 다이얼로그 → 저장 → 미리보기 자동 새로고침.
- **반응형 미리보기** — 미리보기 상단에서 `자동 / 320 / 768 / 1024 / 1440` 너비를 토글. 디바이스 프레임에 현재 너비 라벨이 표시되고, 0.2s 트랜지션으로 부드럽게 리사이즈됩니다.

## 사용 흐름

1. **파일 열기** — 좌상단 「파일 열기」로 HTML 파일 선택 (`samples/landing.html` 포함)
2. **요소 선택** — 미리보기에서 수정하고 싶은 요소를 클릭
3. **속성 수정** — 우측 속성 패널에서 색상·폰트·간격 등 조정 (실시간 반영)
4. **CSS 내보내기** — 상단 「CSS 내보내기」로 변경 CSS를 클립보드/파일로 추출

## 프로젝트 구조

```
Publishing Tool/
├── main.js              # Electron 메인 프로세스
├── preload.js           # 메인 윈도우 IPC 브리지
├── webview-preload.js   # 미리보기에 주입되는 인스펙터 스크립트
├── renderer/
│   ├── index.html       # 앱 UI
│   ├── app.css          # 다크 테마 스타일
│   └── js/app.js        # 앱 로직
└── samples/
    └── landing.html     # 테스트용 샘플 페이지
```

## 동작 원리

- 사용자 HTML 파일을 `<webview>`로 로드
- `webview-preload.js`가 자동 주입되어 hover/click 인스펙터 활성화
- 요소 클릭 시 computed style + 셀렉터를 메인 앱으로 전달 (`ipcRenderer.sendToHost`)
- 속성 변경 시 `webview.send('apply-style', ...)`로 다시 인라인 스타일 적용
- 모든 변경을 `{ selector: { property: value } }` 로 추적
- 「내보내기」 클릭 시 CSS 규칙으로 변환

## 알려진 제약

- 셀렉터는 `:nth-of-type` 기반 경로 — 마크업이 바뀌면 다시 매칭해야 할 수 있음
- 외부 CDN 리소스는 file:// 환경 CORS로 일부 차단 가능
- 변경사항은 자동으로 원본 CSS에 병합되지 않음 (오버라이드 CSS로 분리 export)
