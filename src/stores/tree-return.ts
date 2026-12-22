/**
 * The page the Tree of Life was opened from, for its own way back in the installed app, which has no browser buttons.
 * A link rather than a step back in history, as every group opened in the tree adds a step. Apart from `tree.ts`,
 * whose URL params would otherwise be registered on every page: BaseLayout watches from all of them.
 */
import { atom } from 'nanostores';

const MAP_PATH = '/';
const isTree = (path: string) => /^\/tree\/?$/.test(path);

/** Where leaving the tree goes: the page before it, or the map when the visit started on the tree. */
export const $treeReturnPath = atom(MAP_PATH);

/** Notes the page being left whenever a link leads from it to the tree. */
export function watchTreeEntry(): void {
  document.addEventListener('astro:before-preparation', (event) => {
    // Back and Forward return to a visit already under way, so its way out stands.
    if (event.navigationType === 'traverse') return;
    const { pathname, search } = window.location;
    if (isTree(event.to.pathname) && !isTree(pathname)) $treeReturnPath.set(pathname + search);
  });
}
