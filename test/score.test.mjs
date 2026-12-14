import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rank, realAnswers, tally, pointsOf, isValidChoice, awardsFor } from '../js/score.js';
import { deriveLive } from '../js/derive.js';

// ── 채점 규칙은 문항 내용과 무관하게 고정된 표본으로 시험한다 (행사마다 questions.json이 바뀐다) ──
const Q = [
  { id: 'p0', label: '연습문제', category: '연습', type: 'choice', scored: false, text: '연습?', choices: ['a', 'b', 'c', 'd'], answer: 0, explain: '연습 해설', hostNote: '메모' },
  { id: 'q1', label: 'Q1', category: '가', type: 'choice', text: '문제1?', choices: ['a', 'b', 'c', 'd'], answer: 1, explain: '해설1', explainMore: '더1', talk: ['이야기'] },
  { id: 'q2', label: 'Q2', category: '나', type: 'choice', text: '문제2?', choices: ['a', 'b', 'c', 'd'], answer: 0, explain: '해설2' },
  { id: 'q3', label: 'Q3', category: 'OX', type: 'ox', text: 'OX?', answer: 'X', explain: '해설3', explainList: ['하나', '둘'], preTalk: ['먼저'] },
  { id: 'b1', label: 'BONUS', category: '보너스', type: 'choice', points: 200, text: '보너스?', choices: ['a', 'b', 'c', 'd'], answer: 3, explain: '해설B', closing: '끝' },
  { id: 'q5', label: 'Q5', type: 'choice', text: '다섯?', choices: ['a', 'b', 'c', 'd', 'e'], answer: 4, explain: '해설5', source: '출처 A' },
];
const byId = Object.fromEntries(Q.map((q) => [q.id, q]));
const teams = { 1: { name: '가' }, 2: { name: '나' }, 3: { name: '다' } };
const all = Object.fromEntries(Q.map((q) => [q.id, true]));

test('realAnswers: 잘못된 응답은 무시한다', () => {
  const r = realAnswers({
    1: { choice: 1, ms: 1000 },
    2: { choice: 'O', ms: 5 },
    3: { choice: 6, ms: 10 },        // 범위 밖 (보기 최대 6개)
    4: { choice: '1', ms: 10 },      // 문자열 숫자
    5: { choice: 0 },                // ms 없음
    6: { choice: 0, ms: 'x' },       // ms 문자열
    updatedAt: { choice: 0, ms: 1 }, // 팀 번호가 아닌 키
    0: { choice: 0, ms: 1 },         // 0번 팀 없음
    7: null,
  });
  assert.deepEqual(Object.keys(r).sort(), ['1', '2']);
});

test('realAnswers: 리셋 뒤 빈 객체/없음', () => {
  assert.deepEqual(realAnswers({}), {});
  assert.deepEqual(realAnswers(null), {});
  assert.deepEqual(realAnswers(undefined), {});
});

test('rank: 리셋 뒤 빈 answers면 모두 0점 공동 1위', () => {
  const r = rank(Q, {}, teams, all);
  assert.equal(r.length, 3);
  assert.ok(r.every((x) => x.score === 0 && x.ms === 0 && x.rank === 1));
  assert.deepEqual(rank(Q, null, teams, all).map((x) => x.rank), [1, 1, 1]);
});

test('rank: 연습문제(scored:false)는 점수에서 제외', () => {
  const answers = { p0: { 1: { choice: 0, ms: 100 }, 2: { choice: 1, ms: 50 } } };
  const r = rank(Q, answers, teams, all);
  assert.ok(r.every((x) => x.score === 0 && x.ms === 0 && x.correct === 0));
  assert.equal(pointsOf(byId.p0), 0);
});

test('rank: 기본 100점, BONUS 200점, OX 채점', () => {
  const answers = {
    q1: { 1: { choice: 1, ms: 1000 } },                            // 정답
    b1: { 2: { choice: 3, ms: 2000 }, 1: { choice: 0, ms: 10 } },  // 2팀 정답, 1팀 오답
    q3: { 3: { choice: 'X', ms: 300 } },                           // OX 정답
  };
  const r = rank(Q, answers, teams, all);
  const by = Object.fromEntries(r.map((x) => [x.team, x]));
  assert.equal(by[2].score, 200);
  assert.equal(by[1].score, 100);
  assert.equal(by[3].score, 100);
  assert.equal(by[1].ms, 1000, '오답 문항의 ms는 더하지 않는다');
  assert.deepEqual(r.map((x) => x.team), [2, 3, 1], '동점(100)은 ms 작은 3팀이 위');
  assert.deepEqual(r.map((x) => x.rank), [1, 2, 3]);
});

