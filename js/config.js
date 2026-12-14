// config.js — 행사 설정. 문항은 data/questions.json (진행자 화면만 불러온다)

export const EVENT = {
  title: '제8회 한바탕전주 시민대토론회 실시간 참여형 퀴즈',
  subtitle: '우리가 몰랐던\n전주의 10가지 이야기',   // \n 자리에서 줄을 바꾼다
  lobbyMessage: 'QR코드로 접속해 우리 팀을 골라 주세요.',
  // 대기 화면 QR이 가리킬 참가자 주소. 진행자 화면을 어디서 열든(내 컴퓨터의 localhost 포함) 항상 이 주소로 QR을 만든다.
  joinUrl: 'https://lalaseohyun.github.io/bme-quiz/',
  teamLabel: '팀',
  teamCount: 10,
  teamNames: {},            // 비워 두면 1팀, 2팀 … 으로 표시. 예) { 1: '심박팀' } (키는 숫자 1..N)
  members: {},              // 예) 1: ['홍길동', '김철수']
  joinMode: 'open',         // 팀 번호를 누르면 바로 입장
  showRanking: true,        // 최종 순위 표시
  tieBreak: 'speed',        // 동점이면 맞힌 문항의 응답시간 합이 짧은 팀이 위
  // 채점 방식
  //  'first': 맞히면 모두 기본 점수(100), 정답 팀 중 가장 먼저 제출한 팀은 +bonus (150)
  //  'order': 정답 팀을 제출 순서대로 1등 100, 2등 100-step, 3등 100-2·step … (min 아래로는 안 내려감)
  //  'flat' : 맞히면 모두 기본 점수
  scoring: { mode: 'first', bonus: 50, step: 10, min: 10 },
  // 최종 순위 다음에 띄우는 마무리 페이지. 없으면 null
  // lead: 큰 글씨 위에 작게, title: 큰 글씨, sub: 큰 글씨 아래 작게, highlight: title 안에서 노란색으로 강조할 글귀 (없는 것은 빼도 된다)
  epilogue: {
    lead: '우리가 매일 살아가는 전주이지만,\n아직 우리가 미처 알지 못했던 특별한 이야기들이 참 많습니다.',
    title: '지금부터, 우리가 만난\n특별한 전주 이야기를 시작하겠습니다!',
    highlight: '특별한 전주 이야기'   // title 안에서 이 글귀만 노란색
  }
};

// ─────────────────────────────────────────────────────────────
// ★ Firebase 설정 — 라라가 직접 채우는 곳 ★
// Firebase 콘솔 > 프로젝트 설정(톱니바퀴) > 일반 > 내 앱(웹 </>) > SDK 설정 및 구성 > "구성(Config)"
// 의 값 5개를 따옴표 안에 그대로 붙여 넣는다.
// databaseURL은 지역이 포함된 전체 주소여야 한다 (https://…asia-southeast1.firebasedatabase.app).
// 비어 있으면: localhost에서는 "로컬 테스트 모드"(같은 브라우저 탭끼리만 연결), 배포 주소에서는 설정 오류 안내.
// ─────────────────────────────────────────────────────────────
export const FIREBASE = {
  apiKey: 'AIzaSyD4lQNSOy-J5oCy0eitieueePLhoPjkM7c',
  authDomain: 'bme-daa9b.firebaseapp.com',
  databaseURL: 'https://bme-daa9b-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'bme-daa9b',
  appId: '1:376730634561:web:abd6157cd3a216eb7779c0'
};

// 기존 Firebase 프로젝트를 재사용할 때 다른 데이터와 섞이지 않게 이 경로 아래에만 쓴다.
export const ROOT = 'bmequiz';
