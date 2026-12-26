import type { SiteLocale } from './i18n.ts';
import type { ManualEntry } from './navigation.tsx';

// Load only the active locale's sidebar JSON chunk on the client so
// visiting one language never downloads all 16 sidebars.
const sidebarModules: Record<SiteLocale, () => Promise<{ default: ManualEntry[] }>> = {
  en: () => import('../data/sidebars/en.json'),
  ru: () => import('../data/sidebars/ru.json'),
  uk: () => import('../data/sidebars/uk.json'),
  es: () => import('../data/sidebars/es.json'),
  fr: () => import('../data/sidebars/fr.json'),
  de: () => import('../data/sidebars/de.json'),
  ja: () => import('../data/sidebars/ja.json'),
  zh: () => import('../data/sidebars/zh.json'),
  'pt-br': () => import('../data/sidebars/pt-br.json'),
  ko: () => import('../data/sidebars/ko.json'),
  'zh-tw': () => import('../data/sidebars/zh-tw.json'),
  pl: () => import('../data/sidebars/pl.json'),
  it: () => import('../data/sidebars/it.json'),
  tr: () => import('../data/sidebars/tr.json'),
  vi: () => import('../data/sidebars/vi.json'),
  id: () => import('../data/sidebars/id.json'),
};

export async function loadSidebarEntries(locale: SiteLocale): Promise<ManualEntry[]> {
  const mod = await sidebarModules[locale]();
  return mod.default;
}
