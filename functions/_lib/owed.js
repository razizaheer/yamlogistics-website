// Client portal: what a client still owes, bill by bill, and the client's own ledger.
// Bills are the client's own YAM invoices already on the portal. The money side (balance brought forward, payments, tax deducted)
// comes from the invoicing system: PortalRead.ledger(client id) on the "INVOICES" service binding.
// When anything needed is missing the answer is null and the page shows no total at all, never a wrong one.
const cents = (n) => Math.round(Number(n || 0) * 100);
const uniq = (l) => [...new Set(l.filter(Boolean))];
const DAY = /^\d{4}-\d\d-\d\d$/;
// "YAM/1055-1/GST/26-27", "1055-1" and "YAM invoice 1055-1" are the same bill
export const billNo = (s) => (/(?:^|[^\d])(\d{3,6}(?:-\d{1,2})?)(?!\d)/.exec(String(s || '')) || ['', ''])[1];
const order = (no) => { const [a, b] = no.split('-').map(Number); return a * 100 + (b || 0); };
export const indiaToday = (now = Date.now()) => new Date(now + 198e5).toISOString().slice(0, 10);

export async function ledger(env, acct) {
  if (!env.INVOICES || !acct.inv_client) return null;
  try { return await Promise.race([env.INVOICES.ledger(Number(acct.inv_client)), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 6000))]); } catch (e) { return null; }
}

// A bill without a shipment is a service. Only these fixed names are shown: the wording in the ledger is for staff and can name other companies.
function service(note) {
  const t = note ? note.about + ' ' + note.ref : '';
  const name = /bond/i.test(t) ? 'Continuity bond charges' : /ownership/i.test(t) ? 'Bill of entry ownership transfer' : 'Service charges';
  return { name, be: /ownership/i.test(t) ? uniq(t.match(/\b\d{7}\b/g) || []) : [] };
}

export function owed(book, ships, docs, today = indiaToday()) {
  if (!book || !DAY.test(book.opened) || !DAY.test(book.upTo)) return null;
  const seen = new Set(), bills = [];
  for (const d of docs) {
    if (d.kind !== 'yam') continue;
    const no = billNo(d.no); if (!no || !DAY.test(d.date)) return null;
    if (seen.has(no)) continue; seen.add(no);
    if (d.date < book.opened) continue; // inside the balance brought forward
    if (d.total == null) return null;
    bills.push({ no, date: d.date, cur: d.currency || 'INR', total: cents(d.total), left: cents(d.total), ship: d.ship });
  }
  bills.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : order(a.no) - order(b.no)));

  const pool = {}, base = book.currency || 'INR', opening = { left: Math.max(0, cents(book.opening)) };
  if (cents(book.opening) < 0) pool[base] = -cents(book.opening);
  const take = (b, n) => { const x = Math.min(b.left, n); b.left -= x; return n - x; };
  // a payment that names its bills ("Bill 1129, 1132") goes to them first; the rest, and every other payment, goes to the oldest bill
  for (const p of book.payments || []) {
    const cur = p.currency || base; let n = cents(p.amount) + cents(p.tds);
    const named = /\bbills?\b(?:\s*nos?\.?)?\s*([\d][\d\s,&-]*)/i.exec(p.ref || '');
    if (named) for (const no of named[1].match(/\d{3,6}(?:-\d{1,2})?/g) || []) { const b = bills.find((x) => x.no === no && x.cur === cur); if (b) n = take(b, n); }
    pool[cur] = (pool[cur] || 0) + n;
  }
  if (pool[base]) pool[base] = take(opening, pool[base]);
  for (const b of bills) if (pool[b.cur]) pool[b.cur] = take(b, pool[b.cur]);

  const notes = new Map((book.notes || []).map((x) => [billNo(x.no), { about: String(x.about || ''), ref: String(x.ref || '') }]));
  const about = (b) => {
    const own = ships.filter((s) => s.id === b.ship || (s.bill && billNo(s.bill) === b.no)).sort((x, y) => (x.date < y.date ? -1 : 1)), s = own[0];
    if (!s) return { service: service(notes.get(b.no)) };
    return { dir: uniq(own.flatMap((x) => x.dir.split(' & '))).sort().join(' & '), mode: s.mode, from: s.from, to: s.to, shipped: s.date, refs: uniq(own.flatMap((x) => x.refs)), waybills: uniq(own.flatMap((x) => (x.awb.length ? x.awb : [x.bl]))), order: /-\d+$/.test(b.no) && bills.some((x) => x.no === b.no.split('-')[0]) };
  };
  const rows = bills.filter((b) => b.left > 0).map((b) => ({ no: b.no, date: b.date, cur: b.cur, total: b.total / 100, left: b.left / 100, ...about(b) }));
  if (opening.left > 0) rows.unshift({ no: '', date: book.opened, cur: base, total: cents(book.opening) / 100, left: opening.left / 100, before: true });
  const totals = {};
  for (const r of rows) totals[r.cur] = (totals[r.cur] || 0) + cents(r.left);
  return { today, upTo: book.upTo, totals: Object.entries(totals).map(([cur, n]) => ({ cur, total: n / 100 })), bills: rows, ledger: statement(book, base, bills, about, totals) };
}

// Every bill and every payment, oldest first, with the balance after each one; one ledger for each currency.
// What staff wrote on a payment never leaves here. A ledger that does not end on the total owed is not sent at all.
function statement(book, base, bills, about, totals) {
  const pays = book.payments || []; if (pays.some((p) => !DAY.test(p.date))) return null;
  const open = cents(book.opening), out = [];
  for (const cur of uniq([open ? base : '', ...bills.map((b) => b.cur), ...pays.map((p) => p.currency || base)])) {
    const start = cur === base ? open : 0; let bal = start;
    const rows = [
      ...bills.filter((b) => b.cur === cur).map((b) => ({ date: b.date, n: b.total, row: { no: b.no, bill: b.total / 100, ...about(b) } })),
      ...pays.filter((p) => (p.currency || base) === cur).map((p) => ({ date: p.date, n: -cents(p.amount) - cents(p.tds), row: { paid: cents(p.amount) / 100, tds: cents(p.tds) / 100 } }))
    ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.n < 0) - (b.n < 0))).map((x) => { bal += x.n; return { date: x.date, ...x.row, balance: bal / 100 }; });
    if (Math.max(0, bal) !== (totals[cur] || 0)) return null;
    out.push({ cur, from: book.opened, opening: start / 100, closing: bal / 100, rows });
  }
  return out.length ? out : null;
}
