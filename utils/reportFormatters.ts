import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import type { EntryType, Project, TimeEntry } from '../store/useTimeStore';
import type { CurrencySymbol } from '../store/useSettingsStore';
import { formatDurationHHMM, formatGermanDate } from './formatTime';
import { countKnownProjectsInEntries } from './reportHelpers';
import type { Language } from './i18n';

export interface CSVReportFormatOptions {
  showEarnings: boolean;
  language?: Language;
  now?: Date;
}

export interface PDFReportFormatOptions extends CSVReportFormatOptions {
  reportTitle?: string;
  userName?: string;
}

interface ReportLabels {
  defaultTitle: string;
  createdPrefix: string;
  date: string;
  job: string;
  employer: string;
  type: string;
  timeRange: string;
  startTime: string;
  endTime: string;
  breakCol: string;
  breakCsv: string;
  duration: string;
  earnings: string;
  billable: string;
  notes: string;
  running: string;
  nowLabel: string;
  yes: string;
  no: string;
  totalHours: string;
  totalEarnings: string;
  entries: string;
  jobs: string;
  breakUnit: string;
  entryTypes: Record<EntryType, string>;
}

const REPORT_LABELS: Record<Language, ReportLabels> = {
  de: {
    defaultTitle: 'Arbeitszeitbericht',
    createdPrefix: 'Erstellt am',
    date: 'Datum',
    job: 'Projekt',
    employer: 'Kunde',
    type: 'Typ',
    timeRange: 'Zeitraum',
    startTime: 'Startzeit',
    endTime: 'Endzeit',
    breakCol: 'Pause',
    breakCsv: 'Pause (Min.)',
    duration: 'Dauer',
    earnings: 'Einnahmen',
    billable: 'Abrechenbar',
    notes: 'Notizen',
    running: 'Läuft',
    nowLabel: 'Jetzt',
    yes: 'Ja',
    no: 'Nein',
    totalHours: 'Gesamtstunden',
    totalEarnings: 'Gesamteinnahmen',
    entries: 'Einträge',
    jobs: 'Projekte',
    breakUnit: 'Min.',
    entryTypes: {
      work: 'Arbeit',
      vacation: 'Urlaub',
      sick: 'Krank',
      holiday: 'Feiertag',
      school: 'Schule',
    },
  },
  en: {
    defaultTitle: 'Work Hours Report',
    createdPrefix: 'Created on',
    date: 'Date',
    job: 'Job',
    employer: 'Employer',
    type: 'Type',
    timeRange: 'Time',
    startTime: 'Start Time',
    endTime: 'End Time',
    breakCol: 'Break',
    breakCsv: 'Break (min.)',
    duration: 'Duration',
    earnings: 'Earnings',
    billable: 'Billable',
    notes: 'Notes',
    running: 'Running',
    nowLabel: 'Now',
    yes: 'Yes',
    no: 'No',
    totalHours: 'Total Hours',
    totalEarnings: 'Total Earnings',
    entries: 'Entries',
    jobs: 'Jobs',
    breakUnit: 'min',
    entryTypes: {
      work: 'Work',
      vacation: 'Vacation',
      sick: 'Sick',
      holiday: 'Holiday',
      school: 'School',
    },
  },
};