test('rank: 동점·같은 시간은 같은 순위, 다음 순위는 건너뜀', () => {
  const answers = {
    q1: { 1: { choice: 1, ms: 500 }, 2: { choice: 1, ms: 500 }, 3: { choice: 1, ms: 400 } },
    q2: { 3: { choice: 1, ms: 1 } },
  };
  const r = rank(Q, answers, { ...teams, 4: { name: '라' } }, all);
  assert.deepEqual(r.map((x) => [x.team, x.score, x.rank]), [
    [3, 100, 1], [1, 100, 2], [2, 100, 2], [4, 0, 4],
  ]);
});

test('rank: asked 에 없는 문항은 세지 않는다', () => {
  const answers = { q1: { 1: { choice: 1, ms: 1 } }, q2: { 1: { choice: 0, ms: 1 } } };
  const r = rank(Q, answers, teams, { q1: true });
  assert.equal(r.find((x) => x.team === 1).score, 100);
});

test('rank: 잘못된 응답은 채점에서 무시', () => {
  const answers = { q1: { 1: { choice: 1 }, 2: { choice: '1', ms: 5 }, 9: { choice: 1, ms: 5 } } };
  const r = rank(Q, answers, teams, all);
  assert.ok(r.every((x) => x.score === 0));
  assert.equal(r.length, 3, '등록되지 않은 팀(9)은 순위에 없음');
});

test('tally: 보기별 집계도 realAnswers를 거친다', () => {
  assert.deepEqual(tally(byId.q1, { 1: { choice: 1, ms: 1 }, 2: { choice: 1, ms: 1 }, 3: { choice: 9, ms: 1 } }), [0, 2, 0, 0]);
  assert.deepEqual(tally(byId.q3, { 1: { choice: 'X', ms: 1 }, 2: { choice: 'O', ms: 1 } }), { O: 1, X: 1 });
});

test('deriveLive: 문제만 보일 때는 보기도 없다', () => {
  const live = deriveLive({ phase: 'quiz', index: 1, open: false, revealed: false, asked: [] }, Q);
  assert.ok(!('choices' in live) && !('answer' in live) && !('explain' in live));
});

test('deriveLive: 공개 전에는 answer·explain 키 자체가 없다', () => {
  const st = { phase: 'quiz', index: 1, open: true, revealed: false, asked: ['q1'] };
  const live = deriveLive(st, Q);
  assert.ok(!('answer' in live) && !('explain' in live) && !('ranking' in live));
  assert.equal(live.choices.length, 4);
  const shown = deriveLive({ ...st, revealed: true }, Q);
  assert.equal(shown.answer, 1);
  assert.ok(shown.explain.includes('더1'), 'explainMore도 해설에 포함');
});

test('deriveLive: OX는 O/X, 진행자 전용 필드는 공개 후에도 없다', () => {
  const live = deriveLive({ phase: 'quiz', index: 3, open: false, revealed: true, asked: ['q3'] }, Q);
  assert.deepEqual(live.choices, ['O', 'X']);
  assert.equal(live.answer, 'X');
  assert.ok(live.explain.includes('- 둘'), 'explainList는 줄 단위로');
  for (const k of ['hostNote', 'talk', 'preTalk', 'bridge', 'closing', 'explainList', 'explainMore']) assert.ok(!(k in live), k);
  const p = deriveLive({ phase: 'quiz', index: 0, open: false, revealed: true, asked: ['p0'] }, Q);
  assert.ok(!('hostNote' in p), 'hostNote는 live에 없다');
});

test('deriveLive: 배점 정보 (연습 0점, 기본 100점, BONUS 200점)', () => {
  const at = (i) => deriveLive({ phase: 'quiz', index: i, asked: [] }, Q);
  assert.deepEqual([at(0).scored, at(0).points], [false, 0]);
  assert.deepEqual([at(1).scored, at(1).points], [true, 100]);
  assert.deepEqual([at(4).scored, at(4).points], [true, 200]);
});

test('deriveLive: 로비·최종', () => {
  assert.deepEqual(deriveLive(null, Q), { phase: 'lobby' });
  const fin = deriveLive({ phase: 'final', asked: ['q1'] }, Q, { ranking: [{ team: 1, rank: 1 }] });
  assert.deepEqual(fin, { phase: 'final', ranking: [{ team: 1, rank: 1 }] });
});

