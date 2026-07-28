# 매크로 지표 (iPhone 앱)

주식 매매 참고용 거시경제 실시간 지표 앱입니다. Expo(React Native)로 만들어서
**Mac 없이 Windows에서도** 아이폰에 올릴 수 있습니다.

앱은 네이티브 fetch를 쓰기 때문에 웹 버전(`../widget/index.html`)과 달리 CORS 우회가 필요 없습니다.

---

## 실행 (가장 빠른 방법 — Expo Go)

Mac도, 애플 개발자 계정도 필요 없습니다.

1. 아이폰에 App Store에서 **Expo Go** 설치 (무료)
2. PC에서:

   ```powershell
   cd mobile
   cmd /c "npm install"
   cmd /c "npx expo start"
   ```

3. 터미널에 뜬 **QR 코드를 아이폰 카메라로 스캔** → Expo Go에서 앱이 실행됩니다

> **PC와 아이폰이 같은 Wi-Fi에 있어야 합니다.**
> 회사 네트워크 등에서 연결이 안 되면 `npx expo start --tunnel`을 쓰세요.

이 방식은 Expo Go 안에서 도는 형태라, 홈 화면에 독립 아이콘으로 남지는 않습니다.
그걸 원하면 아래 "독립 앱으로 빌드"를 보세요.

## 독립 앱으로 빌드 (선택)

홈 화면에 자체 아이콘을 가진 앱으로 설치하려면 실제 iOS 빌드가 필요합니다.
**Apple Developer Program 연 $99 계정이 필요합니다.**

```powershell
cmd /c "npm install -g eas-cli"
cmd /c "eas login"
cmd /c "eas build --platform ios --profile preview"
```

EAS는 클라우드의 macOS에서 빌드하므로 Windows에서도 됩니다.
빌드가 끝나면 나오는 링크를 아이폰에서 열어 설치하거나, TestFlight로 배포합니다.

---

## 기능

- **지표 21개** — 지수 / 선물·변동성 / 금리 / 환율 / 원자재
- **당겨서 새로고침** — 완료 시 햅틱 피드백
- **자동 갱신** — 포그라운드에서 60초마다. 앱을 다시 열면 즉시 갱신
- **개장 표시** — KRX / NYSE 정규장 여부 (초록 점)
- **색상 전환** — 국내 관행(상승 빨강/하락 파랑) ↔ 국제 관행(상승 초록/하락 빨강), 선택 저장
- **오프라인 대비** — 마지막 값을 저장해 두고, 갱신 실패 시 흐리게 표시

## 코드 구조

```
mobile/
├── App.tsx                        # 화면 조립, 갱신 주기, 상태 관리
├── src/
│   ├── indicators.ts              # 지표 정의 (여기만 고치면 지표 추가/삭제)
│   ├── api.ts                     # Yahoo Finance 호출·파싱
│   ├── format.ts                  # 가격·변동폭 표기 규칙
│   ├── market.ts                  # 개장 여부 (서머타임 직접 계산)
│   ├── storage.ts                 # AsyncStorage 캐시
│   ├── theme.ts                   # 색상 토큰
│   └── components/
│       ├── IndicatorCard.tsx
│       ├── Sparkline.tsx
│       └── Chips.tsx
```

### 지표 추가

`src/indicators.ts`의 `GROUPS`에 한 줄 추가하면 됩니다.

```ts
{ symbol: '^RUT', label: '러셀2000', type: 'index' }
```

- `symbol` — Yahoo Finance 티커 (finance.yahoo.com에서 검색해 확인)
- `type` — `index` / `rate` / `fx` / `commodity` / `vol`. 표시 형식을 결정합니다.

---

## 알아둘 점

- **지연 시세** — Yahoo 무료 데이터는 15~20분 지연될 수 있습니다. 장중 흐름 확인용이지 초단타용이 아닙니다.
- **비공식 API** — Yahoo가 응답 형식을 바꾸면 멈출 수 있습니다. 일부 지표만 실패해도 나머지는 계속 표시됩니다.
- **개장 표시** — 정규장 시간만 계산하며 공휴일은 반영하지 않습니다. Hermes 엔진의 `Intl` 타임존 지원이 기기마다 달라서, 서머타임을 포함한 시차를 직접 계산합니다.
- **백그라운드 갱신 없음** — 앱이 화면에 떠 있을 때만 갱신합니다. 홈 화면에 상시 표시하고 싶으면 `../widget/macro-widget.js`(Scriptable 위젯)를 함께 쓰세요.
- **웹 미리보기** — `npm run web`으로 브라우저에서도 확인할 수 있습니다. `react-dom` / `react-native-web`은 이 용도로만 쓰이는 devDependency라 iOS 빌드에는 포함되지 않습니다.

투자 판단의 책임은 본인에게 있습니다.
