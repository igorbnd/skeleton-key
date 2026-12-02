// Library screen (Req 10): category tree, document list, metadata search and filters.
// Rendering reads no file contents; everything comes from the vault metadata.
import { Check, FileCheck, FileSearch, FileWarning, FileX, Folder, FolderOpen, Merge, Search, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { documentStatus } from '../../../core';
import type { AppConfig, Document, DocumentStatus, IsoDate, RelPath, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import type { SessionResult } from '../../../storage';
import { useI18n } from '../../app/i18n-provider';
import type { LibraryFilterState } from '../../app/route';
import { useSession } from '../../app/session-provider';
import { useHashRoute } from '../../app/use-hash-route';
import { formatIsoDate } from '../../format/date';
import { resolveIcon } from '../../icons';
import { StatusChip } from '../../primitives/status-chip';
import { AddDocumentsArea } from './add-documents';
import { DocumentDetail } from './document-detail';
import { MergeDialog, SplitDialog } from './merge-split';
import { LibraryEmptyState } from './empty-state';
import { hasActiveFilter, nextIndex, toModelInputs, withFilter } from './filters';
import { buildLibraryModel } from './model';
import type { ExpiryStatus, LibraryModel } from './model';
import './library.css';

const DOC_STATUS: Record<DocumentStatus, { key: MessageKey; Icon: LucideIcon }> = {
  ok: { key: 'ui.docStatus.linked', Icon: FileCheck },
  unreviewed: { key: 'ui.docStatus.unreviewed', Icon: FileSearch },
  'partly-missing': { key: 'ui.docStatus.partlyMissing', Icon: FileWarning },
  missing: { key: 'ui.docStatus.missing', Icon: FileX },
};

const EXPIRY_OPTIONS: readonly { value: ExpiryStatus; key: MessageKey }[] = [
  { value: 'overdue', key: 'ui.status.overdue' },
  { value: 'due-soon', key: 'ui.status.dueSoon' },
  { value: 'upcoming', key: 'ui.status.upcoming' },
  { value: 'none', key: 'ui.library.expiry.none' },
  { value: 'done', key: 'ui.status.done' },
];

const UNCATEGORISED = 'uncategorised';

/** Moves focus among the items of `container` that match `selector` and returns whether a key was handled. */
function moveFocus(e: KeyboardEvent<HTMLElement>, selector: string): number | null {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(selector));
  const current = items.findIndex((el) => el === document.activeElement);
  const idx = nextIndex(e.key, current < 0 ? 0 : current, items.length);
  if (idx === null) return null;
  e.preventDefault();
  items[idx]?.focus();
  return idx;
}

export interface LibraryViewProps {
  vault: Vault;
  config: AppConfig;
  today: IsoDate;
  /** Changes whenever the mutable session's vault does, so memoised models refresh. */
  revision: number;
  filter: LibraryFilterState | undefined;
  onFilter: (next: LibraryFilterState | undefined) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Saves the next vault through the session provider. */
  onSave: (next: Vault) => Promise<SessionResult<void>>;
  /** Id source for the document a split creates. */
  nextId: () => string;
}

export function LibraryView({ vault, config, today, revision, filter, onFilter, selectedId, onSelect, onSave, nextId }: LibraryViewProps): ReactNode {
  const { t, tPlural, locale } = useI18n();
  const searchId = useId();
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const [merging, setMerging] = useState(false);
  const [splitPath, setSplitPath] = useState<RelPath | null>(null);
  const toggleMark = (id: string): void =>
    setMarked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const noteId = useId();
  const memberName = useMemo(() => new Map(vault.members.map((m) => [m.id, m.displayName])), [vault.members]);

  const model: LibraryModel = useMemo(() => {
    const i = toModelInputs(filter, today);
    return buildLibraryModel(vault, config, i.query, i.filters, i.extras);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault, config, filter, today, revision]);
  // The tree ignores the category filter, so the user can always pick another node.
  const treeModel: LibraryModel = useMemo(() => {
    const i = toModelInputs(filter, today, { dropCategory: true });
    return buildLibraryModel(vault, config, i.query, i.filters, i.extras);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vault, config, filter, today, revision]);

  const unreviewedCount = useMemo(
    () => (revision >= 0 ? vault.documents : []).filter((d) => documentStatus(d) === 'unreviewed').length,
    [vault.documents, revision],
  );

  // Marks of documents that no longer exist (after a merge elsewhere or a reload) drop out.
  const markedIds = vault.documents.filter((d) => marked.has(d.id)).map((d) => d.id);
  const selectedDoc = selectedId === null ? undefined : vault.documents.find((d) => d.id === selectedId);
  const categoryLabel = (id: string): string => {
    const c = config.categories.find((x) => x.id === id);
    return c ? t(c.label as MessageKey) : t('ui.library.uncategorised');
  };
  const categoryIcon = (id: string): LucideIcon => {
    const c = config.categories.find((x) => x.id === id);
    return c ? resolveIcon(c.icon) : Folder;
  };

  const categoryIds = [
    ...config.categories.map((c) => c.id),
    ...(vault.documents.some((d) => d.category === UNCATEGORISED) &&
    !config.categories.some((c) => c.id === UNCATEGORISED)
      ? [UNCATEGORISED]
      : []),
  ];
  const active = hasActiveFilter(filter);
  const treeNodes = categoryIds.filter((id) => treeModel.tree.some((n) => n.categoryId === id));
  const tabNode = Math.max(0, [null, ...treeNodes].indexOf(filter?.category ?? null));

  return (
    <div className="sk-lib">
      <aside className="sk-lib-side" aria-label={t('ui.library.tree.label')}>
        <ul
          role="tree"
          aria-label={t('ui.library.tree.label')}
          className="sk-lib-tree"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onFilter(withFilter(filter, { category: undefined }));
              return;
            }
            moveFocus(e, '[role=treeitem]');
          }}
        >
          {[null, ...treeNodes].map((id, i) => {
            const selected = (filter?.category ?? null) === id;
            const count = id === null ? treeModel.filtered.length : (treeModel.tree.find((n) => n.categoryId === id)?.documents.length ?? 0);
            const Icon = id === null ? FolderOpen : categoryIcon(id);
            const pick = (): void => onFilter(withFilter(filter, { category: id ?? undefined }));
            return (
              <li
                key={id ?? '*all'}
                role="treeitem"
                aria-level={1}
                aria-selected={selected}
                tabIndex={i === tabNode ? 0 : -1}
                className="sk-lib-node"
                onClick={pick}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pick();
                  }
                }}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="sk-lib-node-label">{id === null ? t('ui.library.tree.all') : categoryLabel(id)}</span>
                <span className="sk-lib-count">{count}</span>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="sk-lib-main">
        <div className="sk-lib-search">
          <label htmlFor={searchId} className="sk-lib-label">
            {t('ui.library.search.label')}
          </label>
          <div className="sk-lib-search-box">
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input
              id={searchId}
              type="search"
              className="sk-input"
              autoComplete="off"
              aria-describedby={noteId}
              value={filter?.query ?? ''}
              onChange={(e) => onFilter(withFilter(filter, { query: e.target.value }))}
            />
          </div>
          <p id={noteId} className="sk-muted">
            {t('ui.library.search.note')}
          </p>
        </div>

        <div className="sk-lib-filters" role="group" aria-label={t('ui.library.filters.label')}>
          <label className="sk-lib-field">
            <span className="sk-lib-label">{t('ui.library.filter.member')}</span>
            <select
              className="sk-input"
              value={filter?.memberId ?? ''}
              onChange={(e) => onFilter(withFilter(filter, { memberId: e.target.value || undefined }))}
            >
              <option value="">{t('ui.library.filter.all')}</option>
              {vault.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="sk-lib-field">
            <span className="sk-lib-label">{t('ui.library.filter.category')}</span>
            <select
              className="sk-input"
              value={filter?.category ?? ''}
              onChange={(e) => onFilter(withFilter(filter, { category: e.target.value || undefined }))}
            >
              <option value="">{t('ui.library.filter.all')}</option>
              {categoryIds.map((id) => (
                <option key={id} value={id}>
                  {categoryLabel(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="sk-lib-field">
            <span className="sk-lib-label">{t('ui.library.filter.expiry')}</span>
            <select
              className="sk-input"
              value={filter?.status ?? ''}
              onChange={(e) =>
                onFilter(
                  withFilter(filter, { status: (e.target.value || undefined) as LibraryFilterState['status'] }),
                )
              }
            >
              <option value="">{t('ui.library.filter.all')}</option>
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {t(o.key)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="sk-lib-toggles">
          <label className="sk-lib-check">
            <input
              type="checkbox"
              checked={filter?.missingExpiry === true}
              onChange={(e) => onFilter(withFilter(filter, { missingExpiry: e.target.checked || undefined }))}
            />
            {t('ui.library.filter.missingExpiry')}
          </label>
          <label className="sk-lib-check">
            <input
              type="checkbox"
              checked={filter?.missingFiles === true}
              onChange={(e) => onFilter(withFilter(filter, { missingFiles: e.target.checked || undefined }))}
            />
            {t('ui.library.filter.missingFiles')}
          </label>
          {unreviewedCount > 0 || filter?.unreviewed === true ? (
            <button
              type="button"
              className="sk-button"
              aria-pressed={filter?.unreviewed === true}
              onClick={() => onFilter(withFilter(filter, { unreviewed: filter?.unreviewed === true ? undefined : true }))}
            >
              <FileSearch size={16} strokeWidth={1.75} aria-hidden="true" />
              {tPlural('ui.library.unreviewed', unreviewedCount, { n: unreviewedCount })}
            </button>
          ) : null}
          {active ? (
            <button type="button" className="sk-button" onClick={() => onFilter(undefined)}>
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
              {t('ui.library.clearFilters')}
            </button>
          ) : null}
        </div>

        <div className="sk-lib-merge">
          <p className="sk-muted">{t('ui.merge.hint')}</p>
          {markedIds.length > 0 ? (
            <div className="sk-lib-toggles">
              <span>{tPlural('ui.merge.selected', markedIds.length, { n: markedIds.length })}</span>
              <button
                type="button"
                className="sk-button sk-button-primary"
                disabled={markedIds.length < 2}
                onClick={() => setMerging(true)}
              >
                <Merge size={16} strokeWidth={1.75} aria-hidden="true" />
                {t('ui.merge.action')}
              </button>
              <button type="button" className="sk-button" onClick={() => setMarked(new Set())}>
                {t('ui.merge.clear')}
              </button>
            </div>
          ) : null}
        </div>

        <p role="status" className="sk-muted">
          {tPlural('ui.library.results', model.filtered.length, { n: model.filtered.length })}
        </p>

        {model.filtered.length === 0 ? (
          <section className="sk-empty sk-lib-empty sk-card" aria-labelledby="sk-lib-nomatch">
            <h2 id="sk-lib-nomatch" className="sk-subheading">
              {t('ui.library.noMatch.title')}
            </h2>
            <p>{t('ui.library.noMatch.body')}</p>
            <button type="button" className="sk-button sk-button-primary" onClick={() => onFilter(undefined)}>
              {t('ui.library.clearFilters')}
            </button>
          </section>
        ) : (
          <ul
            role="listbox"
            aria-multiselectable="true"
            aria-label={t('ui.library.list.label')}
            className="sk-lib-list"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onSelect(null);
                return;
              }
              moveFocus(e, '[role=option]');
            }}
          >
            {model.filtered.map((doc, i) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                selected={doc.id === selectedId}
                marked={marked.has(doc.id)}
                onToggle={() => toggleMark(doc.id)}
                tabbable={selectedId === null ? i === 0 : doc.id === selectedId}
                categoryLabel={categoryLabel(doc.category)}
                members={doc.memberIds.map((id) => memberName.get(id)).filter((n) => n !== undefined)}
                expiry={model.expiry.get(doc.id) ?? 'none'}
                locale={locale}
                onSelect={() => onSelect(doc.id)}
              />
            ))}
          </ul>
        )}
      </div>
      <section className="sk-lib-detail" aria-label={t('ui.detail.title')}>
        {selectedDoc ? (
          <DocumentDetail key={selectedDoc.id} doc={selectedDoc} vault={vault} config={config} onSave={onSave} onSplit={setSplitPath} />
        ) : (
          <div className="sk-empty sk-detail-empty sk-card">
            <h2 className="sk-subheading">{t('ui.detail.empty.title')}</h2>
            <p className="sk-muted">{t('ui.detail.empty.body')}</p>
          </div>
        )}
      </section>
      {merging && markedIds.length >= 2 ? (
        <MergeDialog
          vault={vault}
          ids={markedIds}
          onSave={onSave}
          onClose={() => setMerging(false)}
          onDone={(id) => {
            setMerging(false);
            setMarked(new Set());
            onSelect(id);
          }}
        />
      ) : null}
      {splitPath !== null && selectedDoc ? (
        <SplitDialog
          vault={vault}
          documentId={selectedDoc.id}
          path={splitPath}
          newId={nextId}
          onSave={onSave}
          onClose={() => setSplitPath(null)}
          onDone={(id) => {
            setSplitPath(null);
            onSelect(id);
          }}
        />
      ) : null}
    </div>
  );
}

interface RowProps {
  doc: Document;
  selected: boolean;
  marked: boolean;
  onToggle: () => void;
  tabbable: boolean;
  categoryLabel: string;
  members: string[];
  expiry: ExpiryStatus;
  locale: ReturnType<typeof useI18n>['locale'];
  onSelect: () => void;
}

function DocumentRow({ doc, selected, marked, onToggle, tabbable, categoryLabel, members, expiry, locale, onSelect }: RowProps): ReactNode {
  const { t } = useI18n();
  const { key, Icon } = DOC_STATUS[documentStatus(doc)];
  return (
    <li
      role="option"
      aria-selected={selected || marked}
      tabIndex={tabbable ? 0 : -1}
      className="sk-lib-row"
      onClick={(e) => (e.ctrlKey || e.metaKey ? onToggle() : onSelect())}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onSelect();
        } else if (e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <span
        className="sk-lib-mark"
        data-marked={marked}
        aria-hidden="true"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
      >
        {marked ? <Check size={14} strokeWidth={2.25} /> : null}
      </span>
      <div className="sk-lib-row-body">
        <p className="sk-lib-row-title sk-wrap">{doc.title}</p>
        <p className="sk-muted">
          {[categoryLabel, ...(members.length > 0 ? [members.join(', ')] : [])].join(' · ')}
        </p>
        <p className="sk-muted sk-lib-row-expiry">
          {doc.expiresOn ? (
            <>
              {t('ui.library.row.expires')} <time dateTime={doc.expiresOn}>{formatIsoDate(doc.expiresOn, locale)}</time>
            </>
          ) : (
            t('ui.library.row.noExpiry')
          )}
        </p>
      </div>
      <div className="sk-lib-row-status">
        {expiry !== 'none' ? <StatusChip status={expiry} /> : null}
        <span className="sk-doc-status" data-doc-status={documentStatus(doc)}>
          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{t(key)}</span>
        </span>
      </div>
    </li>
  );
}

/** Library route: reads the filter from the hash and keeps the selected row in local state. */
export function Library({ config }: { config: AppConfig }): ReactNode {
  const { session, clock, revision, save, nextId } = useSession();
  const { route, replace } = useHashRoute();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filter = route.screen === 'library' ? route.filter : undefined;
  // A link such as the Timeline's "Open document" selects its document once, when it is in the vault.
  const linkedId = filter?.documentId ?? null;
  useEffect(() => {
    if (linkedId !== null) setSelectedId(linkedId);
  }, [linkedId]);
  if (session === null) return null;
  const onAdded = (id: string): void => {
    setSelectedId(id);
    if (filter !== undefined) replace({ screen: 'library' });
  };
  if (session.vault.documents.length === 0) {
    return (
      <AddDocumentsArea config={config} onAdded={onAdded}>
        <LibraryEmptyState config={config} />
      </AddDocumentsArea>
    );
  }
  return (
    <AddDocumentsArea config={config} onAdded={onAdded}>
    <LibraryView
      vault={session.vault}
      config={config}
      today={clock.today()}
      revision={revision}
      filter={filter}
      onFilter={(next) => replace(next ? { screen: 'library', filter: next } : { screen: 'library' })}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onSave={save}
      nextId={nextId}
    />
    </AddDocumentsArea>
  );
}
