import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { TimeEntry, Project } from '../store/useTimeStore';
import {
  countKnownProjectsInEntries,
  filterReportEntries,
  sanitizeReportFileName,
  formatDefaultReportName,
} from './reportHelpers';

const makeEntry = (overrides: Partial<TimeEntry>): TimeEntry => ({
  id: 'e1',
  projectId: 'p1',
  startTime: '2026-12-21T09:00:00.000Z',
  endTime: '2026-12-21T17:00:00.000Z',
  pauseMinutes: 30,
  notes: 'Station 3',
  billable: true,
  ...overrides,
});

const makeProject = (id: string, name: string): Project => ({
  id,
  name,
  client: 'Klinik',
  hourlyRate: 25,
  billable: true,
  color: '#10B981',
});

describe('filterReportEntries', () => {
  it('includes entries logged later on the endDate regardless of endDate time-of-day', () => {
    const startDate = new Date(2026, 11, 1, 14, 0, 0);
    const endDate = new Date(2026, 11, 21, 9, 0, 0); // 09:00 AM tap time
    const lateShift = makeEntry({
      id: 'late',
      startTime: new Date(2026, 11, 21, 18, 30, 0).toISOString(),
      endTime: new Date(2026, 11, 21, 22, 0, 0).toISOString(),
    });

    const result = filterReportEntries([lateShift], {
      startDate,
      endDate,
      projects: [makeProject('p1', 'Pflege')],
      excludedProjectIds: new Set<string>(),
      includeUnassigned: true,
    });

    assert.equal(result.length, 1);
    assert.equal(result[0]?.id, 'late');
  });

  it('automatically includes unassigned entries and newly added projects not in any exclusion set', () => {
    const startDate = new Date(2026, 11, 1);
    const endDate = new Date(2026, 11, 31);
    const unassigned = makeEntry({ id: 'u1', projectId: '' });
    const orphanProject = makeEntry({ id: 'o1', projectId: 'deleted-p' });
    const newProjectEntry = makeEntry({ id: 'n1', projectId: 'p-new' });
    const excludedEntry = makeEntry({ id: 'x1', projectId: 'p-old' });

    const projects = [makeProject('p-old', 'Alt'), makeProject('p-new', 'Neu')];

    const result = filterReportEntries(
      [unassigned, orphanProject, newProjectEntry, excludedEntry],
      {
        startDate,
        endDate,
        projects,
        excludedProjectIds: new Set(['p-old']),
        includeUnassigned: true,
      }
    );

    assert.deepEqual(
      result.map(e => e.id),
      ['u1', 'o1', 'n1']
    );
  });

  it('excludes unassigned/orphaned entries when includeUnassigned is false', () => {
    const startDate = new Date(2026, 11, 1);
    const endDate = new Date(2026, 11, 31);
    const unassigned = makeEntry({ id: 'u1', projectId: '' });
    const assigned = makeEntry({ id: 'a1', projectId: 'p1' });

    const result = filterReportEntries([unassigned, assigned], {
      startDate,
      endDate,
      projects: [makeProject('p1', 'Pflege')],
      excludedProjectIds: new Set<string>(),
      includeUnassigned: false,
    });

    assert.deepEqual(
      result.map(e => e.id),
      ['a1']
    );
  });
});

describe('countKnownProjectsInEntries', () => {
  it('counts only existing projects and ignores unassigned or deleted projectIds', () => {
    const entries = [
      makeEntry({ id: 'e1', projectId: 'p1' }),
      makeEntry({ id: 'e2', projectId: 'p1' }),
      makeEntry({ id: 'e3', projectId: '' }),
      makeEntry({ id: 'e4', projectId: 'deleted-id' }),
    ];

    assert.equal(countKnownProjectsInEntries(entries, [makeProject('p1', 'Pflege')]), 1);
  });
});

describe('sanitizeReportFileName', () => {
  it('sanitizes forbidden path and URI characters (#, %) and appends the requested extension once', () => {
    assert.equal(
      sanitizeReportFileName('  Schicht/Bericht: #100% Dez*2026?.pdf  ', 'Arbeitszeitbericht', 'pdf'),
      'Schicht_Bericht_ _100_ Dez_2026_.pdf'
    );
  });

  it('falls back to the default base name when input is blank or only invalid characters', () => {
    assert.equal(
      sanitizeReportFileName('   ///###   ', 'Arbeitszeitbericht_2026-12', 'csv'),
      'Arbeitszeitbericht_2026-12.csv'
    );
  });

  it('does not double-append extension case-insensitively and replaces mismatched extensions', () => {
    assert.equal(
      sanitizeReportFileName('Dezember Bericht.CSV', 'fallback', 'csv'),
      'Dezember Bericht.CSV'
    );
    assert.equal(
      sanitizeReportFileName('Dezember Bericht.csv', 'fallback', 'pdf'),
      'Dezember Bericht.pdf'
    );
  });
});

describe('formatDefaultReportName', () => {
  it('builds localized default names from startDate and endDate', () => {
    const deName = formatDefaultReportName('de', new Date(2026, 11, 1), new Date(2026, 11, 31));
    const enName = formatDefaultReportName('en', new Date(2026, 11, 1), new Date(2026, 11, 31));

    assert.equal(deName, 'Arbeitszeitbericht_2026-12-01_2026-12-31');
    assert.equal(enName, 'Work_Hours_Report_2026-12-01_2026-12-31');
  });
});
