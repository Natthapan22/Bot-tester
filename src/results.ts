import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { JSONReport, JSONReportSpec, JSONReportSuite, JSONReportTestStep } from '@playwright/test/reporter';
import { ROOT, type Site } from './config.ts';

export const CASE_ID = /\bTC-[A-Z0-9]+(?:-[A-Z0-9]+)+\b/g;
export const caseIds = (text: string) => [...new Set(text.match(CASE_ID) ?? [])];
export const reportDir = (site: Site) => join(ROOT, 'reports', site.name);

export type Status = 'passed' | 'failed' | 'flaky' | 'skipped';
export interface TestResult {
  ids: string[];
  title: string;
  file: string;
  project: string;
  tags: string[];
  status: Status;
  durationMs: number;
  error?: string;
  steps: string[];
  notes: { type: string; text: string }[];
  attachments: { name: string; path: string }[];
}
export interface RunResult { tag: string; startedAt: string; durationMs: number; tests: TestResult[]; errors: string[] }

const STATUS: Record<string, Status> = { expected: 'passed', unexpected: 'failed', flaky: 'flaky', skipped: 'skipped' };
const plain = (s: string) => s.replace(/\u001b\[[\d;]*m/g, '');

export const flattenSteps = (steps: JSONReportTestStep[] = []): string[] =>
  steps.flatMap(s => [s.title + (s.error ? ' (พังที่ขั้นนี้)' : ''), ...flattenSteps(s.steps)]);

export function readResults(site: Site): RunResult | null {
  const file = join(reportDir(site), 'results.json');
  if (!existsSync(file)) return null;
  const json = JSON.parse(readFileSync(file, 'utf8')) as JSONReport;
  const specs: JSONReportSpec[] = [];
  const walk = (s: JSONReportSuite) => { specs.push(...s.specs); s.suites?.forEach(walk); };
  json.suites.forEach(walk);
  return {
    tag: String(json.config.metadata?.tag ?? '@regression'),
    startedAt: String(json.stats.startTime),
    durationMs: json.stats.duration,
    errors: json.errors.map(e => plain(e.message ?? '')),
    tests: specs.flatMap(spec => spec.tests.map((t): TestResult => {
      // รอบที่พังมีหลักฐานครบกว่ารอบ retry ที่ผ่าน
      const r = t.results.find(x => x.error || x.errors.length) ?? t.results.at(-1);
      return {
        ids: caseIds(spec.title), title: spec.title, file: spec.file, project: t.projectName,
        tags: spec.tags.map(x => `@${x.replace(/^@/, '')}`),
        status: STATUS[t.status] ?? 'skipped',
        durationMs: t.results.reduce((n, x) => n + x.duration, 0),
        error: r?.errors.length ? r.errors.map(e => plain(e.message ?? '')).join('\n\n') : undefined,
        steps: flattenSteps(r?.steps),
        notes: t.annotations.map(a => ({ type: a.type, text: a.description ?? '' })),
        attachments: (r?.attachments ?? []).flatMap(a => (a.path ? [{ name: a.name, path: a.path }] : [])),
      };
    })),
  };
}

export const isKnown = (site: Site, ids: string[]) => ids.length > 0 && ids.some(id => site.knownIssues?.[id]);
export const newFailures = (site: Site, run: RunResult) => run.tests.filter(t => t.status === 'failed' && !isKnown(site, t.ids));
