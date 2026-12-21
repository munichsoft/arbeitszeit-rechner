import { endOfDay, format, startOfDay } from 'date-fns';
import type { Project, TimeEntry } from '../store/useTimeStore';
import type { Language } from './i18n';

export type ReportFileExtension = 'pdf' | 'csv';

export interface ReportFilterOptions {
  startDate: Date;
  endDate: Date;
  projects: readonly Project[];
  excludedProjectIds: ReadonlySet<string>;
  includeUnassigned: boolean;
}

/**
 * Filter all entries within an inclusive calendar date range regardless of project filter.
 */
export function filterEntriesInDateRange(
  entries: readonly TimeEntry[],
  startDate: Date,
  endDate: Date
): TimeEntry[] {
  const rangeStartMs = startOfDay(startDate).getTime();
  const rangeEndMs = endOfDay(endDate).getTime();

  return entries.filter(entry => {
    const entryMs = new Date(entry.startTime).getTime();
    return !Number.isNaN(entryMs) && entryMs >= rangeStartMs && entryMs <= rangeEndMs;
  });
}

function isAssignedToKnownProject(
  projectId: string,
  knownProjectIds: ReadonlySet<string>
): boolean {
  return projectId !== '' && knownProjectIds.has(projectId);
}

/**
 * Filter entries within a date range (inclusive of full start/end calendar days).
 * Newly added projects are included automatically unless explicitly excluded.
 * Entries without a matching project (unassigned or deleted job) are included unless
 * `includeUnassigned` is set to false.
 */
export function filterReportEntries(
  entries: readonly TimeEntry[],
  options: ReportFilterOptions
): TimeEntry[] {
  const knownProjectIds = new Set(options.projects.map(p => p.id));

  return filterEntriesInDateRange(entries, options.startDate, options.endDate).filter(entry => {
    if (!isAssignedToKnownProject(entry.projectId, knownProjectIds)) {
      return options.includeUnassigned;
    }
    return !options.excludedProjectIds.has(entry.projectId);
  });
}

/**
 * Return entries that have no assignment or reference a deleted/unknown project.
 */
export function getUnassignedEntries(
  entries: readonly TimeEntry[],
  projects: readonly Project[]
): TimeEntry[] {
  const knownProjectIds = new Set(projects.map(p => p.id));
  return entries.filter(e => !isAssignedToKnownProject(e.projectId, knownProjectIds));
}

/**
 * Count distinct existing projects represented in the given entries (excluding unassigned/orphaned IDs).
 */
export function countKnownProjectsInEntries(
  entries: readonly TimeEntry[],
  projects: readonly Project[]
): number {
  const knownProjectIds = new Set(projects.map(p => p.id));
  return new Set(
    entries
      .map(e => e.projectId)
      .filter(id => isAssignedToKnownProject(id, knownProjectIds))
  ).size;
}

/**
 * Sanitize a user-supplied report name into a URI-safe filename with the given extension.
 */
export function sanitizeReportFileName(
  rawName: string,
  fallbackBase: string,
  extension: ReportFileExtension
): string {
  const fallback = fallbackBase.trim() || 'Report';
  const sanitized = rawName
    .trim()
    .replace(/[/\\:*?"<>|#%]/g, '_')
    .replace(/\s+/g, ' ');

  if (!/[\p{L}\p{N}]/u.test(sanitized)) {
    return `${fallback}.${extension}`;
  }

  const extSuffix = `.${extension}`;
  if (sanitized.toLowerCase().endsWith(extSuffix)) {
    const stem = sanitized.slice(0, -extSuffix.length).trim();
    return /[\p{L}\p{N}]/u.test(stem) ? sanitized : `${fallback}${extSuffix}`;
  }

  const withoutOtherExt = sanitized.replace(/\.(pdf|csv)$/i, '').trim();
  const safeStem = /[\p{L}\p{N}]/u.test(withoutOtherExt) ? withoutOtherExt : fallback;
  return `${safeStem}${extSuffix}`;
}

/**
 * Build a localized default report title / base filename for the selected date range.
 */
export function formatDefaultReportName(
  language: Language,
  startDate: Date,
  endDate: Date
): string {
  const prefix = language === 'de' ? 'Arbeitszeitbericht' : 'Work_Hours_Report';
  const startLabel = format(startDate, 'yyyy-MM-dd');
  const endLabel = format(endDate, 'yyyy-MM-dd');
  return startLabel === endLabel
    ? `${prefix}_${startLabel}`
    : `${prefix}_${startLabel}_${endLabel}`;
}
