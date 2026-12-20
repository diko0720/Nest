import type { Category, CategoryGroup, Lang, VaultData } from '../domain/types';
import { categoryById, groupById } from '../domain/logic';
import { categoryIconName, categoryLabel, groupLabel } from '../db/seed';

export interface CatDisplay {
  name: string;
  color: string;
  icon: string;
}

const FALLBACK: CatDisplay = { name: '—', color: '#8a8f98', icon: 'Tag' };

export function catDisplay(vault: VaultData, catId: string | undefined, lang: Lang): CatDisplay {
  const cat = categoryById(vault, catId);
  if (!cat) return { ...FALLBACK, name: '' };
  const group = groupById(vault, cat.groupId);
  return {
    name: categoryLabel(cat, lang),
    color: group?.color ?? '#8a8f98',
    icon: categoryIconName(cat, group),
  };
}

export function groupDisplay(group: CategoryGroup, lang: Lang): { name: string; color: string; icon: string } {
  return { name: groupLabel(group, lang), color: group.color, icon: group.icon };
}

/** Categories of a kind that can be picked for new transactions. */
export function pickableCategories(vault: VaultData, kind: 'expense' | 'income' | 'savings'): { group: CategoryGroup; cats: Category[] }[] {
  return vault.groups
    .filter((g) => g.kind === kind && !g.archived)
    .sort((a, b) => a.sort - b.sort)
    .map((group) => ({
      group,
      cats: vault.categories.filter((c) => c.groupId === group.id && !c.archived).sort((a, b) => a.sort - b.sort),
    }))
    .filter((g) => g.cats.length > 0);
}
