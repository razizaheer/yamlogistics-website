/* Staff page API (Cloudflare Pages Function). Needs D1 "DB" and the private bucket "DOCS"; "HR" is the staff app, for the owner's sign-in.
 *  GET  /api/staff/me                who is signed in
 *  POST /api/staff/login | logout | change-password
 *  GET  /api/staff/shipments         every client's shipments and papers, for the search
 *  GET  /api/staff/file/<id>         one paper (?dl=1 to download); written to the log
 *  GET  /api/staff/clients           client list;  POST /api/staff/view {account}  opens that client's page as they see it
 */
import * as A from '../../_lib/auth.js';
import * as D from '../../_lib/docs.js';
import * as S from '../../_lib/staff.js';

const J = (o, status = 200, ...set) => { const r = new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); set.forEach((c) => r.headers.append('set-cookie', c)); return r; };

export async function onRequest({ request: req, env }) {
  const url = new URL(req.url), path = url.pathname.replace(/^\/api\/staff/, '') || '/', ip = req.headers.get('cf-connecting-ip') || 'x';
  if (!env.DB || !env.DOCS) return J({ ok: false, message: 'The staff page is not set up yet.' }, 503);
  try {
    await A.ensureSchema(env.DB); await D.ensureSchema(env.DB); await S.ensureSchema(env.DB);
    const ways = { owner: env.STAFF_OWNER_ONLY === '1' };
    if (req.method === 'POST') {
      if (!A.csrfOk(req)) return J({ ok: false, error: 'csrf' }, 403);
      const b = await req.json().catch(() => ({}));
      if (path === '/login') { const r = await S.login(env, b, ip); return r.user ? J({ ok: true, user: r.user }, 200, await S.open(env, r.user.id, r.user.name)) : J({ ok: false, message: r.error }, r.status); }
      const me = await S.current(env, req);
      if (path === '/logout') { await S.close(env, req); return J({ ok: true }, 200, S.clearCookie(), D.clearPreview()); }
      if (!me) return J({ ok: false, error: 'unauthenticated', ways }, 401);
      if (path === '/change-password') { const e = await S.changePassword(env, me, b); return e ? J({ ok: false, message: e }, 400) : J({ ok: true, user: { ...me, mustChange: false } }, 200, await S.open(env, me.id, me.name)); }
      if (path === '/view' && !me.mustChange) {
        const a = await D.account(env.DB, b.account); if (!a || !env.SIGNING_SECRET) return J({ ok: false, message: 'No such client.' }, 404);
        await S.log(env, me.name, 'client page', a.name); return J({ ok: true }, 200, await D.previewCookie(env, a.code));
      }
      return J({ ok: false, error: 'not_found' }, 404);
    }
    if (req.method !== 'GET') return J({ ok: false, error: 'method' }, 405);
    const me = await S.current(env, req);
    if (!me) return J({ ok: false, error: 'unauthenticated', ways }, 401);
    if (path === '/me') return J({ ok: true, user: me, ways });
    if (me.mustChange) return J({ ok: false, error: 'password', message: 'Set your own password first.' }, 403);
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
