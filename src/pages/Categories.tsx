import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Archive, ArchiveRestore, ChevronDown, ChevronRight, Pencil, Plus, RotateCcw, Sparkles, Tag, Trash2, Wand2 } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { categoryLabel, groupLabel } from '../db/seed';
import { PALETTE } from '../domain/money';
import { nowISO } from '../domain/dates';
import { newId } from '../lib/idb';
import type { Category, CategoryGroup, CategoryKind, Lang, Rule } from '../domain/types';
import { ConfirmDialog, EmptyState, PageHeader, Segmented, Sheet, Switch } from '../components/ui';
import { CategoryIcon, ICON_MAP, ICON_NAMES } from '../components/CategoryIcon';
import { CategoryPicker } from '../components/CategoryPicker';

const KIND_ICONS: Record<CategoryKind, string> = { expense: 'Receipt', income: 'Coins', savings: 'PiggyBank' };

function KindIcon({ kind, size = 20 }: { kind: CategoryKind; size?: number }) {
  const Icon = ICON_MAP[KIND_ICONS[kind]] ?? Tag;
  return <Icon size={size} />;
}

export function Categories() {
  const { vault, update, lang } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;

  const [kind, setKind] = useState<CategoryKind>('expense');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showArchived, setShowArchived] = useState(false);

  // group sheet
  const [groupSheet, setGroupSheet] = useState<{ open: boolean; group?: CategoryGroup }>({ open: false });
  const [gName, setGName] = useState('');
  const [gKind, setGKind] = useState<CategoryKind>('expense');
  const [gIcon, setGIcon] = useState('Tag');
  const [gColor, setGColor] = useState(PALETTE[0]);
  const [gArchived, setGArchived] = useState(false);
  const [gError, setGError] = useState('');

  // category sheet
  const [catSheet, setCatSheet] = useState<{ open: boolean; category?: Category }>({ open: false });
  const [cName, setCName] = useState('');
  const [cGroupId, setCGroupId] = useState('');
  const [cIcon, setCIcon] = useState('');
  const [cRollover, setCRollover] = useState(false);
  const [cBudgetable, setCBudgetable] = useState(true);
  const [cArchived, setCArchived] = useState(false);
  const [cError, setCError] = useState('');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  // rules
  const [ruleOpen, setRuleOpen] = useState(false);
  const [rField, setRField] = useState<'payee' | 'note'>('payee');
  const [rOp, setROp] = useState<'contains' | 'equals' | 'startsWith'>('contains');
  const [rValue, setRValue] = useState('');
  const [rCategoryId, setRCategoryId] = useState('');
  const [rKind, setRKind] = useState<CategoryKind>('expense');
  const [rulePicker, setRulePicker] = useState(false);
  const [ruleError, setRuleError] = useState('');
  const [deletingGroup, setDeletingGroup] = useState<CategoryGroup | null>(null);

  const groups = useMemo(
    () =>
      vault.groups
        .filter((g) => g.kind === kind && (showArchived || !g.archived))
        .sort((a, b) => a.sort - b.sort),
    [vault.groups, kind, showArchived],
  );

  const defaultGroupName = (g: CategoryGroup): string => g.name ?? groupLabel({ ...g, name: undefined }, l);
  const defaultCatName = (c: Category): string => c.name ?? categoryLabel({ ...c, name: undefined }, l);

  /* ------------------------------ group sheet ------------------------------ */
  const openGroup = (group?: CategoryGroup) => {
    setGError('');
    if (group) {
      setGName(group.name ?? '');
      setGKind(group.kind);
      setGIcon(group.icon);
      setGColor(group.color);
      setGArchived(!!group.archived);
    } else {
      setGName('');
      setGKind(kind);
      setGIcon(KIND_ICONS[kind]);
      setGColor(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
      setGArchived(false);
    }
    setGroupSheet({ open: true, group });
  };

  const saveGroup = () => {
    const editing = groupSheet.group;
    if (!editing && !gName.trim()) {
      setGError(t('categories.groupNameRequired'));
      return;
    }
    let name: string | undefined = gName.trim() || undefined;
    if (editing && name) {
      const def = groupLabel({ ...editing, name: undefined }, l);
      if (name === def) name = undefined;
    }
    if (gArchived && !editing?.archived) {
      const remaining = vault.groups.filter((g) => g.kind === (editing ? editing.kind : gKind) && !g.archived && g.id !== editing?.id);
      if (remaining.length === 0) {
        setGError(t('categories.cannotArchiveLast'));
        return;
      }
    }
    const nextSort = editing ? editing.sort : Math.max(-1, ...vault.groups.filter((g) => g.kind === gKind).map((g) => g.sort)) + 1;
    const group: CategoryGroup = {
      id: editing?.id ?? newId('grp_'),
      kind: editing ? editing.kind : gKind,
      color: gColor,
      icon: gIcon,
      name,
      sort: nextSort,
      archived: gArchived || undefined,
    };
    update((v) => ({
      ...v,
      groups: editing ? v.groups.map((g) => (g.id === editing.id ? group : g)) : [...v.groups, group],
    }));
    toast(editing ? t('common.saved') : t('categories.groupAdded'));
    setGroupSheet({ open: false });
  };

  const deleteGroup = () => {
    if (!deletingGroup) return;
    const gid = deletingGroup.id;
    const catIds = new Set(vault.categories.filter((c) => c.groupId === gid).map((c) => c.id));
    update((v) => ({
      ...v,
      groups: v.groups.filter((g) => g.id !== gid),
      categories: v.categories.filter((c) => c.groupId !== gid),
      budgets: v.budgets.filter((b) => !catIds.has(b.categoryId)),
      rules: v.rules.filter((r) => !catIds.has(r.categoryId)),
    }));
    setDeletingGroup(null);
    toast(t('common.deleted'));
  };

  /* ---------------------------- category sheet ---------------------------- */
  const openCat = (category?: Category, defaultGroupId?: string) => {
    setCError('');
    setIconPickerOpen(false);
    if (category) {
      setCName(category.name ?? '');
      setCGroupId(category.groupId);
      setCIcon(category.icon ?? '');
      setCRollover(category.rollover);
      setCBudgetable(category.budgetable);
      setCArchived(!!category.archived);
    } else {
      setCName('');
      const first = vault.groups.filter((g) => g.kind === kind && !g.archived).sort((a, b) => a.sort - b.sort)[0];
      setCGroupId(defaultGroupId ?? first?.id ?? '');
      setCIcon('');
      setCRollover(kind === 'expense');
      setCBudgetable(kind === 'expense');
      setCArchived(false);
    }
    setCatSheet({ open: true, category });
  };

  const saveCat = () => {
    const editing = catSheet.category;
    if (!editing && !cName.trim()) {
      setCError(t('categories.categoryNameRequired'));
      return;
    }
    if (!cGroupId) {
      setCError(t('categories.categoryNameRequired'));
      return;
    }
    const grp = vault.groups.find((g) => g.id === cGroupId);
    const catKind: CategoryKind = editing ? editing.kind : grp?.kind ?? kind;
    if (cArchived && !editing?.archived) {
      const remaining = vault.categories.filter((c) => c.kind === catKind && !c.archived && c.id !== editing?.id);
      if (remaining.length === 0) {
        setCError(t('categories.cannotArchiveLast'));
        return;
      }
    }
    let name: string | undefined = cName.trim() || undefined;
    if (editing && name) {
      const def = categoryLabel({ ...editing, name: undefined }, l);
      if (name === def) name = undefined;
    }
    const nextSort = editing ? editing.sort : Math.max(-1, ...vault.categories.filter((c) => c.groupId === cGroupId).map((c) => c.sort)) + 1;
    const category: Category = {
      id: editing?.id ?? newId('cat_'),
      groupId: cGroupId,
      kind: catKind,
      icon: cIcon || undefined,
      name,
      sort: nextSort,
      budgetable: catKind === 'expense' ? cBudgetable : false,
      rollover: catKind === 'expense' ? cRollover : false,
      archived: cArchived || undefined,
    };
    update((v) => ({
      ...v,
      categories: editing ? v.categories.map((c) => (c.id === editing.id ? category : c)) : [...v.categories, category],
    }));
    toast(editing ? t('common.saved') : t('categories.categoryAdded'));
    setCatSheet({ open: false });
  };

  const toggleRollover = (cat: Category) => {
    update((v) => ({ ...v, categories: v.categories.map((c) => (c.id === cat.id ? { ...c, rollover: !c.rollover } : c)) }));
  };

  const toggleArchiveCat = (cat: Category) => {
    if (!cat.archived) {
      const remaining = vault.categories.filter((c) => c.kind === cat.kind && !c.archived && c.id !== cat.id);
      if (remaining.length === 0) {
        toast(t('categories.cannotArchiveLast'), { tone: 'error' });
        return;
      }
    }
    update((v) => ({ ...v, categories: v.categories.map((c) => (c.id === cat.id ? { ...c, archived: !c.archived || undefined } : c)) }));
  };

  /* --------------------------------- rules --------------------------------- */
  const openRule = () => {
    setRField('payee');
    setROp('contains');
    setRValue('');
    setRCategoryId('');
    setRKind('expense');
    setRuleError('');
    setRuleOpen(true);
  };

  const saveRule = () => {
    if (!rValue.trim() || !rCategoryId) {
      setRuleError(t('categories.rulesNote'));
      return;
    }
    const rule: Rule = {
      id: newId('rule_'),
      field: rField,
      op: rOp,
      value: rValue.trim(),
      categoryId: rCategoryId,
      createdAt: nowISO(),
    };
    update((v) => ({ ...v, rules: [...v.rules, rule] }));
    toast(t('categories.ruleAdded'));
    setRuleOpen(false);
  };

  const deleteRule = (id: string) => {
    update((v) => ({ ...v, rules: v.rules.filter((r) => r.id !== id) }));
  };

  const ruleFieldLabel = (f: Rule['field']) => (f === 'payee' ? t('categories.rulePayee') : t('categories.ruleNote'));
  const ruleOpLabel = (o: Rule['op']) => (o === 'contains' ? t('categories.ruleContains') : o === 'equals' ? t('categories.ruleEquals') : t('categories.ruleStartsWith'));

  const groupOptions = vault.groups.filter((g) => g.kind === (catSheet.category ? catSheet.category.kind : kind) && (!g.archived || g.id === catSheet.category?.groupId));

  return (
    <>
      <PageHeader
        title={t('categories.title')}
        sub={t('categories.sub')}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => openGroup()}>
              <Plus size={16} /> {t('categories.addGroup')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openCat()}>
              <Plus size={17} /> {t('categories.addCategory')}
            </button>
          </>
        }
      />

      <div className="row between wrap gap-8 mb-16">
        <Segmented<CategoryKind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'expense', label: t('categories.expense') },
            { value: 'income', label: t('categories.income') },
            { value: 'savings', label: t('categories.savings') },
          ]}
        />
        <button type="button" className={`chip chip-soft ${showArchived ? 'active' : ''}`} onClick={() => setShowArchived((s) => !s)}>
          <Archive size={14} /> {t('categories.archived')}
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<KindIcon kind={kind} size={24} />}
            title={t('categories.title')}
            action={<button type="button" className="btn btn-primary" onClick={() => openGroup()}><Plus size={16} /> {t('categories.addGroup')}</button>}
          />
        </div>
      ) : (
        <div className="stack gap-16">
          {groups.map((g) => {
            const cats = vault.categories
              .filter((c) => c.groupId === g.id && (showArchived || !c.archived))
              .sort((a, b) => a.sort - b.sort);
            const isOpen = expanded[g.id] ?? true;
            return (
              <section key={g.id} className="card" style={g.archived ? { opacity: 0.65 } : undefined}>
                <div className="cat-group-head" style={{ paddingTop: 0 }}>
                  <span className="cat-avatar" style={{ ['--c' as string]: g.color }}>
                    <CategoryIcon name={g.icon} size={19} />
                  </span>
                  <div className="cat-group-meta">
                    <div className="cat-group-name">
                      {groupLabel(g, l)}
                      {g.archived && <span className="badge badge-outline">{t('categories.archived')}</span>}
                      <span className="badge badge-outline">{t(`categories.${g.kind}`)}</span>
                    </div>
                    <div className="cat-group-count">{cats.length} {t('nav.categories').toLowerCase()}</div>
                  </div>
                  <button type="button" className="icon-btn-plain" onClick={() => openGroup(g)} aria-label={t('common.edit')}>
                    <Pencil size={16} />
                  </button>
                  <button type="button" className="icon-btn-plain" onClick={() => setDeletingGroup(g)} aria-label={t('common.delete')}>
                    <Trash2 size={16} />
                  </button>
                  <button type="button" className="icon-btn-plain" onClick={() => setExpanded((e) => ({ ...e, [g.id]: !isOpen }))} aria-label={isOpen ? t('common.close') : t('categories.addCategory')}>
                    {isOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </button>
                </div>

                {isOpen && (
                  <div style={{ marginTop: 4 }}>
                    {cats.length === 0 && <div className="hint" style={{ padding: '8px 8px 10px' }}>{t('common.noData')}</div>}
                    {cats.map((c) => (
                      <div key={c.id} className={`cat-item ${c.archived ? 'archived' : ''}`}>
                        <span className="cat-avatar sm" style={{ ['--c' as string]: g.color }}>
                          <CategoryIcon name={c.icon ?? g.icon} size={15} />
                        </span>
                        <span className="cat-item-name">
                          {categoryLabel(c, l)}
                          {c.id === 'misc.uncategorized' && <span className="muted small"> · {t('categories.uncategorizedNote')}</span>}
                        </span>
                        {c.kind === 'expense' && (
                          <>
                            {c.rollover && (
                              <span className="badge badge-accent" title={t('categories.rolloverHint')}>
                                <RotateCcw size={11} /> {t('budgets.rollover')}
                              </span>
                            )}
                            {!c.budgetable && <span className="badge badge-outline">{t('categories.shownInBudget')}: {t('common.no')}</span>}
                            <button
                              type="button"
                              className="icon-btn-plain"
                              onClick={() => toggleRollover(c)}
                              title={c.rollover ? t('categories.rolloverOn') : t('categories.rolloverOff')}
                              aria-label={c.rollover ? t('categories.rolloverOn') : t('categories.rolloverOff')}
                            >
                              <RotateCcw size={15} style={{ color: c.rollover ? 'var(--accent)' : undefined }} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="icon-btn-plain"
                          onClick={() => toggleArchiveCat(c)}
                          title={c.archived ? t('categories.unarchive') : t('categories.archive')}
                          aria-label={c.archived ? t('categories.unarchive') : t('categories.archive')}
                        >
                          {c.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                        </button>
                        <button type="button" className="icon-btn-plain" onClick={() => openCat(c)} aria-label={t('common.edit')}>
                          <Pencil size={15} />
                        </button>
                      </div>
                    ))}
                    <button type="button" className="btn btn-ghost btn-sm mt-8" onClick={() => openCat(undefined, g.id)} style={{ marginLeft: 4 }}>
                      <Plus size={15} /> {t('categories.addCategory')}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Rules */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title"><Wand2 size={18} /> {t('categories.rules')}</h2>
            <p className="section-sub">{t('categories.rulesHint')}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={openRule}>
            <Plus size={15} /> {t('categories.addRule')}
          </button>
        </div>
        <div className="card">
          {vault.rules.length === 0 ? (
            <EmptyState icon={<Wand2 size={24} />} title={t('categories.noRules')} />
          ) : (
            <div>
              {vault.rules.map((r) => {
                const cat = vault.categories.find((c) => c.id === r.categoryId);
                const grp = vault.groups.find((g) => g.id === cat?.groupId);
                const disp = cat ? categoryLabel(cat, l) : r.categoryId;
                return (
                  <div key={r.id} className="setting-row">
                    <div className="setting-info">
                      <div className="setting-name">
                        {ruleFieldLabel(r.field)} {ruleOpLabel(r.op).toLowerCase()} <span className="badge badge-accent">“{r.value}”</span>
                      </div>
                      <div className="setting-desc">
                        → {cat ? `${disp}` : r.categoryId} {grp ? `· ${groupLabel(grp, l)}` : ''}
                      </div>
                    </div>
                    <div className="setting-control">
                      <button type="button" className="icon-btn-plain" onClick={() => deleteRule(r.id)} aria-label={t('categories.deleteRule')}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Group sheet */}
      <Sheet
        open={groupSheet.open}
        onClose={() => setGroupSheet({ open: false })}
        title={groupSheet.group ? t('categories.editGroupTitle') : t('categories.newGroupTitle')}
        wide
      >
        <div className="form-grid">
          <div className="field span-2">
            <label className="label" htmlFor="grp-name">{t('categories.group')}</label>
            <input
              id="grp-name"
              className="input"
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder={groupSheet.group ? defaultGroupName(groupSheet.group) : t('categories.newGroupName')}
              autoFocus
            />
            {groupSheet.group && <div className="hint">{t('categories.defaultName', { name: defaultGroupName(groupSheet.group) })}</div>}
          </div>
          {!groupSheet.group && (
            <div className="field span-2">
              <span className="label">{t('categories.kind')}</span>
              <Segmented<CategoryKind>
                block
                value={gKind}
                onChange={setGKind}
                options={[
                  { value: 'expense', label: t('categories.expense') },
                  { value: 'income', label: t('categories.income') },
                  { value: 'savings', label: t('categories.savings') },
                ]}
              />
            </div>
          )}
          <div className="field span-2">
            <span className="label">{t('categories.color')}</span>
            <div className="color-swatches">
              {PALETTE.map((c) => (
                <button key={c} type="button" className={`swatch ${gColor === c ? 'selected' : ''}`} style={{ background: c }} onClick={() => setGColor(c)} aria-label={c} />
              ))}
            </div>
          </div>
          <div className="field span-2">
            <span className="label">{t('categories.icon')}</span>
            <div className="cat-icon-grid">
              {ICON_NAMES.map((name) => (
                <button key={name} type="button" className={`cat-icon-cell ${gIcon === name ? 'selected' : ''}`} onClick={() => setGIcon(name)} title={name}>
                  <CategoryIcon name={name} size={18} />
                </button>
              ))}
            </div>
          </div>
          {groupSheet.group && (
            <div className="field span-2">
              <div className="switch-row" style={{ padding: '2px 0 0' }}>
                <div>
                  <div className="setting-name">{t('categories.archive')}</div>
                  <div className="setting-desc">{t('accounts.archiveNote')}</div>
                </div>
                <Switch on={gArchived} onChange={setGArchived} label={t('categories.archive')} />
              </div>
            </div>
          )}
        </div>
        {gError && <div className="form-error mt-12">{gError}</div>}
        <div className="sheet-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setGroupSheet({ open: false })}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={saveGroup}>{t('common.save')}</button>
        </div>
      </Sheet>

      {/* Category sheet */}
      <Sheet
        open={catSheet.open}
        onClose={() => setCatSheet({ open: false })}
        title={catSheet.category ? t('categories.editCategoryTitle') : t('categories.newCategoryTitle')}
        wide
      >
        <div className="form-grid">
          <div className="field span-2">
            <label className="label" htmlFor="cat-name">{t('categories.newCategoryName')}</label>
            <input
              id="cat-name"
              className="input"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder={catSheet.category ? defaultCatName(catSheet.category) : t('categories.newCategoryName')}
              autoFocus
            />
            {catSheet.category && <div className="hint">{t('categories.defaultName', { name: defaultCatName(catSheet.category) })}</div>}
          </div>
          <div className="field span-2">
            <label className="label" htmlFor="cat-group">{t('categories.group')}</label>
            <select id="cat-group" className="select" value={cGroupId} onChange={(e) => setCGroupId(e.target.value)}>
              {groupOptions.map((g) => (
                <option key={g.id} value={g.id}>{groupLabel(g, l)}</option>
              ))}
            </select>
          </div>
          <div className="field span-2">
            <span className="label">{t('categories.icon')}</span>
            <button type="button" className="pick-btn" onClick={() => setIconPickerOpen((v) => !v)}>
              <span className="cat-avatar sm" style={{ ['--c' as string]: groupOptions.find((g) => g.id === cGroupId)?.color ?? 'var(--accent)' }}>
                <CategoryIcon name={cIcon || groupOptions.find((g) => g.id === cGroupId)?.icon || 'Tag'} size={16} />
              </span>
              <span className="pb-main">
                <span className="pb-title">{cIcon || t('categories.defaultName', { name: t('categories.group') })}</span>
                <span className="pb-sub">{iconPickerOpen ? t('common.close') : t('common.edit')}</span>
              </span>
              <ChevronDown size={18} className="muted" />
            </button>
            {iconPickerOpen && (
              <div className="cat-icon-grid mt-8">
                <button
                  type="button"
                  className={`cat-icon-cell ${cIcon === '' ? 'selected' : ''}`}
                  onClick={() => setCIcon('')}
                  title={t('categories.group')}
                >
                  <KindIcon kind={kind} size={17} />
                </button>
                {ICON_NAMES.map((name) => (
                  <button key={name} type="button" className={`cat-icon-cell ${cIcon === name ? 'selected' : ''}`} onClick={() => setCIcon(name)} title={name}>
                    <CategoryIcon name={name} size={18} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {(catSheet.category?.kind ?? kind) === 'expense' && (
            <>
              <div className="field span-2">
                <div className="switch-row" style={{ padding: '2px 0' }}>
                  <div>
                    <div className="setting-name">{t('categories.rolloverOn')}</div>
                    <div className="setting-desc">{t('categories.rolloverHint')}</div>
                  </div>
                  <Switch on={cRollover} onChange={setCRollover} label={t('budgets.rollover')} />
                </div>
              </div>
              <div className="field span-2">
                <div className="switch-row" style={{ padding: '2px 0' }}>
                  <div>
                    <div className="setting-name">{t('categories.shownInBudget')}</div>
                    <div className="setting-desc">{t('categories.sub')}</div>
                  </div>
                  <Switch on={cBudgetable} onChange={setCBudgetable} label={t('categories.shownInBudget')} />
                </div>
              </div>
            </>
          )}

          {catSheet.category && (
            <div className="field span-2">
              <div className="switch-row" style={{ padding: '2px 0 0' }}>
                <div>
                  <div className="setting-name">{t('categories.archive')}</div>
                  <div className="setting-desc">{t('accounts.archiveNote')}</div>
                </div>
                <Switch on={cArchived} onChange={setCArchived} label={t('categories.archive')} />
              </div>
            </div>
          )}
        </div>
        {cError && <div className="form-error mt-12">{cError}</div>}
        <div className="sheet-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setCatSheet({ open: false })}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={saveCat}>{t('common.save')}</button>
        </div>
      </Sheet>

      {/* Rule sheet */}
      <Sheet
        open={ruleOpen}
        onClose={() => setRuleOpen(false)}
        title={t('categories.addRule')}
        subtitle={t('categories.rulesHint')}
      >
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="rule-field">{t('categories.ruleField')}</label>
            <select id="rule-field" className="select" value={rField} onChange={(e) => setRField(e.target.value as 'payee' | 'note')}>
              <option value="payee">{t('categories.rulePayee')}</option>
              <option value="note">{t('categories.ruleNote')}</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="rule-op">{t('categories.ruleOp')}</label>
            <select id="rule-op" className="select" value={rOp} onChange={(e) => setROp(e.target.value as Rule['op'])}>
              <option value="contains">{t('categories.ruleContains')}</option>
              <option value="equals">{t('categories.ruleEquals')}</option>
              <option value="startsWith">{t('categories.ruleStartsWith')}</option>
            </select>
          </div>
          <div className="field span-2">
            <label className="label" htmlFor="rule-value">{t('categories.ruleValue')}</label>
            <input id="rule-value" className="input" value={rValue} onChange={(e) => setRValue(e.target.value)} placeholder="e.g. Starbucks" autoFocus />
          </div>
          <div className="field span-2">
            <span className="label">{t('categories.kind')}</span>
            <Segmented<CategoryKind>
              block
              value={rKind}
              onChange={(k) => {
                setRKind(k);
                setRCategoryId('');
              }}
              options={[
                { value: 'expense', label: t('categories.expense') },
                { value: 'income', label: t('categories.income') },
                { value: 'savings', label: t('categories.savings') },
              ]}
            />
          </div>
          <div className="field span-2">
            <span className="label">{t('categories.ruleCategory')}</span>
            <button type="button" className="pick-btn" onClick={() => setRulePicker(true)}>
              <span className="cat-avatar sm" style={{ ['--c' as string]: 'var(--accent)' }}>
                <Sparkles size={15} />
              </span>
              <span className="pb-main">
                <span className="pb-title">{rCategoryId ? categoryLabel(vault.categories.find((c) => c.id === rCategoryId)!, l) : t('categories.rulesNote')}</span>
              </span>
              <ChevronRight size={18} className="muted" />
            </button>
          </div>
        </div>
        {ruleError && <div className="form-error mt-12">{ruleError}</div>}
        <div className="sheet-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setRuleOpen(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={saveRule}>{t('common.save')}</button>
        </div>
      </Sheet>

      <CategoryPicker
        open={rulePicker}
        onClose={() => setRulePicker(false)}
        kind={rKind}
        value={rCategoryId}
        onSelect={setRCategoryId}
        title={t('categories.ruleCategory')}
      />

      <ConfirmDialog
        open={!!deletingGroup}
        onClose={() => setDeletingGroup(null)}
        onConfirm={deleteGroup}
        title={deletingGroup ? groupLabel(deletingGroup, l) : ''}
        body={t('common.delete') + '?'}
        confirmLabel={t('common.delete')}
      />
    </>
  );
}