test('보기 5개 문항: ⑤도 유효하고 집계·채점된다', () => {
  assert.ok(isValidChoice(4) && !isValidChoice(6));
  assert.deepEqual(tally(byId.q5, { 1: { choice: 4, ms: 1 }, 2: { choice: 0, ms: 1 } }), [1, 0, 0, 0, 1]);
  const r = rank(Q, { q5: { 1: { choice: 4, ms: 5 } } }, teams, { q5: true });
  assert.equal(r.find((x) => x.team === 1).score, 100);
});

test('deriveLive: 출처는 공개 후에만, 분류가 없으면 category 키 자체가 없다', () => {
  const st = { phase: 'quiz', index: 5, open: true, revealed: false, asked: ['q5'] };
  const before = deriveLive(st, Q);
  assert.ok(!('source' in before) && !('category' in before));
  assert.equal(before.choices.length, 5);
  const after = deriveLive({ ...st, revealed: true }, Q);
  assert.equal(after.source, '출처 A');
  assert.ok(!Object.values(after).includes(undefined), 'undefined 값 없음 (RTDB가 거부)');
});

test('정답 없는 문항(answer:null): 0점, live에 poll만 있고 answer 키는 없다', () => {
  const poll = { id: 'b2', label: 'BONUS', type: 'choice', scored: false, text: '투표?', choices: ['a', 'b', 'c', 'd', 'e'], answer: null, explain: '모든 답이 정답' };
  const QQ = [...Q, poll];
  assert.equal(pointsOf(poll), 0);
  const r = rank(QQ, { b2: { 1: { choice: 0, ms: 5 } } }, teams, { b2: true });
  assert.ok(r.every((x) => x.score === 0));
  assert.deepEqual(tally(poll, { 1: { choice: 4, ms: 1 }, 2: { choice: 4, ms: 1 } }), [0, 0, 0, 0, 2]);
  const st = { phase: 'quiz', index: QQ.length - 1, open: true, revealed: false, asked: ['b2'] };
  assert.equal(deriveLive(st, QQ).poll, true);
  const shown = deriveLive({ ...st, revealed: true }, QQ);
  assert.ok(shown.poll === true && !('answer' in shown) && shown.explain === '모든 답이 정답');
  assert.ok(!Object.values(shown).includes(undefined), 'undefined 값 없음 (RTDB가 거부)');
  assert.ok(!('poll' in deriveLive({ ...st, index: 1 }, QQ)), '보통 문항에는 poll 키가 없다');
});

test('선착순 채점(order): 정답 팀을 응답시간 순으로 100·90·80…, 최소 10점', () => {
  const sc = { mode: 'order', step: 10, min: 10 };
  const ans = { 1: { choice: 1, ms: 500 }, 2: { choice: 1, ms: 300 }, 3: { choice: 0, ms: 100 }, 4: { choice: 1, ms: 900 } };
  const aw = awardsFor(byId.q1, ans, sc);
  assert.deepEqual(Object.fromEntries(Object.entries(aw).map(([k, v]) => [k, [v.nth, v.pts]])), { 2: [1, 100], 1: [2, 90], 4: [3, 80] });
  const r = rank(Q, { q1: ans }, { ...teams, 4: { name: '라' } }, { q1: true }, sc);
  assert.deepEqual(r.map((x) => [x.team, x.score, x.rank]), [[2, 100, 1], [1, 90, 2], [4, 80, 3], [3, 0, 4]]);
  // 같은 시간은 같은 등수·같은 점수, 다음 등수는 건너뜀
  const tie = awardsFor(byId.q1, { 1: { choice: 1, ms: 100 }, 2: { choice: 1, ms: 100 }, 3: { choice: 1, ms: 200 } }, sc);
  assert.deepEqual([tie[1].pts, tie[2].pts, tie[3].pts], [100, 100, 80]);
  // 12팀이 맞혀도 10점 아래로는 안 내려감, BONUS(200점)는 200부터
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, { choice: 1, ms: (i + 1) * 10 }]));
  assert.equal(awardsFor(byId.q1, many, sc)[12].pts, 10);
  assert.equal(awardsFor(byId.b1, { 1: { choice: 3, ms: 5 }, 2: { choice: 3, ms: 6 } }, sc)[2].pts, 190);
  // 등록되지 않은 팀 번호는 등수를 차지하지 않는다
  assert.equal(awardsFor(byId.q1, { 9: { choice: 1, ms: 1 }, 1: { choice: 1, ms: 2 } }, sc, teams)[1].pts, 100);
  // flat(기본)은 모두 기본 점수, 연습문제·정답 없는 문항은 비어 있음
  assert.ok(Object.values(awardsFor(byId.q1, ans)).every((v) => v.pts === 100));
  assert.deepEqual(awardsFor(byId.p0, ans, sc), {});
});

