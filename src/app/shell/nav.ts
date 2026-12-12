import {
  lucideCalendar,
  lucideChartLine,
  lucideCheck,
  lucideCompass,
  lucideFilm,
  lucideHouse,
  lucideInbox,
  lucideList,
  lucideTv,
  lucideUser,
  lucideUsers,
} from '@ng-icons/lucide';

export interface NavItem {
  /** root translation key */
  label: string;
  icon: string;
  path: string;
  exact?: boolean;
}

export const navIcons = {
  lucideCalendar,
  lucideChartLine,
  lucideCheck,
  lucideCompass,
  lucideFilm,
  lucideHouse,
  lucideInbox,
  lucideList,
  lucideTv,
  lucideUser,
  lucideUsers,
};

// Order and icons from the prototype shell (.audit/mockups/assets/kit.js, NAV).
export const sidebarNav: NavItem[] = [
  { label: 'nav.home', icon: 'lucideHouse', path: '/', exact: true },
  { label: 'nav.films', icon: 'lucideFilm', path: '/films' },
  { label: 'nav.series', icon: 'lucideTv', path: '/series' },
  { label: 'nav.outstanding', icon: 'lucideCheck', path: '/openstaand' },
  { label: 'nav.discover', icon: 'lucideCompass', path: '/ontdek' },
  { label: 'nav.feed', icon: 'lucideUsers', path: '/feed' },
  { label: 'nav.calendar', icon: 'lucideCalendar', path: '/kalender' },
  { label: 'nav.lists', icon: 'lucideList', path: '/lijsten' },
  { label: 'nav.stats', icon: 'lucideChartLine', path: '/stats' },
  { label: 'nav.inbox', icon: 'lucideInbox', path: '/inbox' },
];

export const bottomTabs: NavItem[] = [
  { label: 'nav.home', icon: 'lucideHouse', path: '/', exact: true },
  { label: 'nav.films', icon: 'lucideFilm', path: '/films' },
  { label: 'nav.series', icon: 'lucideTv', path: '/series' },
  { label: 'nav.inbox', icon: 'lucideInbox', path: '/inbox' },
  { label: 'nav.me', icon: 'lucideUser', path: '/account' },
];
