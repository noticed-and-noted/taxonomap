// @vitest-environment jsdom
/** The page the Tree of Life goes back to in the installed app. */
import { $treeReturnPath, watchTreeEntry } from '~/stores/tree-return';

/** What ClientRouter sends as a navigation starts, from the page at `from`. */
function navigate(from: string, to: string, navigationType = 'push') {
  history.replaceState(null, '', from);
  const event = Object.assign(new Event('astro:before-preparation'), {
    to: new URL(to, window.location.href),
    navigationType,
  });
  document.dispatchEvent(event);
}

beforeAll(watchTreeEntry);
beforeEach(() => $treeReturnPath.set('/'));

describe('the way out of the tree', () => {
  it('is the page a link opened the tree from, with its filters', () => {
    navigate('/?panel=about&taxon=212', '/tree/?focus=212');
    expect($treeReturnPath.get()).toBe('/?panel=about&taxon=212');
  });

  it('stands while links move within the tree', () => {
    navigate('/species/view?key=212', '/tree/');
    navigate('/tree/?focus=1', '/tree/?focus=212');
    expect($treeReturnPath.get()).toBe('/species/view?key=212');
  });

  it('is left alone by Back and by links to other pages', () => {
    navigate('/species/view?key=212', '/tree/', 'traverse');
    navigate('/species/view?key=212', '/near/');
    expect($treeReturnPath.get()).toBe('/');
  });
});
