import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, TimeEntry } from '../store/useTimeStore';
import { formatCSVReport, formatPDFReportHTML } from './reportFormatters';

const projects: Project[] = [
  {
    id: 'p1',
    name: 'Station 3',
    client: 'St. Elisabeth',
    hourlyRate: 28,
    billable: true,
    color: '#10B981',
  },
  {
    id: 'p2',
    name: 'Hausbesuche',
    client: '',
    hourlyRate: 30,
    billable: true,
    color: '#0058BE',
  },
];

const workEntry: TimeEntry = {
  id: 'e1',
  projectId: '',
  startTime: '2026-12-21T08:00:00.000Z',
  endTime: '2026-12-21T16:30:00.000Z',
  pauseMinutes: 30,
  notes: 'Dokumentierte Übergabe & Wundversorgung <Test>',
  billable: true,
  type: 'work',
};

const vacationEntry: TimeEntry = {
  id: 'e2',
  projectId: 'p1',
  startTime: '2026-12-22T00:00:00.000Z',
  endTime: '2026-12-22T23:59:59.000Z',
  pauseMinutes: 0,
  notes: 'Erholungsurlaub',
  billable: false,
  type: 'vacation',
};

describe('formatPDFReportHTML', () => {
  it('renders custom report title, user name, notes, pause, and escapes HTML', () => {
    const html = formatPDFReportHTML(
      [workEntry],
      projects,
      '€',
      25,
      '01. Dez. 2026 – 31. Dez. 2026',
      {
        showEarnings: true,
        language: 'de',
        reportTitle: 'Dezember Abrechnung <2026>',
        userName: 'Anna Müller',
        now: new Date('2026-12-21T12:00:00.000Z'),
      }
    );

    assert.match(html, /<h1>Dezember Abrechnung &lt;2026&gt;<\/h1>/);
    assert.match(html, /<title>Dezember Abrechnung &lt;2026&gt;<\/title>/);
    assert.match(html, /Anna Müller/);
    assert.match(html, /<th>Notizen<\/th>/);
    assert.match(html, /<th>Pause<\/th>/);
    assert.match(html, /Dokumentierte Übergabe &amp; Wundversorgung &lt;Test&gt;/);
    assert.match(html, /30 Min\./);
    assert.match(html, /08:00:00/);
    assert.match(html, /€200\.00/);
  });

  it('omits earnings when showEarnings is false and treats non-work entries as 0h with type label', () => {
    const html = formatPDFReportHTML(
      [vacationEntry],
      projects,
      '€',
      25,
      '01. Dez. 2026 – 31. Dez. 2026',
      {
        showEarnings: false,
        language: 'de',
        now: new Date('2026-12-22T12:00:00.000Z'),
      }
    );

    assert.doesNotMatch(html, /Einnahmen/);
    assert.match(html, /Urlaub/);
    assert.match(html, /Erholungsurlaub/);
    assert.match(html, /<strong>00:00:00<\/strong>Gesamtstunden/);
  });

  it('renders em-dash for blank employer and excludes orphaned projectIds from project count', () => {
    const blankEmployerEntry: TimeEntry = {
      ...workEntry,
      id: 'e3',
      projectId: 'p2',
    };
    const orphanedEntry: TimeEntry = {
      ...workEntry,
      id: 'e4',
      projectId: 'deleted-proj',
    };

    const html = formatPDFReportHTML(
      [blankEmployerEntry, orphanedEntry],
      projects,
      '€',
      25,
      '01. Dez. 2026 – 31. Dez. 2026',
      {
        showEarnings: false,
        language: 'de',
        now: new Date('2026-12-21T12:00:00.000Z'),
      }
    );

    assert.match(html, /<td>Hausbesuche<\/td>\s*<td>—<\/td>/);
    assert.match(html, /<strong>1<\/strong>Projekte/);
  });
});

describe('formatCSVReport', () => {
  it('includes documented notes, respects showEarnings, and treats non-work entries as 0h', () => {
    const csv = formatCSVReport([workEntry, vacationEntry], projects, '€', 25, {
      showEarnings: false,
      language: 'de',
      now: new Date('2026-12-22T12:00:00.000Z'),
    });

    const lines = csv.split('\n');
    assert.equal(lines.length, 3);
    assert.match(lines[0] ?? '', /^Datum,Projekt,Kunde,Typ,Startzeit,Endzeit,Pause \(Min\.\),Dauer,Abrechenbar,Notizen$/);
    assert.match(lines[1] ?? '', /Dokumentierte Übergabe & Wundversorgung <Test>/);
    assert.match(lines[1] ?? '', /08:00:00/);
    assert.match(lines[2] ?? '', /Urlaub/);
    assert.match(lines[2] ?? '', /00:00:00/);
    assert.doesNotMatch(lines[2] ?? '', /23:59:59/);
  });

  it('escapes commas, double quotes, and newlines in CSV fields and renders em-dash for empty client', () => {
    const trickyEntry: TimeEntry = {
      ...workEntry,
      id: 'e5',
      projectId: 'p2',
      notes: 'Schicht "A", Station 2\nÜbergabe erledigt',
    };

    const csv = formatCSVReport([trickyEntry], projects, '€', 25, {
      showEarnings: false,
      language: 'de',
      now: new Date('2026-12-21T12:00:00.000Z'),
    });

    assert.match(csv, /,Hausbesuche,—,Arbeit,/);
    assert.match(csv, /"Schicht ""A"", Station 2\nÜbergabe erledigt"$/);
  });

  it('supports English CSV headers when language is en and showEarnings is true', () => {
    const csv = formatCSVReport([workEntry], projects, '$', 30, {
      showEarnings: true,
      language: 'en',
      now: new Date('2026-12-21T12:00:00.000Z'),
    });

    const lines = csv.split('\n');
    assert.match(lines[0] ?? '', /^Date,Job,Employer,Type,Start Time,End Time,Break \(min\.\),Duration,Earnings,Billable,Notes$/);
    assert.match(lines[1] ?? '', /\$240\.00/);
  });
});