interface PreparedReportRow {
  entry: TimeEntry;
  start: Date;
  entryType: EntryType;
  isNonWork: boolean;
  projectName: string;
  employerName: string;
  durationHours: number;
  earningsAmount: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvEscape(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function formatReportDate(date: Date, language: Language): string {
  if (language === 'de') {
    return formatGermanDate(date);
  }
  return format(date, 'dd MMM yyyy', { locale: enUS });
}

function getEntryNetHours(entry: TimeEntry, nowMs: number): number {
  if (entry.type && entry.type !== 'work') {
    return 0;
  }
  const startMs = new Date(entry.startTime).getTime();
  const endMs = entry.endTime ? new Date(entry.endTime).getTime() : nowMs;
  const ms = endMs - startMs - entry.pauseMinutes * 60000;
  return Math.max(0, ms / 3600000);
}

function prepareReportRows(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  hourlyRate: number,
  nowMs: number
): PreparedReportRow[] {
  const projectMap = new Map(projects.map(p => [p.id, p]));
  return [...entries]
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
    .map(entry => {
      const project = projectMap.get(entry.projectId);
      const entryType: EntryType = entry.type ?? 'work';
      const durationHours = getEntryNetHours(entry, nowMs);
      const rate = project?.hourlyRate ?? hourlyRate;
      return {
        entry,
        start: new Date(entry.startTime),
        entryType,
        isNonWork: entryType !== 'work',
        projectName: project?.name.trim() || '—',
        employerName: project?.client.trim() || '—',
        durationHours,
        earningsAmount: durationHours * rate,
      };
    });
}

/**
 * Format entries as a comma-delimited CSV string including documented notes and entry types.
 */
export function formatCSVReport(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  options: CSVReportFormatOptions
): string {
  const language: Language = options.language ?? 'de';
  const labels = REPORT_LABELS[language];
  const nowMs = (options.now ?? new Date()).getTime();
  const preparedRows = prepareReportRows(entries, projects, hourlyRate, nowMs);

  const header: string[] = [
    labels.date,
    labels.job,
    labels.employer,
    labels.type,
    labels.startTime,
    labels.endTime,
    labels.breakCsv,
    labels.duration,
  ];
  if (options.showEarnings) {
    header.push(labels.earnings);
  }
  header.push(labels.billable, labels.notes);

  const rows = preparedRows.map(item => {
    const row: string[] = [
      formatReportDate(item.start, language),
      item.projectName,
      item.employerName,
      labels.entryTypes[item.entryType],
      item.isNonWork ? '—' : format(item.start, 'HH:mm'),
      item.isNonWork
        ? '—'
        : item.entry.endTime
          ? format(new Date(item.entry.endTime), 'HH:mm')
          : labels.running,
      item.isNonWork ? '0' : String(item.entry.pauseMinutes),
      formatDurationHHMM(item.durationHours),
    ];
    if (options.showEarnings) {
      row.push(`${symbol}${item.earningsAmount.toFixed(2)}`);
    }
    row.push(item.entry.billable ? labels.yes : labels.no, item.entry.notes);
    return row.map(csvEscape).join(',');
  });

  return [header.map(csvEscape).join(','), ...rows].join('\n');
}

/**
 * Format entries as a printable HTML document for PDF export, including documented work notes
 * and an optional custom report title.
 */
export function formatPDFReportHTML(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  dateRangeLabel: string,
  options: PDFReportFormatOptions
): string {
  const language: Language = options.language ?? 'de';
  const labels = REPORT_LABELS[language];
  const now = options.now ?? new Date();
  const preparedRows = prepareReportRows(entries, projects, hourlyRate, now.getTime());

  const rawTitle = options.reportTitle?.trim() || labels.defaultTitle;
  const safeTitle = escapeHtml(rawTitle);
  const safeDateRange = escapeHtml(dateRangeLabel);
  const safeUser = options.userName?.trim() ? escapeHtml(options.userName.trim()) : '';

  const totalHours = preparedRows.reduce((acc, item) => acc + item.durationHours, 0);
  const totalEarnings = preparedRows.reduce((acc, item) => acc + item.earningsAmount, 0);

  const rowsHtml = preparedRows
    .map(item => {
      const timeOrType = item.isNonWork
        ? `<span class="badge">${escapeHtml(labels.entryTypes[item.entryType])}</span>`
        : `${format(item.start, 'HH:mm')} – ${item.entry.endTime ? format(new Date(item.entry.endTime), 'HH:mm') : escapeHtml(labels.nowLabel)}`;
      const pauseCell =
        item.isNonWork || item.entry.pauseMinutes <= 0
          ? '—'
          : `${Math.round(item.entry.pauseMinutes)} ${escapeHtml(labels.breakUnit)}`;
      const notesText = item.entry.notes.trim();
      const notesCell = notesText ? escapeHtml(notesText).replace(/\n/g, '<br/>') : '—';

      return `
      <tr>
        <td>${escapeHtml(formatReportDate(item.start, language))}</td>
        <td>${escapeHtml(item.projectName)}</td>
        <td>${escapeHtml(item.employerName)}</td>
        <td>${timeOrType}</td>
        <td>${pauseCell}</td>
        <td>${formatDurationHHMM(item.durationHours)}</td>
        ${options.showEarnings ? `<td>${escapeHtml(symbol)}${item.earningsAmount.toFixed(2)}</td>` : ''}
        <td class="notes-col">${notesCell}</td>
      </tr>`;
    })
    .join('');

  const projectCount = countKnownProjectsInEntries(entries, projects);
  const createdDate = formatReportDate(now, language);
  const subtitleParts = [
    ...(safeUser ? [safeUser] : []),
    safeDateRange,
    `${escapeHtml(labels.createdPrefix)} ${escapeHtml(createdDate)}`,
  ];

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="UTF-8"/>
<title>${safeTitle}</title>
<style>
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #111827; padding: 28px; }
  h1 { font-size: 22px; margin-bottom: 4px; color: #111827; }
  .subtitle { color: #6B7280; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #F3F4F6; text-align: left; padding: 8px 10px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #4B5563; }
  td { padding: 8px 10px; border-bottom: 1px solid #E5E7EB; vertical-align: top; }
  .notes-col { max-width: 220px; white-space: pre-wrap; word-break: break-word; color: #374151; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 9999px; background: #E5E7EB; color: #374151; font-size: 11px; font-weight: 600; }
  .summary { display: flex; flex-wrap: wrap; gap: 24px; margin-top: 22px; padding: 14px 16px; background: #F3F4F6; border-radius: 12px; }
  .summary-item { font-size: 12px; color: #4B5563; }
  .summary-item strong { display: block; font-size: 18px; color: #111827; margin-bottom: 2px; }
</style>
</head>
<body>
  <h1>${safeTitle}</h1>
  <p class="subtitle">${subtitleParts.join(' · ')}</p>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(labels.date)}</th><th>${escapeHtml(labels.job)}</th><th>${escapeHtml(labels.employer)}</th><th>${escapeHtml(labels.timeRange)}</th><th>${escapeHtml(labels.breakCol)}</th><th>${escapeHtml(labels.duration)}</th>${options.showEarnings ? `<th>${escapeHtml(labels.earnings)}</th>` : ''}<th>${escapeHtml(labels.notes)}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="summary">
    <div class="summary-item"><strong>${formatDurationHHMM(totalHours)}</strong>${escapeHtml(labels.totalHours)}</div>
    ${options.showEarnings ? `<div class="summary-item"><strong>${escapeHtml(symbol)}${totalEarnings.toFixed(2)}</strong>${escapeHtml(labels.totalEarnings)}</div>` : ''}
    <div class="summary-item"><strong>${preparedRows.length}</strong>${escapeHtml(labels.entries)}</div>
    <div class="summary-item"><strong>${projectCount}</strong>${escapeHtml(labels.jobs)}</div>
  </div>
</body>
</html>`;
}