test('1등 가산점(first): 맞히면 100점, 가장 먼저 제출한 정답 팀만 +50', () => {
  const sc = { mode: 'first', bonus: 50 };
  const ans = { 1: { choice: 1, ms: 500 }, 2: { choice: 1, ms: 300 }, 3: { choice: 0, ms: 100 }, 4: { choice: 1, ms: 900 } };
  const aw = awardsFor(byId.q1, ans, sc);
  assert.deepEqual(Object.fromEntries(Object.entries(aw).map(([k, v]) => [k, v.pts])), { 2: 150, 1: 100, 4: 100 });
  // 같은 시간에 1등이면 둘 다 가산점
  const tie = awardsFor(byId.q1, { 1: { choice: 1, ms: 100 }, 2: { choice: 1, ms: 100 }, 3: { choice: 1, ms: 200 } }, sc);
  assert.deepEqual([tie[1].pts, tie[2].pts, tie[3].pts], [150, 150, 100]);
  // 틀린 팀이 가장 빨라도 가산점은 정답 팀 중 1등에게. 동점(1팀·4팀)은 응답시간이 짧은 쪽이 위
  const r = rank(Q, { q1: ans }, { ...teams, 4: { name: '라' } }, { q1: true }, sc);
  assert.deepEqual(r.map((x) => [x.team, x.score, x.rank]), [[2, 150, 1], [1, 100, 2], [4, 100, 3], [3, 0, 4]]);
  // live에 scoring·bonus가 실려 참가자 화면이 안내할 수 있다
  const live = deriveLive({ phase: 'quiz', index: 1, open: true, revealed: false, asked: ['q1'] }, Q, { scoring: 'first', bonus: 50 });
  assert.equal(live.scoring, 'first'); assert.equal(live.bonus, 50);
});

test('deriveLive: 선착순 점수(awards)는 공개 후에만, scoring 표시', () => {
  const st = { phase: 'quiz', index: 1, open: true, revealed: false, asked: ['q1'] };
  const aw = { 1: { pts: 100, nth: 1, ms: 5 } };
  const before = deriveLive(st, Q, { awards: aw, scoring: 'order' });
  assert.ok(!('awards' in before) && before.scoring === 'order');
  const after = deriveLive({ ...st, revealed: true }, Q, { awards: aw, scoring: 'order' });
  assert.deepEqual(after.awards, aw);
  assert.ok(!Object.values(after).includes(undefined));
  assert.ok(!('scoring' in deriveLive(st, Q)) && !('awards' in deriveLive({ ...st, revealed: true }, Q, { awards: {} })), 'flat·빈 awards면 키 없음');
});

// ── 실제 행사 문항 파일 점검 ──
test('data/questions.json: 형식·정답 범위 점검', () => {
  const data = JSON.parse(readFileSync(new URL('../data/questions.json', import.meta.url), 'utf8'));
  const qs = data.questions;
  assert.ok(Array.isArray(qs) && qs.length > 0);
  assert.equal(new Set(qs.map((q) => q.id)).size, qs.length, 'id 중복 없음');
  for (const q of qs) {
    const where = `${q.id}(${q.label})`;
    assert.ok(q.id && q.label && q.text, `${where}: 필수 필드`);
    if (q.type === 'ox') {
      assert.ok(q.answer === 'O' || q.answer === 'X', `${where}: OX 정답`);
    } else {
      assert.ok(Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.length <= 6, `${where}: 보기 2~6개`);
      if (q.answer === null) assert.equal(q.scored, false, `${where}: 정답 없는 문항은 scored:false`);
      else assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length, `${where}: 정답 번호 범위`);
      assert.ok(q.choices.every((c) => typeof c === 'string' && c.trim()), `${where}: 빈 보기 없음`);
    }
    if (q.answer !== null) assert.ok(isValidChoice(q.answer), `${where}: 정답 값이 응답 형식과 맞음`);
  }
});
