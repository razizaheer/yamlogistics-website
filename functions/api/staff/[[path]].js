/* Staff side of the paper search. Needs D1 "DB" and the private bucket "DOCS".
 * It runs in two ways:
 *  1. Inside the office portal: the host checks its own login, then calls handle(request, env, { name: 'Ravi' }). No sign-in here.
 *  2. On its own page: the owner signs in through the staff app ("HR" binding).
 *  GET  /api/staff/me                who is looking
 *  GET  /api/staff/shipments         every client's shipments and papers, for the search
 *  GET  /api/staff/file/<id>         one paper (?dl=1 to download); written to the log
 *  GET  /api/staff/clients           client list;  POST /api/staff/view {account}  opens that client's page as they see it
 *  POST /api/staff/login | logout    own page only
 */
import * as A from '../../_lib/auth.js';
import * as D from '../../_lib/docs.js';
import * as S from '../../_lib/staff.js';

const J = (o, status = 200, ...set) => { const r = new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); set.forEach((c) => r.headers.append('set-cookie', c)); return r; };

export const onRequest = ({ request, env }) => handle(request, env, null);
export async function handle(req, env, host) {
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/staff/, '') || '/', ip = req.headers.get('cf-connecting-ip') || 'x';
  if (!env.DB || !env.DOCS) return J({ ok: false, message: 'The staff page is not set up yet.' }, 503);
  try {
    await A.ensureSchema(env.DB); await D.ensureSchema(env.DB); await S.ensureSchema(env.DB);
    if (req.method !== 'GET' && !(req.method === 'POST' && A.csrfOk(req))) return J({ ok: false, error: 'refused' }, 403);
    const b = req.method === 'POST' ? await req.json().catch(() => ({})) : null;
    if (b && !host && path === '/login') { const r = await S.ownerLogin(env, b.password, ip); return r.user ? J({ ok: true, user: r.user }, 200, await S.open(env, r.user.name)) : J({ ok: false, message: r.error }, r.status); }
    if (b && !host && path === '/logout') { await S.close(env, req); return J({ ok: true }, 200, S.clearCookie(), D.clearPreview()); }
    const me = host || (await S.current(env, req));
    if (!me) return J({ ok: false, error: 'unauthenticated' }, 401);
    if (b) {
      if (path !== '/view') return J({ ok: false, error: 'not_found' }, 404);
      const a = await D.account(env.DB, b.account); if (!a || !env.SIGNING_SECRET) return J({ ok: false, message: 'No such client.' }, 404);
      await S.log(env, me.name, 'client page', a.name); return J({ ok: true }, 200, await D.previewCookie(env, a.code));
    }
    if (path === '/me') return J({ ok: true, user: me });
    if (path === '/shipments') return J({ ok: true, ...(await D.listEverything(env)) });
    if (path === '/clients') return J({ ok: true, clients: (await env.DB.prepare('SELECT a.code, a.name, (SELECT COUNT(*) FROM shipments s WHERE s.acct=a.code) ships FROM accounts a ORDER BY ships DESC, a.name').all()).results || [] });
    if (path.startsWith('/file/')) {
      const id = path.slice(6), row = /^[a-f0-9]{24}$/.test(id) ? await env.DB.prepare('SELECT acct, title FROM documents WHERE id=? AND hidden=0').bind(id).first() : null;
      const a = await D.account(env.DB, row ? row.acct : url.searchParams.get('a')), dl = url.searchParams.get('dl') === '1';
      const r = a && (await D.openFile(env, a, id, dl, false, true)); if (!r) return J({ ok: false, message: 'This paper is not available.' }, 404);
      await S.log(env, me.name, dl ? 'download' : 'open', `${a.code}: ${row ? row.title : id}`); return r;
    }
    return J({ ok: false, error: 'not_found' }, 404);
  } catch (e) { return J({ ok: false, error: 'server', message: 'Something went wrong on our side. Please try again.' }, 500); }
}
