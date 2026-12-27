// TEST COPY ONLY, not for merge: the real portal code on made-up data held in memory. It never touches the real database, files or keys.
import { onRequest as real } from '../../_lib/portal-api.js';
const M = globalThis.__m || (globalThis.__m = { staff: new Map(), n: 0 });
const ACC = [{ code: 'alpha', name: 'Alpha Test Company', inv_client: null }, { code: 'beta', name: 'Beta Test Company', inv_client: null }];
const id = (c) => (c === 'alpha' ? 'a' : 'b').repeat(24);
const DOC = (c) => ({ id: id(c), acct: c, ship: null, kind: 'awb', title: 'Airway bill ' + c, date: '2026-11-10', pages: 1, size: 60, mime: 'application/pdf', no: '', total: null, currency: '', hidden: 0, note: '' });
function run(sql, a) {
  if (/^INSERT INTO staff_sessions/.test(sql)) { M.staff.set(a[0], a[1]); return []; }
  if (/FROM staff_sessions WHERE token_hash=\? AND/.test(sql)) return M.staff.get(a[0]) > a[1] ? [{ 1: 1 }] : [];
  if (/^DELETE FROM staff_sessions WHERE token_hash/.test(sql)) { M.staff.delete(a[0]); return []; }
  if (/^SELECT a\.code, a\.name, a\.inv_client, \(SELECT/.test(sql)) return ACC.map((x) => ({ ...x, ships: 0, docs: 1, hidden: 0, logins: '' }));
  if (/^SELECT code, name, inv_client FROM accounts/.test(sql)) return ACC.filter((x) => x.code === a[0]);
  if (/FROM documents WHERE id=\? AND acct=/.test(sql)) return ACC.map((x) => DOC(x.code)).filter((d) => d.id === a[0] && d.acct === a[1]);
  if (/FROM documents WHERE acct=/.test(sql)) return [DOC(a[0])];
  return [];
}
const st = (sql, a = []) => ({ bind: (...b) => st(sql, b), first: async () => run(sql, a)[0] || null, all: async () => ({ results: run(sql, a) }), run: async () => { run(sql, a); return { meta: { changes: 1 } }; } });
const PDF = '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>';
const env = { DB: { prepare: (s) => st(s.trim()), batch: async (l) => { for (const x of l) await x.run(); } }, ADMIN_KEY: 'made-up-test-key-000', SIGNING_SECRET: 'made-up', DOCS: { get: async () => ({ body: PDF, size: PDF.length }) } };
export const onRequest = ({ request }) => real({ request, env });
