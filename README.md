# MemoKok 메모콕

적기만 하면 일정이 되는 노트. 주소: **https://memokok.pages.dev**

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면과 디자인 |
| `app.js` | 앱 동작 (오늘·노트·달력·모음, 할 일, 기념일, 기록, 내보내기, 휴지통, 공유, QR) |
| `parser.js` | 날짜·시간·반복 인식기 (한국어 + 영어, 기기 안에서만 처리) |
| `cloud.js` | Firebase 로그인(구글/애플)과 동기화 |
| `firebase-config.js` | **설정 파일** — Firebase 값(입력 완료), 앱 주소, 카카오 JavaScript 키 |
| `firestore.rules` | 내 노트는 나만 읽고 쓰게 하는 보안 규칙 |
| `manifest.webmanifest`, `sw.js`, `icons/` | 홈 화면 설치, 오프라인 동작, 공유 이미지 |

---

## 1. GitHub에 올리기 (Cloudflare가 여기서 가져가요)

1. GitHub에 `memokok` 저장소를 만들어요 (이미 있으면 그대로 사용).
2. 이 폴더의 파일을 전부 올려요 (기존 파일은 덮어쓰기).
   - 저장소 화면 **Add file → Upload files** → 파일과 `icons` 폴더를 끌어다 놓기 → **Commit changes**

## 2. Cloudflare Pages로 memokok.pages.dev 만들기 (무료)

1. dash.cloudflare.com 에 가입/로그인해요.
2. 왼쪽 메뉴 **Workers & Pages** → **Create** (만들기) → **Pages** 탭 → **Import an existing Git repository** (Git에 연결).
3. **GitHub 연결**을 허용하고 `memokok` 저장소를 골라요.
4. 설정 화면에서:
   - Project name: `memokok` → 주소가 `memokok.pages.dev`가 돼요 (이미 쓰는 사람이 있으면 다른 이름이 붙어요).
   - Framework preset: **None**
   - Build command: **비워 두기**
   - Build output directory: **비워 두기** (또는 `/`)
5. **Save and Deploy** → 1분쯤 뒤 `https://memokok.pages.dev` 에서 열려요.
6. 이제부터 GitHub에 파일을 올리면 Cloudflare가 **자동으로 다시 배포**해요.

> GitHub Pages(Settings → Pages)를 켜 두었다면 꺼도 돼요. 주소가 두 개면 헷갈려요.

## 3. Firebase에 새 주소 허용하기

Firebase 콘솔 → **Authentication → Settings → Authorized domains → Add domain** → `memokok.pages.dev` 추가.

(이걸 빼먹으면 로그인 때 `auth/unauthorized-domain` 오류가 나요.)

## 4. 카카오톡 공유 켜기

1. developers.kakao.com → **내 애플리케이션** → 메모콕에 쓸 앱 선택 (없으면 **애플리케이션 추가하기**, 앱 이름 `메모콕`).
2. **[앱] → [플랫폼 키] → JavaScript 키**에서:
   - **JavaScript SDK 도메인**에 `https://memokok.pages.dev` 를 등록해요.
   - **JavaScript 키**를 복사해요.
3. 같은 앱의 **플랫폼 → Web → 사이트 도메인**에도 `https://memokok.pages.dev` 가 있어야 메시지 속 링크가 열려요. (메뉴 이름은 콘솔 업데이트에 따라 조금 다를 수 있어요.)
4. `firebase-config.js`의 `kakaoJsKey = ''` 따옴표 안에 JavaScript 키를 넣고 GitHub에 다시 올려요.

키를 넣기 전에는 "카카오톡으로 보내기"를 누르면 휴대폰 기본 공유 화면이 떠요 (거기서 카카오톡을 골라도 돼요).

## 5. 아이폰에 설치

Safari로 `https://memokok.pages.dev` 열기 → **공유 → 홈 화면에 추가**.

---

## 참고

- **QR 코드**: 오른쪽 위 QR 아이콘이나 설정 → 메모콕 공유하기 → QR 코드 보기. 다른 폰 카메라로 찍으면 앱이 열려요.
- **예시 데이터 없음**: 새 사용자는 빈 화면에서 시작해요.
- **애플 로그인**: Apple Developer 계정이 생기면 Firebase에서 Apple을 켜고 `appleSignIn = true`.
- **데이터 구조**: `users/{uid}/notes/{noteId}` 문서 하나에 노트와 그 노트의 일정이 함께 저장돼요.
