import family from '../data/family.json'
import type { GateConfig } from './gatePage'

/** The four apps the page's footer names, read from the one family list. */
const MAIN_APPS = ['CircuiTry3D', 'ThePrints3D', 'AutoMotive3D', 'ElectriMotive3D']
const SELF = 'CircuiTry3D'

/**
 * What the access page says and how it looks, in CircuiTry3D's own colours.
 * The wordmark keeps the family's blue, orange and green (set in gatePage).
 *
 * The Microsoft Store listing goes in `stores` once it is live, as
 * { label: 'Get it from the Microsoft Store', url: <the listing's address> }.
 * Until then the page names only what is out now.
 */
export const GATE_CONFIG: Omit<GateConfig, 'storage'> = {
  name: SELF,
  wordmark: ['Circui', 'Try', '3D'],
  line: family.apps.find((a) => a.name === SELF)?.line ?? '',
  colors: {
    background: '#050b1f',
    ink: '#e8f1ff',
    inkDim: '#a7b6cc',
    accent: '#a8d8ff',
    accentInk: '#04121f',
    line: 'rgba(255, 255, 255, 0.2)',
    bad: '#ff9a7a',
  },
  storeHeading: 'Get CircuiTry3D',
  storeLine: 'Everyone else can get CircuiTry3D on Google Play for Android phones and tablets.',
  stores: [
    { label: 'Get it on Google Play', url: 'https://play.google.com/store/apps/details?id=com.circuitry3d.app' },
  ],
  family: {
    home: family.home,
    others: family.apps
      .filter((a) => MAIN_APPS.includes(a.name) && a.name !== SELF)
      .map((a) => ({ name: a.name, site: a.site ?? family.home })),
  },
}
