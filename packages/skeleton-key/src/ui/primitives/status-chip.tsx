// Status chip: text, icon and colour together (Req 22.10, design.md). Never colour alone.
import { AlertCircle, CalendarDays, CheckCircle2, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Status } from '../../core';
import type { MessageKey } from '../../i18n';
import { useI18n } from '../app/i18n-provider';
import './status-chip.css';

export const STATUS_ICON: Record<Status, LucideIcon> = {
  overdue: AlertCircle,
  'due-soon': Clock,
  upcoming: CalendarDays,
  done: CheckCircle2,
};

export const STATUS_KEY: Record<Status, MessageKey> = {
  overdue: 'ui.status.overdue',
  'due-soon': 'ui.status.dueSoon',
  upcoming: 'ui.status.upcoming',
  done: 'ui.status.done',
};

export function StatusChip({ status, count }: { status: Status; count?: number }): ReactNode {
  const { t } = useI18n();
  const Icon = STATUS_ICON[status];
  return (
    <span className="sk-chip" data-status={status}>
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>{t(STATUS_KEY[status])}</span>
      {count !== undefined ? <span className="sk-chip-count">{count}</span> : null}
    </span>
  );
}
