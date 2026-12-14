// 채점·순위 순수 함수 (DOM·DB 접근 없음). 진행자 화면과 node --test 양쪽에서 쓴다.

export const DEFAULT_POINTS = 100;

const isTeamKey = (k) => /^[1-9]\d*$/.test(k);

export function isValidChoice(c) {
  return (Number.isInteger(c) && c >= 0 && c <= 5) || c === 'O' || c === 'X'; // 보기 최대 6개 (dom.MARKS ①~⑥)
}

// 유효 응답만 남긴다. 제출 수·보기별 집계·정답 표시·채점 모두 이 함수를 거친다.
export function realAnswers(answersForQid) {
  const out = {};
  if (!answersForQid || typeof answersForQid !== 'object') return out;
  for (const [k, v] of Object.entries(answersForQid)) {
    if (!isTeamKey(k) || !v || typeof v !== 'object') continue;
    if (!isValidChoice(v.choice)) continue;
    if (typeof v.ms !== 'number' || !Number.isFinite(v.ms) || v.ms < 0) continue;
    out[k] = { choice: v.choice, ms: v.ms };
  }
  return out;
}

export function pointsOf(q) {
  if (!q || q.scored === false || q.answer == null) return 0;   // 정답 없는 문항(보너스 투표)도 0점
  return typeof q.points === 'number' ? q.points : DEFAULT_POINTS;
}

// 보기별 선택 팀 수. choice형은 [n0..n3], OX는 { O, X }.
export function tally(q, answersForQid) {
  const real = realAnswers(answersForQid);
  const counts = q.type === 'ox' ? { O: 0, X: 0 } : Array.from({ length: (q.choices || []).length || 4 }, () => 0);
  for (const { choice } of Object.values(real)) {
    if (q.type === 'ox') { if (choice === 'O' || choice === 'X') counts[choice]++; }
    else if (typeof choice === 'number') counts[choice]++;
  }
  return counts;
}

// 채점 방식.
//  flat : 맞히면 모두 기본 점수.
//  first: 맞히면 모두 기본 점수 + 정답 팀 중 가장 먼저 제출한 팀에 가산점(bonus). 같은 시간이면 모두 가산점.
//  order: 정답 팀을 응답시간 순으로 세워 1등 base, 2등 base-step, 3등 base-2·step … (min 아래로는 안 내려감).
export const DEFAULT_SCORING = { mode: 'flat', bonus: 50, step: 10, min: 10 };

// 한 문항의 정답 팀별 획득 점수. -> { [teamNo]: { pts, nth, ms } } (nth = 몇 번째 정답)
// teams를 주면 등록된 팀만 센다 (등록되지 않은 번호가 등수를 차지하지 않게).
export function awardsFor(q, answersForQid, scoring = DEFAULT_SCORING, teams = null) {
  const out = {};
  const base = pointsOf(q);
  if (base === 0) return out;
  const sc = { ...DEFAULT_SCORING, ...(scoring || {}) };
  const correct = Object.entries(realAnswers(answersForQid))
    .filter(([k, a]) => a.choice === q.answer && (!teams || teams[k]))
    .sort((a, b) => a[1].ms - b[1].ms || Number(a[0]) - Number(b[0]));
  correct.forEach(([k, a], i) => {
    const prev = i > 0 ? correct[i - 1] : null;
    const nth = prev && prev[1].ms === a.ms ? out[prev[0]].nth : i + 1;
    const pts = sc.mode === 'order' ? Math.max(base - (nth - 1) * sc.step, sc.min)
      : sc.mode === 'first' ? base + (nth === 1 ? sc.bonus : 0) : base;
    out[k] = { pts, nth, ms: a.ms };
  });
  return out;
}

// questions: 문항 배열, answers: { [qid]: { [teamNo]: {choice, ms} } },
// teams: { [teamNo]: {name} }, asked: { [qid]: true } (지금까지 공개된 문항)
// -> [{ team, name, score, ms, correct, rank }]  점수 내림차순, 동점은 정답 응답시간 합 오름차순.
export function rank(questions, answers, teams, asked, scoring = DEFAULT_SCORING) {
  const rows = {};
  for (const [k, t] of Object.entries(teams || {})) {
    if (!isTeamKey(k)) continue;
    rows[k] = { team: Number(k), name: (t && t.name) || `${k}팀`, score: 0, ms: 0, correct: 0 };
  }
  for (const q of questions || []) {
    if (!asked || !asked[q.id]) continue;
    if (pointsOf(q) === 0) continue; // 연습문제 등 점수 없는 문항
    for (const [k, a] of Object.entries(awardsFor(q, answers && answers[q.id], scoring, rows))) {
      const row = rows[k];
      row.score += a.pts;
      row.ms += a.ms;
      row.correct += 1;
    }
  }
  const list = Object.values(rows).sort((a, b) => b.score - a.score || a.ms - b.ms || a.team - b.team);
  list.forEach((r, i) => {
    const prev = list[i - 1];
    r.rank = prev && prev.score === r.score && prev.ms === r.ms ? prev.rank : i + 1;
  });
  return list;
}
