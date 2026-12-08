// Firebase 설정 — README의 "2. Firebase 연결" 순서대로 값을 채워 넣으세요.
// Firebase 콘솔 > 프로젝트 설정(톱니바퀴) > 일반 > 내 앱 > "SDK 설정 및 구성"에 있는 값을 그대로 복사하면 돼요.
// apiKey를 비워 두면 로그인 없이 "이 기기에만 저장" 모드로 동작해요.
// (이 값들은 공개되어도 괜찮은 값이에요. 데이터 보호는 firestore.rules가 맡아요.)

export const firebaseConfig = {
  apiKey: "AIzaSyDa0HWPAHTkLmkrUvdF3qZuSjLnwGcKx2g",
  authDomain: "memokok.firebaseapp.com",
  projectId: "memokok",
  storageBucket: "memokok.firebasestorage.app",
  messagingSenderId: "503948526148",
  appId: "1:503948526148:web:a3e4496f1c2e3ccef8b211"
};

// 애플 로그인은 Apple Developer 계정(연 $99)이 있어야 켤 수 있어요.
// Firebase 콘솔에서 Apple 로그인을 설정한 뒤 true로 바꾸세요.
export const appleSignIn = false;

// 앱 주소 — QR 코드와 카카오톡 공유에 쓰여요.
export const appUrl = 'https://memokok.pages.dev/';

// 카카오 JavaScript 키 — 카카오디벨로퍼스 > 내 애플리케이션 > [앱] > [플랫폼 키] > JavaScript 키.
// 비워 두면 "카카오톡으로 보내기" 대신 휴대폰 기본 공유 화면이 열려요.
export const kakaoJsKey = 'f15dc7f92a79c3dae7855c1140eb819b';
