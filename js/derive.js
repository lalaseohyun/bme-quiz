// derive.js — state → live 파생 함수. 참가자에게 무엇이 나가는지는 여기서만 정한다.
import { pointsOf } from './score.js';

export const INITIAL_STATE = { phase: 'lobby', index: 0, open: false, revealed: false, asked: [] };

// RTDB는 빈 배열을 저장하지 않으므로 asked가 빠져 돌아올 수 있다.
export const normalizeState = s => ({
  ...INITIAL_STATE, ...(s || {}), asked: Object.values(s?.asked || [])
});

/** OX 문항은 화면용 보기를 ['O','X']로, 응답값은 'O'/'X'로 쓴다. 선택형은 0부터 (보기 최대 6개). */
export const isOx = q => q.type === 'ox';
export const optionsOf = q => (isOx(q) ? ['O', 'X'] : q.choices);
export const valueAt = (q, i) => (isOx(q) ? ['O', 'X'][i] : i);

/** 해설 본문: explain → explainList(항목) → explainMore(맺음말) 순으로 줄 단위로 잇는다 (dom.paragraphs가 줄마다 문단을 만든다). */
export const explanationOf = q =>
  [q.explain, ...(q.explainList || []).map(x => `- ${x}`), q.explainMore].filter(Boolean).join('\n');

/**
 * 보기는 한 번이라도 답안을 연 문제(asked)에만 넣는다.
 * answer·explain은 revealed일 때만 넣는다. 그 전에는 필드 자체가 없다.
 * hostNote·talk·preTalk·bridge 같은 진행자용 필드는 절대 넣지 않는다.
 */
export function deriveLive(state, questions, { ranking, awards, scoring, bonus } = {}) {
  const s = normalizeState(state);
  if (s.phase === 'final') return ranking ? { phase: 'final', ranking } : { phase: 'final' };

  const q = questions[s.index];
  if (s.phase !== 'quiz' || !q) return { phase: 'lobby' };

  const live = {
    phase: 'quiz', id: q.id, label: q.label, ...(q.category ? { category: q.category } : {}), type: q.type,
    index: s.index, total: questions.length, text: q.text,
    open: !!s.open, revealed: !!s.revealed,
    scored: q.scored !== false, points: pointsOf(q),
    ...(scoring === 'order' || scoring === 'first' ? { scoring } : {}),   // 참가자 화면 안내용 ('order': 최고 100점, 'first': 1등 +가산점)
    ...(scoring === 'first' && bonus ? { bonus } : {}),
    ...(q.answer == null ? { poll: true } : {})   // 정답 없는 문항: 참가자 화면이 O/X 대신 "모든 답이 정답"을 보여 준다
  };
  if (s.asked.includes(q.id) || s.revealed) live.choices = optionsOf(q);
  if (s.revealed) {
    if (q.answer != null) live.answer = q.answer;
    if (awards && Object.keys(awards).length) live.awards = awards;   // 팀별 획득 점수·정답 순서 — 공개 후에만
    const ex = explanationOf(q);
    if (ex) live.explain = ex;
    if (q.source) live.source = q.source;   // 출처 — 해설과 함께 공개 후에만
  }
  return live;
}
