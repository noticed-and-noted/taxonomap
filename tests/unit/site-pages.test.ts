import { HOME_URL } from '~/lib/home';
import { APP_PAGES, HOME_SITE_PAGES } from '~/lib/site-pages';

describe('site pages', () => {
  it('links this app’s pages from its root and the others on the main site', () => {
    expect(APP_PAGES.every((page) => page.href.startsWith('/'))).toBe(true);
    expect(HOME_SITE_PAGES.every((page) => page.href.startsWith(`${HOME_URL}/`))).toBe(true);
  });
});
