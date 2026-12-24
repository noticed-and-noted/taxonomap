import { HOME_URL } from './home';

/** A page linked from the header, with a 24×24 stroke icon path. */
export interface SitePage {
  href: string;
  label: string;
  icon: string;
}

/** This app's own pages, in the header nav and the logo menu. */
export const APP_PAGES: SitePage[] = [
  { href: '/', label: 'Map', icon: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  {
    href: '/tree/',
    label: 'Tree of Life',
    icon: 'M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z',
  },
  {
    href: '/beast/',
    label: 'Birthday Beast',
    icon: 'M12 3c3.5 0 6.5 5.5 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.5 8.5 3 12 3zM6 12l3 2 2.5-2.5 3 3 3.5-2.5',
  },
];

/** The main site's Releases page, which the logo menu marks with a dot while this version's release is unseen. */
export const RELEASES_URL = `${HOME_URL}/news/kind/release`;

/** The main site's pages (taxonomap.com), in the logo menu; its home is the menu's wordmark. */
export const HOME_SITE_PAGES: SitePage[] = [
  {
    href: `${HOME_URL}/news/`,
    label: 'News',
    icon: 'M5 5h11v14H6a1 1 0 0 1-1-1zM16 9h3v9a1 1 0 0 1-2 0M8 9h5M8 12h5M8 15h3',
  },
  {
    href: RELEASES_URL,
    label: 'What’s new',
    icon: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z',
  },
  { href: `${HOME_URL}/contact/`, label: 'Contact', icon: 'M4 6h16v12H4zM4 7l8 6 8-6' },
];
