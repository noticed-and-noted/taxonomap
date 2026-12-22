import { nextTick, onMounted, ref, watch, type Ref } from 'vue';
import { useBoxSize } from './useBoxSize';
import { useScrollFade } from './useScrollFade';

/** The share of the last tab that must be hidden before a row scrolls; with less hidden, the tabs tighten to fit. */
const SCROLL_HIDDEN_SHARE = 2 / 3;
/** How much of the visible row a chevron moves by, leaving some of the tabs already seen. */
const CHEVRON_STEP = 0.6;

/**
 * Fits a row of tabs to its width: tightened when they barely overflow, scrolled sideways when they overflow by more.
 * @param tabList The scrollable element whose children are the tabs.
 * @param tabs The tabs shown, watched because new ones and their counts change the row's width.
 * @returns `isTight`; `fadeLeft` and `fadeRight`, true while tabs are hidden that way; `updateFades` to call on
 * scroll; `scrollTabs` for the chevrons; and `centreSelected` to bring the chosen tab into view.
 */
export function useTabOverflow(tabList: Ref<HTMLElement | undefined>, tabs: () => readonly unknown[]) {
  const isTight = ref(false);
  const { width } = useBoxSize(tabList);
  const { fadeLeft, fadeRight, update: updateFades } = useScrollFade(tabList);

  function centreSelected() {
    const list = tabList.value;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && tab) list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  }

  function scrollTabs(direction: 1 | -1) {
    const list = tabList.value;
    if (list) list.scrollLeft += direction * list.clientWidth * CHEVRON_STEP;
  }

  async function fit() {
    // The overflow only shows with the tabs at their natural widths.
    isTight.value = false;
    await nextTick();
    const list = tabList.value;
    const lastTab = list?.lastElementChild as HTMLElement | null | undefined;
    if (!list || !lastTab) return;
    const hiddenWidth = list.scrollWidth - list.clientWidth;
    isTight.value = hiddenWidth > 0 && hiddenWidth < lastTab.offsetWidth * SCROLL_HIDDEN_SHARE;
    await nextTick();
    centreSelected();
    updateFades();
  }

  watch([width, tabs], fit, { flush: 'post' });
  // The web font can arrive after the first fit and change every tab's width.
  onMounted(() => void document.fonts?.ready.then(fit));

  return { isTight, fadeLeft, fadeRight, updateFades, scrollTabs, centreSelected };
}
