"""Builds every BIS page from one file, bis-data.json.
Run in the repo root:  python3 tools/bis/gen.py          (live pages)
                       BIS_TEST=1 python3 tools/bis/gen.py   (test copy: strip at the top, kept out of search)
Writes bis-checker.html, bis-hsn-code-list.html, bis/<order>.html, bis/chapter-NN.html and the BIS lines of sitemap.xml.
New orders: change the records, rebuild bis-data.json, run this again."""
import json,re,os,html,collections,datetime
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))+'/'
TEST=os.environ.get('BIS_TEST')=='1'
D=json.load(open(R+'bis-data.json')); C=json.load(open(R+'tools/bis/content.json')); HS=json.load(open(R+'hs6-en.json'))
P=D['products']; O={o['id']:o for o in D['orders']}; SL=D['slugs']; UPD=D['updated']; NB=D['bis_orders']
SITE='https://www.yamlogistics.com/'; WA='https://wa.me/message/E6TS54HPVZHVH1'
e=lambda s: html.escape(str(s),quote=True)
day=lambda s: s[6:]+s[3:5]+s[:2] if re.match(r'\d\d/\d\d/\d{4}$',s or '') else ''
NOW=day(UPD); ISO=UPD[6:]+'-'+UPD[3:5]+'-'+UPD[:2]
fmt=lambda c: (c[:4]+' '+c[4:6]+' '+c[6:]).strip()
link=lambda u,t: f'<a href="{e(u)}" target="_blank" rel="noopener">{e(t)}</a>' if (u or '').startswith('http') else e(t)
T=open(R+'customs-late-charges-calculator.html').read()   # the site's own head, menu and footer
HEADER=T[T.index('</head>'):T.index('<main')]; TAIL=T[T.index('</main>')+7:]
STYLES='\n'.join(re.findall(r'<style>.*?</style>',T[:T.index('</head>')],re.S))
ORG=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',T,re.S)[1])['@graph'][0]
absu=lambda h: re.sub(r'(href|src|value)="(?!https?:|/|#|mailto:|tel:|data:|")([^"]*)"',lambda m:f'{m[1]}="/{"" if m[2]=="./" else m[2]}"',h)
def page(path,title,desc,crumbs,body,extra=None,scripts='<script src="/bis-page.js?v=2"></script>\n',cls=''):
    url=SITE+path
    g=[ORG,{"@type":"WebPage","@id":url+"#webpage","url":url,"name":title,"description":desc,"inLanguage":"en","dateModified":ISO,"isPartOf":{"@id":SITE+"#website"},"publisher":{"@id":SITE+"#org"},"breadcrumb":{"@id":url+"#breadcrumb"}},
       {"@type":"BreadcrumbList","@id":url+"#breadcrumb","itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"item":SITE+u} for i,(n,u) in enumerate([('Home','')]+crumbs)]}]+(extra or [])
    hd=absu(HEADER).replace('/customs-late-charges-calculator.html','/'+path)
    tl=re.sub(r'<script src="customs-late\.js[^>]*></script>\s*',scripts,TAIL)
    tl=re.sub(r'<script src="yam-brand\.js[^>]*></script>\s*','',tl); tl=absu(tl)
    strip='<div class="test"><div class="w"><b>Test version.</b> This page is being checked and is not on the live website yet. Do not rely on it for a shipment.</div></div>\n' if TEST else ''
    h=f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} | YAM Logistics</title>
<meta name="description" content="{e(desc)}">
{'<meta name="robots" content="noindex,nofollow">' if TEST else ''}
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="en" href="{url}">
<link rel="alternate" hreflang="x-default" href="{url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="YAM Logistics"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}">
<meta name="theme-color" content="#0A6CC2">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..900&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
{STYLES}
<link rel="stylesheet" href="/bis.css?v=2">
<script type="application/ld+json">{json.dumps({"@context":"https://schema.org","@graph":g},ensure_ascii=False).replace('</','<\\/')}</script>
{hd}<main id="app"{f' class="{cls}"' if cls else ''}><div class="bz">
{strip}{body}
</div></main>{tl}'''
    os.makedirs(os.path.dirname(R+path) or R,exist_ok=True); open(R+path+'.html','w').write(h); PATHS.append(path)
PATHS=[]
DU=lambda x: f' data-until="{x["to"]}"' if x.get('to') else ''
def cls(p):
    s=p['st']; f=day(p['fr']); u=day(p['un'])
    if s=='rescinded': return 'free','Order withdrawn'
    if p.get('peso'): return 'need','PESO approval needed'
    if s=='court': return 'court','Court case: treat as needed'
    if s=='upcoming' and NOW<f: return 'from','Needed from '+p['fr']
    if s=='suspended' and NOW<=u: return 'pause','Paused up to '+p['un']
    if s=='deferred' and not f: return 'pause','Put off until further orders'
    if s=='deferred' and NOW<f: return 'pause','Not needed until '+p['fr']
    return 'need',('Needed' if O[p['o']]['sc']!='other' else 'Approval needed')
RK={'need':0,'court':1,'from':2,'pause':3,'free':4}
def turn(p):
    """what the status becomes once a printed date passes, so a page never shows an old answer (bis-page.js applies it)"""
    k=cls(p)[0]
    if p.get('peso') or k not in('from','pause') or not (p['fr'] if k=='from' or p['st']=='deferred' else p['un']): return ''
    if k=='from' or p['st']=='deferred': return f' data-from="{p["fr"]}" data-new="Needed since {p["fr"]}"'
    return f' data-after="{p["un"]}" data-new="Pause ended on {p["un"]}: treat BIS as needed"'
st=lambda p:(lambda c:f'<span class="st {c[0]}"{turn(p)}>{e(c[1])}</span>')(cls(p))
SHORT=lambda o: re.sub(r'\s+',' ',re.sub(r'\s*\((Quality Control|Omnibus Technical Regulation|Requirement of Compulsory Registration|Regulation[^)]*)\)\s*|,?\s*(Second )?Order,? ?(\d{4})?|Quality Control Order|Quality Control|,? \d{4}$|^Bureau of Indian Standards ',' ',o['t'])).strip(' ,-')
DISC=f'''<section class="band disc"><div class="w"><h2 id="disclaimer">Important: guidance only</h2>
<p>These pages give general guidance, free of charge. They are prepared by YAM Logistics from gazette notifications and from BIS and ministry pages, and are not an official ruling. They are not made or endorsed by BIS, any ministry or Indian Customs.</p>
<p>BIS applies to the product described in an order and its Indian Standard. An HSN code only helps to find the order. Where an order prints no codes, the match is our own reading and is marked so. Orders can change on the day they are published, and customs at the port takes the final decision.</p>
<p>Do not order, ship or refuse goods on this result alone. Confirm with BIS, the ministry that issued the order or your customs broker first. YAM Logistics accepts no liability for loss, delay, penalty or cost arising from use of these pages.</p></div></section>'''
CTA=f'<section class="cta"><div class="w"><b>Not sure if your goods are covered? Ask a licensed customs broker before you order.</b><a class="btn" href="{WA}">WhatsApp our customs team</a></div></section>'
KN={'export':'Export goods','shipped_before':'Already shipped','po_before':'Already ordered','old_stock':'Old stock','rnd':'R&D','oem_input':'Input or part','msme_micro':'Micro maker','msme_small':'Small maker','quantity':'Size or quantity','purpose':'By purpose','other':'Other relief'}
SCH={'I':'ISI mark licence (Scheme I)','II':'Registration (Scheme II)','X':'Machinery licence (Scheme X)','other':'Not a BIS licence'}
def low(l,n=1):  # label inside a sentence: keep PESO, AERB; several goods under a withdrawn order
    if l=='Order withdrawn' and n>1: return 'withdrawn'
    return l if l[:2].isupper() else l[0].lower()+l[1:]
cnt=lambda n: f'{n} product'+('' if n==1 else 's')
GR=[('C','Electrical goods and appliances'),('E','Electronics, batteries and solar'),('A','Steel and other metals'),('B','Aluminium, copper, hardware and fasteners'),('D','Toys, footwear, furniture, tyres, helmets'),('K','Glass, wood, cement and gas items'),('F','Chemicals, textiles, food and feed'),('M','Machinery (order withdrawn in January 2026)')]
PO=collections.OrderedDict()
for p in P: PO.setdefault(p['o'],[]).append(p)
CHP=collections.OrderedDict()
for p in P:
    for h in p['h']: CHP.setdefault(h[0][:2],{}).setdefault(h[0][:4],collections.OrderedDict()).setdefault(p['id'],[]).append(h[0])
PI={p['id']:p for p in P}
code=lambda c:f'<a class="c" href="/bis-checker?hsn={c}">{fmt(c)}</a>'
# ---------- order pages
LIV=lambda o:sorted({cls(p)[0] for p in PO[o['id']]},key=RK.get)
for oid,ps in PO.items():
    o=O[oid]; sh=SHORT(o); ks=LIV(o); lead=min(ps,key=lambda p:RK[cls(p)[0]]); k,lab=cls(lead); mixed=len({cls(p)[1] for p in ps})>1
    one=len(ps)==1; nm=ps[0]['n'] if one else sh
    head={'need':'BIS is needed','court':'Treat BIS as needed','from':lab,'pause':lab,'free':'BIS is not needed now'}[k] if not mixed else 'It depends on the product'
    if lead.get('peso'): head='Government approval is needed'
    if o['sc']=='other' and k=='need' and not lead.get('peso'): head='Approval is needed'
    title=f'{nm}: BIS Rules, HSN Codes and Exemptions'; title=title if len(title)<78 else f'{nm[:50].rsplit(" ",1)[0]}: BIS Rules and HSN Codes'
    desc=f'{head} for {nm[0].lower()+nm[1:] if not nm[:2].isupper() else nm}. HSN codes, Indian Standard, dates, exemptions and the gazette order {o["so"]}, checked on {UPD}.'
    ex={s:[x for x in o['ex'] if x['s']==s] for s in('open','note','maker','stock','export','closed')}
    li=lambda a,no='':'<ul>'+''.join(f'<li{no}{DU(x)}><b>{e(KN.get(x["k"],"Relief"))}:</b> {e(x["t"])}{" <small>("+e(x["r"])+")</small>" if x["r"] else ""}</li>' for x in a)+'</ul>'
    b=f'''<section class="hero"><div class="w"><p class="crumb"><a href="/bis-checker">BIS checker</a> · <a href="/bis-hsn-code-list">BIS HSN code list</a></p><h1>{e(nm)}: <span{turn(lead) if not mixed else ''}>{e(head[0].lower()+head[1:]) if not head.startswith('BIS') else e(head)}</span></h1>
<p class="sub">{e(o['nt'] or lead['nt'])}</p><a class="btn go" href="/bis-checker?{'hsn='+ps[0]['h'][0][0]+'&amp;p='+ps[0]['id'] if one else 'q='+e(sh.replace(' ','%20').replace('&','%26'))}">Check your arrival date</a></div></section>
<section class="band"><div class="w"><h2>{'The product' if one else f'{len(ps)} products under this order'}</h2><p class="lead">Status on {UPD}. Tap a code to see the full answer for the day your goods land.</p>
<table class="stack"><thead><tr><th style="width:30%">Product</th><th style="width:18%">Indian Standard</th><th style="width:18%">BIS</th><th>HSN codes</th></tr></thead><tbody>'''+''.join(f'<tr><td>{e(p["n"])}</td><td>{e(p["is"])}</td><td>{st(p)}{"<br><small class=muted>since "+p["fr"]+"</small>" if cls(p)[0]=="need" and p["fr"] else ""}</td><td>{"".join(code(h[0]) for h in p["h"][:40])}{" and "+str(len(p["h"])-40)+" more" if len(p["h"])>40 else ""}</td></tr>' for p in sorted(ps,key=lambda p:RK[cls(p)[0]]))+f'''</tbody></table>
<p class="muted" style="margin-top:14px">{'The order prints its own HSN codes.' if all(h[2]=='o' for p in ps for h in p['h']) else 'The order prints no HSN codes, or not all of them. The rest come from official lists or from our own reading of the tariff, so check yours with your broker.'}</p></div></section>
<section class="band blu"><div class="w"><h2>Can you import it without BIS?</h2><div class="sec">'''
    if k=='free': b+='<p>There is nothing to claim: the order is withdrawn. Keep the withdrawal order in your file in case the port asks.</p>'
    else:
        b+=li(ex['open']) if ex['open'] else '<p>We found no relief in this order that is open to an ordinary importer today.</p>'
        if o['sc']!='other': b+=f'<p style="margin-top:14px"><b>Exporters:</b> '+('inputs under an endorsed Advance Authorisation or for an export oriented unit can come in without BIS when the goods made from them are physically exported.' if o['aa'] else 'there is no Advance Authorisation or EOU relief, because this ministry is not on the trade policy’s list (Appendix 2Y).')+' SEZ units may import without BIS for authorised work inside the zone.</p>'
        if ex['note']: b+=f'<div style="margin-top:14px">{li(ex["note"])}</div>'
        q=ex['maker']+ex['stock']+ex['export']
        if q: b+=f'<details><summary>Relief that does not help a normal import ({len(q)})</summary><div>{li(q," class=no")}</div></details>'
        if ex['closed']: b+=f'<details><summary>Relief that has ended ({len(ex["closed"])})</summary><div>{li(ex["closed"]," class=no")}</div></details>'
    b+=f'''</div></div></section>
<section class="band"><div class="w"><h2>The order and its history</h2><div class="sec"><p>{link(o['u'],o['t'])}<br>{e(o['m'])}, {e(o['so'])}{' of '+o['d'] if o['d'] else ''}. {e(SCH.get(o['sc'],''))}.</p>{'<p style="margin-top:12px">'+e(o['ch'])+'</p>' if o['ch'] else ''}
{'<div class="tl" style="margin-top:14px">'+''.join(f'<b>{e(a["d"])}</b><span>{link(a["u"],a["so"] or "Change")}: {e(a["e"])}</span>' for a in o['am'])+'</div>' if o['am'] else ''}</div></div></section>'''
    qa=[(f'Is BIS needed to import {nm[0].lower()+nm[1:] if not nm[:2].isupper() else nm}?',(f'{head}. ' if not mixed else 'It depends on the product: '+', '.join(f'{sum(1 for p in ps if cls(p)[1]==l)} {low(l)}' for l in dict.fromkeys(cls(p)[1] for p in sorted(ps,key=lambda p:RK[cls(p)[0]])))+'. ')+f'Status on {UPD}, under {o["so"]}.')]
    if k in('need','court') and o['sc']=='I': qa.append(('Who has to hold the BIS licence?','The factory that makes the goods, not the importer. A foreign factory applies to BIS under the scheme for foreign manufacturers. Ask for its licence number (CM/L) and check it on the BIS Care app before you pay.'))
    if k!='free' and one: qa.append((f'How do I know my goods are covered?',f'{ps[0]["q"]} If yes, this order applies.'+(' Not covered: '+'; '.join(ps[0]['x'])+'.' if ps[0]['x'] else '')))
    b+='<section class="band yel"><div class="w"><h2>Questions importers ask</h2><div style="margin-top:22px">'+''.join(f'<details open><summary>{e(q)}</summary><div>{e(a)}</div></details>' for q,a in qa)+f'</div><p style="margin-top:26px"><a href="/bis-checker">Check any HSN code</a> · <a href="/bis-hsn-code-list">All BIS orders and HSN chapters</a> · <a href="/customs-duty-calculator">Import duty calculator</a> · <a href="/trade-notifications?q=BIS">BIS notices</a></p></div></section>'+CTA+DISC
    page('bis/'+SL[oid],title,desc,[('BIS checker','bis-checker'),('BIS HSN code list','bis-hsn-code-list'),(nm,'bis/'+SL[oid])],b,[{"@type":"FAQPage","@id":SITE+'bis/'+SL[oid]+'#faq',"mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in qa]}])
# ---------- chapter pages
CHS=sorted(CHP)
for c in CHS:
    hs=CHP[c]; cn=HS['c'].get(c,''); ids={i for h in hs.values() for i in h}; n=len(ids); need=sum(1 for i in ids if cls(PI[i])[0] in('need','court')); 
    title=f'BIS for HSN Chapter {c}: {cn}'; title=title if len(title)<72 else title[:68].rsplit(' ',1)[0]
    desc=f'Which goods of HSN chapter {c} ({cn[:70]}) need BIS in India: {n} listed products, {need} needing it now, with HSN codes, Indian Standards and dates. Checked on {UPD}.'
    i=CHS.index(c); pn=''.join(f'<a class="btn" href="/bis/chapter-{x}">Chapter {x}</a>' for x in CHS[max(0,i-1):i]+CHS[i+1:i+2])
    b=f'''<section class="hero"><div class="w"><p class="crumb"><a href="/bis-checker">BIS checker</a> · <a href="/bis-hsn-code-list">BIS HSN code list</a></p><h1>HSN chapter {c}: <span>which goods need BIS</span></h1><p class="sub">{e(cn)}. {n} listed product{'s' if n>1 else ''} can fall in this chapter, and {need} of them need{'s' if need==1 else ''} BIS or another approval today.</p><a class="btn go" href="/bis-checker">Check one HSN code</a></div></section>
<section class="band"><div class="w"><h2>By heading</h2><p class="lead">Status on {UPD}. An order covers the product it describes, not every item on the code. A code that is missing here has no order that we know of, which is not the same as an exemption.</p>'''
    for h4 in sorted(hs):
        its=sorted(hs[h4].items(),key=lambda x:(RK[cls(PI[x[0]])[0]],PI[x[0]]['n']))
        b+=f'<h3 class="hd4" id="h{h4}">{h4}: {e(HS["h"].get(h4,""))[:160]}</h3><table class="stack"><thead><tr><th style="width:34%">Product</th><th style="width:18%">Indian Standard</th><th style="width:20%">BIS</th><th>HSN codes</th></tr></thead><tbody>'+''.join(f'<tr><td><a href="/bis/{SL[PI[i]["o"]]}">{e(PI[i]["n"])}</a></td><td>{e(PI[i]["is"])}</td><td>{st(PI[i])}</td><td>{"".join(code(x) for x in cs)}</td></tr>' for i,cs in its)+'</tbody></table>'
    b+=f'<div class="acts">{pn}<a class="btn" href="/bis-hsn-code-list">All chapters</a></div></div></section>'+CTA+DISC
    page('bis/chapter-'+c,title,desc,[('BIS checker','bis-checker'),('BIS HSN code list','bis-hsn-code-list'),('Chapter '+c,'bis/chapter-'+c)],b)
# ---------- calendar
cal=collections.OrderedDict()
for p in P:
    if p['st']=='upcoming': d,w,k=p['fr'],'BIS starts','need'
    elif p['st']=='suspended': d,w,k=p['un'],'Pause ends','pause'
    elif p['st']=='deferred' and p['un']: d,w,k=p['un'],'Relief ends','pause'
    else: continue
    cal.setdefault((d,w,k),[]).append(p)
rows=[(d,w,k,', '.join(f'<a href="/bis/{SL[p["o"]]}">{e(p["n"])}</a>' for p in v[:5])+(f' and {len(v)-5} more' if len(v)>5 else '')) for (d,w,k),v in cal.items()]+[tuple(x) for x in C['calendar_extra']]
CAL='<div class="cal">'+''.join(f'<div class="{k}" data-until="{d}"><time>{d}</time><span>{t}</span><i><span class="dot"></span>{w}</i></div>' for d,w,k,t in sorted(rows,key=lambda r:day(r[0])))+'</div>'
# ---------- list page
gl=collections.OrderedDict((g,[]) for g,_ in GR)
for oid,ps in PO.items(): gl[ps[0]['g']].append((oid,ps))
def summ(ps):
    c=collections.Counter(cls(p)[1] for p in ps); return '; '.join((f'{n} ' if len(ps)>1 else '')+(low(l,n) if len(ps)>1 else l) for l,n in sorted(c.items(),key=lambda x:-x[1])[:3])
b=f'''<section class="hero"><div class="w"><p class="crumb"><a href="/bis-checker">BIS checker</a></p><h1>BIS HSN code list: <span>every order, every chapter</span></h1><p class="sub">{len(P)} products under {NB} BIS orders, matched to the 8 digit HSN codes of the Indian customs tariff and checked on {UPD}. Orders that were withdrawn are kept here too, and marked.</p><a class="btn go" href="/bis-checker">Check one HSN code</a></div></section>
<section class="band"><div class="w"><h2>By HSN chapter</h2><p class="lead">Open a chapter to see its goods heading by heading.</p><ul class="cols">'''+''.join(f'<li><a href="/bis/chapter-{c}">Chapter {c}: {e(HS["c"].get(c,""))[:90]}</a><small>{cnt(len({i for h in CHP[c].values() for i in h}))}</small></li>' for c in CHS)+'</ul></div></section>'
b+='<section class="band blu" id="orders"><div class="w"><h2>By order</h2><p class="lead">Each page has the products, codes, dates, exemptions and the official text.</p>'
for g,n in GR: b+=f'<h3 class="hd4" id="{g.lower()}">{e(n)}</h3><ul class="cols">'+''.join(f'<li><a href="/bis/{SL[i]}">{e(SHORT(O[i]))}</a><small>{e(summ(ps))}</small></li>' for i,ps in sorted(gl[g],key=lambda x:SHORT(O[x[0]]).lower()))+'</ul>'
b+=f'</div></section><section class="band yel"><div class="w"><h2>What changes next</h2><p class="lead">Dates already printed in an order, or on which a pause runs out.</p>{CAL}</div></section>'+CTA+DISC
page('bis-hsn-code-list','BIS HSN Code List: Products That Need BIS Certification in India',f'BIS list by HSN code: {len(P)} products under {NB} orders, chapter by chapter, with Indian Standards, start dates, paused and withdrawn orders. Checked on {UPD}.',[('BIS checker','bis-checker'),('BIS HSN code list','bis-hsn-code-list')],b)
# ---------- the checker
ex=''.join(f'<button type="button" data-q="{q}">{e(n)}</button>' for n,q in C['examples'])
faq=C['faq']
b=f'''<div id="bz-root"><section class="hero"><div class="w">
<h1>Does your import need BIS? <span>Check by HSN.</span></h1>
<p class="sub">Type the HSN code or the product. See if BIS is needed on the day your goods land, which order says so, what is exempt and which papers to hold.</p>
<form id="bz-f"><div><label for="bz-q">HSN code or product</label><input id="bz-q" autocomplete="off" enterkeyhint="search" placeholder="8471 30 10 or laptop"></div>
<div><label for="bz-d">Goods land on <span id="bz-dl"></span></label><input id="bz-d" type="date"></div>
<div><label for="bz-t">Who is importing</label><select id="bz-t"><option value="any">Trader or company in India</option><option value="aa">Advance Authorisation or EOU</option><option value="sez">SEZ unit or developer</option><option value="rnd">Manufacturer, for R&amp;D samples</option></select></div>
<button class="go" type="submit">Check BIS</button></form>
<div class="ex"><span>Try:</span>{ex}</div></div></section>
<div class="w"><p class="guide"><b>For guidance.</b> {len(P)} products under {NB} BIS orders, last checked on {UPD}. The order and the Indian Standard decide, not the code alone. <a href="#disclaimer">Read the full note</a>.</p></div>
<section id="bz-out" class="w" aria-live="polite"><h2>What the answer can be</h2><div class="legend">'''+''.join(f'<div class="{k}"><b>{e(t)}</b>{e(x)}</div>' for k,t,x in C['legend'])+f'''</div></section>
<section id="bz-sheet" class="sheet none"><h2>BIS check</h2><p>Look up an HSN code or a product first, then print.</p></section></div>
<section class="band yel"><div class="w"><h2>What changes next</h2><p class="lead">Dates already printed in an order, or on which a pause runs out. Check them against the day your goods land.</p>{CAL}</div></section>
<section class="band"><div class="w"><h2>Browse by goods</h2><p class="lead">Every product on the BIS lists, with its order, standard, HSN codes and status. Or open the <a href="/bis-hsn-code-list">full BIS HSN code list</a>, chapter by chapter.</p><div class="br">'''+''.join(f'<a href="/bis-hsn-code-list#{g.lower()}" data-g="{g}" data-n="{e(n)}">{e(n)}<small>{sum(1 for p in P if p["g"]==g)} products</small></a>' for g,n in GR)+f'''</div></div></section>
<section class="band blu"><div class="w"><h2>Who can import without BIS</h2><p class="lead">There is no general exemption list. Relief exists only where an order, an amendment or the trade policy says so.</p><table class="stack"><thead><tr><th style="width:22%">Relief</th><th style="width:33%">Who can use it</th><th>What it takes</th></tr></thead><tbody>'''+''.join('<tr>'+''.join(f'<td>{e(x)}</td>' for x in r)+'</tr>' for r in C['relief'])+'''</tbody></table></div></section>
<section class="band"><div class="w"><h2>How a foreign factory gets BIS</h2><p class="lead">The licence belongs to the factory. An importer cannot hold it, but can check it before paying.</p><div class="how">'''+''.join(f'<div><b>{e(t)}</b><p>{e(x)}</p></div>' for t,x in C['how'])+'''</div></div></section>
<section class="band yel"><div class="w"><h2>Questions importers ask</h2><div style="margin-top:24px">'''+''.join(f'<details><summary>{e(x["q"])}</summary><div>{e(x["a"])} <small class="muted">{link(x["url"],x["ref"])}</small></div></details>' for x in faq)+'''</div></div></section>
<section class="band"><div class="w"><h2>Next steps for your shipment</h2><div class="br" style="margin-top:24px">'''+''.join(f'<a href="{u}">{e(t)}<small>{e(x)}</small></a>' for t,u,x in C['next'])+'</div></div></section>'+CTA+DISC
page('bis-checker','BIS Checker by HSN Code: Is BIS Required for Your Import?',f'Free BIS check for imports into India. Type an HSN code or product to see if BIS is needed on your arrival date, with the order, Indian Standard, exemptions and papers. {len(P)} products, checked on {UPD}.',[('Free tools','free-tools'),('BIS checker','bis-checker')],b,
 [{"@type":"WebApplication","@id":SITE+"bis-checker#app","name":"BIS Checker by HSN Code","url":SITE+"bis-checker","applicationCategory":"BusinessApplication","operatingSystem":"Any","offers":{"@type":"Offer","price":"0","priceCurrency":"INR"},"publisher":{"@id":SITE+"#org"},"description":"Shows whether BIS certification is needed for goods landing in India on a given day, by HSN code or product, with the order, exemptions and papers."},
  {"@type":"FAQPage","@id":SITE+"bis-checker#faq","mainEntity":[{"@type":"Question","name":x['q'],"acceptedAnswer":{"@type":"Answer","text":x['a']}} for x in faq]}],
 scripts='<script src="/bis-rules.js?v=2"></script>\n<script src="/bis-check.js?v=2"></script>\n<script src="/bis-page.js?v=2"></script>\n',cls='bz-tool')
# ---------- sitemap: BIS lines only
sm=open(R+'sitemap.xml').read(); sm=re.sub(r'<url><loc>https://www\.yamlogistics\.com/bis[-/][^<]*</loc>.*?</url>\n?','',sm)
sm=sm.replace('</urlset>',''.join(f'<url><loc>{SITE}{p}</loc><lastmod>{ISO}</lastmod></url>\n' for p in sorted(PATHS,key=lambda x:(x.count('/'),x)))+'</urlset>'); open(R+'sitemap.xml','w').write(sm)
print(len(PATHS),'pages; test' if TEST else 'pages; live')
