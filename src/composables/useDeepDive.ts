/**
 * Plays the day's Deep Record dive: five questions, each a list to load, an answer to take before the clock runs
 * out, and a reveal. Each finished question is saved, so a reload carries on from the next.
 */
import { useStore } from '@nanostores/vue';
import { computed, onMounted, ref, shallowRef } from 'vue';
import type { AnswerFile, AnswerRow } from '~/lib/deep-record/answers';
import { answerDepth } from '~/lib/deep-record/depth';
import { diveNumber, diveQuestions, recordDive, totalDepth, type Dive } from '~/lib/deep-record/dive';
import { loadAnswers } from '~/lib/deep-record/load';
import { judgeAnswer, type Verdict } from '~/lib/deep-record/matching';
import type { Question } from '~/lib/deep-record/questions';
import { $dive, $diveHistory, $isUntimed, restoreDeepRecord, saveDive, saveHistory } from '~/stores/deep-record';
import { useCountdown } from './useCountdown';
import { useLatestLoad } from './useLatestLoad';

export const SECONDS_PER_QUESTION = 30;

type Phase = 'intro' | 'question' | 'reveal' | 'finished';

/** Whether a saved dive is this one: the right day, and the questions as they are now. */
function isSameDive(saved: Dive | null, number: number, questions: readonly Question[]): saved is Dive {
  return (
    saved?.number === number && saved.results.every(({ questionId }, index) => questionId === questions[index]?.id)
  );
}

/** The dive with a question answered, or missed when `answer` is null. */
function withResult(dive: Dive, questionId: string, file: AnswerFile, answer: AnswerRow | null): Dive {
  if (!answer) return { ...dive, results: [...dive.results, { questionId, depth: 0, answer: null }] };
  const [key, name, scientificName, records] = answer;
  const depth = answerDepth(records, file.answers);
  return { ...dive, results: [...dive.results, { questionId, depth, answer: { key, name, scientificName, records } }] };
}

/** The day's dive, and the moves that play it. */
export function useDeepDive() {
  const number = diveNumber();
  const questions = diveQuestions(number);
  const saved = useStore($dive);
  const isUntimed = useStore($isUntimed);
  const phase = ref<Phase>('intro');
  const file = shallowRef<AnswerFile | null>(null);
  const draft = ref('');
  const { loading, error, run } = useLatestLoad();

  const dive = computed<Dive>(() =>
    isSameDive(saved.value, number, questions) ? saved.value : { number, isUntimed: isUntimed.value, results: [] },
  );
  const answered = computed(() => dive.value.results.length);
  /** The question on screen: the last one answered while its reveal shows, else the next. */
  const index = computed(() => (phase.value === 'reveal' ? answered.value - 1 : answered.value));

  const { secondsLeft, start, stop } = useCountdown(SECONDS_PER_QUESTION, () => {
    if (submit().kind !== 'match') finishQuestion(null);
  });

  function finishQuestion(answer: AnswerRow | null) {
    stop();
    saveDive(withResult(dive.value, questions[answered.value]!.id, file.value!, answer));
    if (answered.value === questions.length)
      saveHistory(recordDive($diveHistory.get(), number, totalDepth(dive.value.results)));
    phase.value = 'reveal';
  }

  /** Judges what is typed; an answer that fits ends the question. */
  function submit(): Verdict {
    const verdict = judgeAnswer(draft.value, file.value!);
    if (verdict.kind === 'match') finishQuestion(verdict.answer);
    return verdict;
  }

  /** Opens the next question, or the result once there are none left. */
  async function goOn() {
    const next = questions[answered.value];
    if (!next) {
      phase.value = 'finished';
      return;
    }
    await run(async (signal) => {
      const answers = await loadAnswers(next.id);
      if (signal.aborted) return;
      file.value = answers;
      draft.value = '';
      phase.value = 'question';
      if (!dive.value.isUntimed) start();
    });
  }

  onMounted(() => {
    restoreDeepRecord();
    if (answered.value === questions.length) phase.value = 'finished';
  });

  return { dive, questions, phase, index, file, draft, secondsLeft, loading, error, submit, finishQuestion, goOn };
}
