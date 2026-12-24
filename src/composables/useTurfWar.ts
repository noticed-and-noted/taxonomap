/**
 * A game of Turf War, from picking a town to the result.
 *
 * The home side sets its five cards first and the away side answers them one round at a time, seeing only which group
 * waits in the round being played. The viewer is home when they send a challenge, and away when they answer a friend's
 * link or a rival town.
 */
import { computed, onMounted, onScopeDispose, ref, shallowRef, type Ref } from 'vue';
import { bestLineup, playRounds, ROUNDS, tally, type Battle, type Side } from '~/lib/turf-war/battle';
import type { Card, ContestId } from '~/lib/turf-war/cards';
import { dealHand, type Hand, TooFewSpeciesError } from '~/lib/turf-war/deal';
import { decodeBattle, encodeBattle } from '~/lib/turf-war/link';
import { localDay } from '~/lib/turf-war/seed';
import { asTown, rememberTown, RIVAL_TOWNS, type Town } from '~/lib/turf-war/towns';
import { useLatestLoad } from './useLatestLoad';

/**
 * Where the game is: picking a `town`, looking at the `hand`, setting a `lineup`, its link `sent`, playing a
 * `battle`, watching a friend's `replay`, or the `result` of either.
 */
export type Phase = 'town' | 'hand' | 'lineup' | 'sent' | 'battle' | 'replay' | 'result';

/** The challenge being answered. */
interface Challenge {
  contests: readonly ContestId[];
  home: Side;
}

/** A rival town other than the viewer's own, a new one each time. */
function nextRival(own: Town, played: number): Town {
  const rivals = RIVAL_TOWNS.filter((rival) => rival.name !== own.name);
  return rivals[played % rivals.length]!;
}

/** The battle on the table: the challenge, the away side's cards so far, and how many rounds have been shown. */
function useTable() {
  const challenge = shallowRef<Challenge | null>(null);
  const away = shallowRef<Side>({ town: '', cards: [] });
  const shown = ref(0);

  const battle = computed<Battle | null>(() => challenge.value && { ...challenge.value, away: away.value });
  const rounds = computed(() => (battle.value ? playRounds(battle.value).slice(0, shown.value) : []));
  const score = computed(() => tally(rounds.value));

  function lay(next: Challenge | null, side: Side = { town: '', cards: [] }) {
    challenge.value = next;
    away.value = side;
    shown.value = 0;
  }

  function answer(card: Card) {
    away.value = { ...away.value, cards: [...away.value.cards, card] };
    shown.value++;
  }

  /** Shows the next round of a replay, whose cards are all down already. */
  const showNext = () => void shown.value++;

  return { challenge, away, battle, rounds, score, lay, answer, showNext };
}

/** Deals hands, noting a town with too little recorded rather than failing. */
function useDealer() {
  const isTooEmpty = ref(false);
  const { loading, error, run } = useLatestLoad();

  const deal = (town: Town, whenDealt: (dealt: Hand) => void) =>
    run(async (signal) => {
      isTooEmpty.value = false;
      const dealt = await dealHand(town, localDay(new Date()), signal).catch((failure: unknown) => {
        if (failure instanceof TooFewSpeciesError) return null;
        throw failure;
      });
      if (signal.aborted) return;
      isTooEmpty.value = dealt === null;
      if (dealt) whenDealt(dealt);
    });

  return { isTooEmpty, loading, error, deal };
}

/** The part of the page's link after the #: a challenge until the away side has played every card, then the result. */
function fragmentOf(battle: Battle | null): string {
  if (!battle) return '';
  const { contests, home, away } = battle;
  return encodeBattle(away.cards.length === ROUNDS ? { contests, home, away } : { contests, home });
}

/** Puts whatever the page's link holds on the table, on arrival and whenever the link changes. */
function useBattleLink(table: ReturnType<typeof useTable>, phase: Ref<Phase>) {
  const isLinkBroken = ref(false);

  function openLink() {
    const linked = decodeBattle(window.location.hash);
    isLinkBroken.value = linked === null;
    if (!linked) return;
    table.lay(linked, linked.away);
    phase.value = linked.away ? 'replay' : 'town';
  }

  onMounted(() => {
    openLink();
    window.addEventListener('hashchange', openLink);
  });
  onScopeDispose(() => window.removeEventListener('hashchange', openLink));

  return isLinkBroken;
}

/** The game's state and moves. */
export function useTurfWar() {
  const phase = ref<Phase>('town');
  const hand = shallowRef<Hand | null>(null);
  const table = useTable();
  const isLinkBroken = useBattleLink(table, phase);
  const { deal, ...dealer } = useDealer();
  let rivalsPlayed = 0;

  function startBattle() {
    table.away.value = { town: hand.value!.town.name, cards: [] };
    phase.value = 'battle';
  }

  const pickTown = (place: Town) =>
    deal(asTown(place), (dealt) => {
      hand.value = dealt;
      rememberTown(dealt.town);
      if (table.challenge.value) startBattle();
      else phase.value = 'hand';
    });

  const fightRival = () =>
    deal(nextRival(hand.value!.town, rivalsPlayed), ({ town, cards, contests }) => {
      rivalsPlayed++;
      table.lay({ contests, home: { town: town.name, cards: bestLineup(cards, contests) } });
      startBattle();
    });

  function sendLineup(cards: Card[]) {
    const { town, contests } = hand.value!;
    table.lay({ contests, home: { town: town.name, cards } });
    phase.value = 'sent';
  }

  /** Leaves the battle and its link behind: back to the hand, or to picking a town when there is none. */
  function reset(next: 'hand' | 'lineup') {
    table.lay(null);
    window.history.replaceState(window.history.state, '', window.location.pathname);
    phase.value = hand.value ? next : 'town';
  }

  const fragment = computed(() => fragmentOf(table.battle.value));

  return { ...table, ...dealer, phase, hand, isLinkBroken, fragment, pickTown, fightRival, sendLineup, reset };
}
