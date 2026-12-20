import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { Sheet } from './ui';
import { CategoryIcon } from './CategoryIcon';
import { pickableCategories } from './catUtils';
import { useVaultData } from '../state/VaultContext';
import { categoryLabel, groupLabel } from '../db/seed';
import { categoryIconName } from '../db/seed';
import type { CategoryKind } from '../domain/types';

export function CategoryPicker({
  open,
  onClose,
  kind,
  value,
  onSelect,
  title,
}: {
  open: boolean;
  onClose: () => void;
  kind: CategoryKind;
  value?: string;
  onSelect: (categoryId: string) => void;
  title?: string;
}) {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const [q, setQ] = useState('');

  useEffect(() => {
    if (open) setQ('');
  }, [open]);

  const sections = useMemo(() => {
    const query = q.trim().toLowerCase();
    return pickableCategories(vault, kind)
      .map(({ group, cats }) => ({
        group,
        cats: cats.filter((c) => !query || categoryLabel(c, lang).toLowerCase().includes(query) || groupLabel(group, lang).toLowerCase().includes(query)),
      }))
      .filter((s) => s.cats.length > 0);
  }, [vault, kind, q, lang]);

  return (
    <Sheet open={open} onClose={onClose} title={title ?? t('tx.chooseCategory')}>
      <div className="cat-picker-search">
        <div className="search-box">
          <Search size={17} />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tx.searchCategory')} autoFocus />
        </div>
      </div>
      {sections.length === 0 && <div className="empty-sub center" style={{ padding: '20px 0' }}>{t('tx.noCategoryFound')}</div>}
      <div>
        {sections.map(({ group, cats }) => (
          <div key={group.id} className="cat-picker-group">
            <div className="cat-picker-label">
              <span className="cat-dot" style={{ ['--c' as string]: group.color }} />
              {groupLabel(group, lang)}
            </div>
            <div className="cat-picker-grid">
              {cats.map((c) => {
                const selected = value === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`cat-option ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      onSelect(c.id);
                      onClose();
                    }}
                  >
                    <span className="cat-avatar sm" style={{ ['--c' as string]: group.color }}>
                      <CategoryIcon name={categoryIconName(c, group)} size={16} />
                    </span>
                    <span className="co-name">{categoryLabel(c, lang)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
