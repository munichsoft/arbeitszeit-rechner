import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { printToFileAsync } from 'expo-print';
import { format } from 'date-fns';
import type { TimeEntry, Project } from '../store/useTimeStore';
import { useSettingsStore, type CurrencySymbol } from '../store/useSettingsStore';
import { formatCSVReport, formatPDFReportHTML } from './reportFormatters';
import { sanitizeReportFileName, type ReportFileExtension } from './reportHelpers';
import type { Language } from './i18n';

export interface ExportReportOptions {
  reportName?: string;
  showEarnings?: boolean;
  language?: Language;
  userName?: string;
}

interface ResolvedExportOptions {
  reportName: string;
  showEarnings: boolean;
  language: Language;
  userName: string;
}

function resolveOptions(options?: ExportReportOptions): ResolvedExportOptions {
  const settings = useSettingsStore.getState();
  return {
    reportName: options?.reportName?.trim() ?? '',
    showEarnings: options?.showEarnings ?? settings.showEarnings,
    language: options?.language ?? settings.language,
    userName: options?.userName ?? settings.userName,
  };
}

function buildTargetPath(
  reportName: string,
  fallbackPrefixDe: string,
  fallbackPrefixEn: string,
  language: Language,
  extension: ReportFileExtension
): { filename: string; targetUri: string } {
  const dir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error('No writable filesystem directory available');
  }
  const prefix = language === 'de' ? fallbackPrefixDe : fallbackPrefixEn;
  const fallbackBase = `${prefix}_${format(new Date(), 'yyyy-MM-dd')}`;
  const filename = sanitizeReportFileName(reportName, fallbackBase, extension);
  return { filename, targetUri: dir + filename };
}

async function shareExportedFile(
  uri: string,
  filename: string,
  mimeType: string,
  uti: string
): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType, UTI: uti, dialogTitle: filename });
  }
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

export function generateCSV(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  options?: ExportReportOptions
): string {
  const resolved = resolveOptions(options);
  return formatCSVReport(entries, projects, symbol, hourlyRate, {
    showEarnings: resolved.showEarnings,
    language: resolved.language,
  });
}

export async function exportCSV(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  options?: ExportReportOptions
): Promise<void> {
  const resolved = resolveOptions(options);
  const csv = formatCSVReport(entries, projects, symbol, hourlyRate, {
    showEarnings: resolved.showEarnings,
    language: resolved.language,
  });
  const { filename, targetUri } = buildTargetPath(
    resolved.reportName,
    'Arbeitszeiten',
    'Work_Hours',
    resolved.language,
    'csv'
  );

  await FileSystem.writeAsStringAsync(targetUri, csv, { encoding: 'utf8' });
  await shareExportedFile(targetUri, filename, 'text/csv', 'public.comma-separated-values-text');
}

// ─── PDF ──────────────────────────────────────────────────────────────────────

export function generatePDFHTML(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  dateRangeLabel: string,
  options?: ExportReportOptions
): string {
  const resolved = resolveOptions(options);
  return formatPDFReportHTML(entries, projects, symbol, hourlyRate, dateRangeLabel, {
    showEarnings: resolved.showEarnings,
    language: resolved.language,
    reportTitle: resolved.reportName,
    userName: resolved.userName,
  });
}

export async function exportPDF(
  entries: readonly TimeEntry[],
  projects: readonly Project[],
  symbol: CurrencySymbol,
  hourlyRate: number,
  dateRangeLabel: string,
  options?: ExportReportOptions
): Promise<void> {
  const resolved = resolveOptions(options);
  const html = formatPDFReportHTML(entries, projects, symbol, hourlyRate, dateRangeLabel, {
    showEarnings: resolved.showEarnings,
    language: resolved.language,
    reportTitle: resolved.reportName,
    userName: resolved.userName,
  });
  const { uri } = await printToFileAsync({ html, base64: false });
  const { filename, targetUri } = buildTargetPath(
    resolved.reportName,
    'Arbeitszeitbericht',
    'Work_Hours_Report',
    resolved.language,
    'pdf'
  );

  await FileSystem.deleteAsync(targetUri, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to: targetUri });
  await shareExportedFile(targetUri, filename, 'application/pdf', 'com.adobe.pdf');
}
