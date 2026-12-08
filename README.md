# MemoKok 메모콕

적기만 하면 일정이 되는 노트. 메모 속 날짜(한국어·영어)를 기기 안에서 알아듣고 일정으로 만들어 줍니다.

## 파일 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면과 디자인 |
| `app.js` | 앱 동작 (오늘·노트·달력·모음, 할 일, 기념일, 기록, 내보내기, 휴지통) |
| `parser.js` | 날짜·시간·반복 인식기 (한국어 + 영어, 기기 안에서만 처리) |
| `cloud.js` | Firebase 로그인(구글/애플)과 동기화 |
| `firebase-config.js` | **직접 채워 넣는 설정 파일** |
| `firestore.rules` | 내 노트는 나만 읽고 쓰게 하는 보안 규칙 |
| `manifest.webmanifest`, `sw.js`, `icons/` | 홈 화면 설치와 오프라인 동작 |
| `firebase.json` | (선택) Firebase Hosting으로 올릴 때 쓰는 설정 |

`firebase-config.js`를 비워 두면 로그인 없이 **이 기기에만 저장** 모드로 동작해요. 먼저 이 상태로 올려서 써 봐도 돼요.

---

## 1. GitHub Pages에 올리기

1. GitHub에서 새 저장소 `memokok`을 만들어요 (Public).
2. 이 폴더의 파일을 모두 올려요 (`.nojekyll` 포함, `README.md`는 선택).
3. 저장소 **Settings → Pages → Build and deployment**에서 Branch를 `main`, 폴더를 `/ (root)`로 고르고 Save.
4. 1~2분 뒤 `https://jongho88.github.io/memokok/` 에서 열려요.
5. 아이폰 Safari로 열고 **공유 → 홈 화면에 추가**를 누르면 앱처럼 설치돼요.

## 2. Firebase 연결 (구글 로그인 + 동기화)

1. [Firebase 콘솔](https://console.firebase.google.com)에서 **프로젝트 추가** → 이름 `memokok` (Google 애널리틱스는 꺼도 돼요).
2. **빌드 → Authentication → 시작하기 → Sign-in method**에서 **Google**을 사용 설정해요 (지원 이메일 선택).
3. **Authentication → 설정 → 승인된 도메인**에 `jongho88.github.io`를 추가해요.
4. **빌드 → Firestore Database → 데이터베이스 만들기** → 위치는 `nam5 (United States)` → **프로덕션 모드**로 시작.
5. Firestore의 **규칙** 탭에 `firestore.rules` 내용을 그대로 붙여 넣고 **게시**.
6. **프로젝트 설정(톱니바퀴) → 일반 → 내 앱 → 웹(`</>`)** 으로 앱을 추가해요 (이름 `MemoKok`, Hosting 체크는 안 해도 돼요).
7. 화면에 나오는 `firebaseConfig`의 값들을 `firebase-config.js`에 복사해 넣고 GitHub에 다시 올려요.

이제 앱을 열면 로그인 화면이 나오고, 로그인하면 폰·아이패드·맥에서 같은 노트가 보여요.
모두 Firebase **무료(Spark) 플랜** 안에서 동작해요. 결제 카드 등록은 필요 없어요.

### 아이폰 홈 화면 앱에서 로그인이 잘 안 될 때

아이폰은 홈 화면에 설치한 웹앱에서 다른 도메인으로 로그인 창을 여는 것을 가끔 막아요.
그럴 때는 앱을 **Firebase Hosting**에 올리면 로그인 창과 앱이 같은 도메인이라 안정적이에요 (무료):

```
npm install -g firebase-tools
firebase login
firebase use --add        # memokok 프로젝트 선택
firebase deploy           # https://<프로젝트ID>.web.app 에 올라가요 (보안 규칙도 함께 적용)
```

## 3. 애플 로그인 (나중에, 앱스토어 단계)

Apple Developer 계정(연 $99)이 생기면 Firebase Authentication에서 **Apple**을 설정하고,
`firebase-config.js`의 `appleSignIn`을 `true`로 바꾸면 버튼이 나타나요.

## 데이터 구조

`users/{uid}/notes/{noteId}` 문서 하나에 노트 한 개와 그 노트에서 만든 일정이 함께 들어가요.
인터넷이 없을 때 쓴 내용은 기기에 저장해 뒀다가, 연결되면 자동으로 올라가요.
