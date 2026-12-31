import family from '../data/family.json'
import type { GateConfig } from './gatePage'

/** The four apps the page's footer names, read from the one family list. */
const MAIN_APPS = ['CircuiTry3D', 'ThePrints3D', 'AutoMotive3D', 'ElectriMotive3D']
const SELF = 'CircuiTry3D'

/** This app's Microsoft Store listing, or null while it is not on the Store. */
const MS_STORE_ID = family.apps.find((a) => a.name === SELF)?.msStore ?? null
export const MS_STORE_URL = MS_STORE_ID ? `https://apps.microsoft.com/detail/${MS_STORE_ID}?mode=direct` : null

/**
 * What the access page says and how it looks, in CircuiTry3D's own colours.
 * The wordmark keeps the family's blue, orange and green (set in gatePage).
 *
 * The Microsoft Store button comes from the one family list: when this app's
 * `msStore` in src/data/family.json holds its 12-character Store ID, the page
 * shows "Get it from Microsoft" beside Google Play and names Windows in the
 * line above. While it is null the page names only Google Play.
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
  storeLine: MS_STORE_URL
    ? 'Everyone else can get CircuiTry3D on Google Play for Android phones and tablets, or from the Microsoft Store for Windows.'
    : 'Everyone else can get CircuiTry3D on Google Play for Android phones and tablets.',
  stores: [
    { label: 'Get it on Google Play', url: 'https://play.google.com/store/apps/details?id=com.circuitry3d.app' },
    ...(MS_STORE_URL ? [{ label: 'Get it from Microsoft', url: MS_STORE_URL }] : []),
  ],
  family: {
    home: family.home,
    others: family.apps
      .filter((a) => MAIN_APPS.includes(a.name) && a.name !== SELF)
      .map((a) => ({ name: a.name, site: a.site ?? family.home })),
  },
}
