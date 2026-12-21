#!/usr/bin/env python3
"""Ranking round 5 (weekly run 7 Dec 2026).
1. Port code pages: one page per main Indian customs location code (28 codes from round 4's list), e.g. /port-code-indel4,
   for searches such as "indel4 port code" (31), "inppg6 code" (17), "inblr port code" (57), "sahar cargo port code" (49),
   "kat port code" (41) where the list page sits deep. Each page: the code, station, UN/LOCODE, IATA, what the last character
   means, where the code is used, nearby codes, links to tracking / clearance pages, 3 FAQs, FAQ + breadcrumb schema.
   The codes in the round-4 table on port-airport-codes now link to these pages; the pages are added to sitemap.xml.
2. icegate-status-guide (slipped 8.7 to 23.0): what the no-login ICEGATE "Public Enquiries 2.0" menu shows (shipping bill,
   sea and air IGM, BE transmission to GSTN, BE in RBI-IDPMS, OGA acknowledgement, challan, DGFT), how to check a shipping
   bill without login, IGM and EGM, "current queue" on a status screen; 4 FAQs; title for "without login" / IGM / EGM searches.
   Menu names hedged ("as they appeared in early December 2026").
Idempotent: port pages are regenerated; the ICEGATE blocks use markers <!--seo-r5--> / <!--seo-r5f-->.
Base page for the port pages: customs-late-charges-calculator.html (same as tools/loadpages/lib.py)."""
import json, re, os, io, html, importlib.util
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..') + '/'
R = os.path.normpath(R) + '/'
SITE = 'https://www.yamlogistics.com/'
spec = importlib.util.spec_from_file_location('r4', R + 'tools/seo/round4.py'); r4 = importlib.util.module_from_spec(spec); spec.loader.exec_module(r4)
CODES = r4.CODES   # (station, customs code, UN/LOCODE, IATA, type)
e = lambda x: html.escape(str(x), quote=True)
def rd(f): return io.open(R + f, encoding='utf-8').read()
def wr(f, s): io.open(R + f, 'w', encoding='utf-8', newline='').write(s)

# ------------------------------------------------------------------ shared building blocks (same look as loadpages)
P = 'font-size:17px;line-height:1.65;color:#3D5873;margin:0 0 16px;max-width:860px'
A = 'color:#0A6CC2'
def p(t): return '<p style="%s">%s</p>' % (P, t)
def h2(kicker, t):
    return ('<div style="font-family:\'Geist Mono\',monospace;font-size:12px;letter-spacing:0.12em;color:#0A6CC2;margin-bottom:12px">%s</div>'
            '<h2 style="font-family:\'Archivo\',sans-serif;font-weight:900;font-stretch:110%%;font-size:clamp(26px,3vw,40px);line-height:1.08;letter-spacing:-0.02em;margin:0 0 20px">%s</h2>') % (e(kicker), e(t))
def h3(t): return '<h3 style="font-family:\'Archivo\',sans-serif;font-weight:800;font-size:20px;margin:26px 0 10px">%s</h3>' % e(t)
def ul(items): return '<ul style="%s;padding-left:22px">%s</ul>' % (P, ''.join('<li style="margin-bottom:8px">%s</li>' % i for i in items))
def ol(items): return '<ol style="%s;padding-left:22px">%s</ol>' % (P, ''.join('<li style="margin-bottom:8px">%s</li>' % i for i in items))
def table(head, rows):
    th = ''.join('<th style="text-align:left;padding:12px;font-family:\'Geist Mono\',monospace;font-size:12px;letter-spacing:0.04em;color:#17436B;background:#EAF4FD;vertical-align:bottom">%s</th>' % e(h) for h in head)
    tr = ''.join('<tr>' + ''.join('<td style="text-align:left;padding:11px 12px;border-top:1px solid #E1EDF7;font-size:15px;line-height:1.45;vertical-align:top;%s">%s</td>' % ('font-weight:600;color:#0B2A4A' if i == 0 else 'color:#3D5873', c) for i, c in enumerate(r)) + '</tr>' for r in rows)
    return ('<div style="overflow-x:auto;-webkit-overflow-scrolling:touch;background:#FFFFFF;border:1px solid #E1EDF7;border-radius:16px;max-width:980px">'
            '<table style="border-collapse:collapse;width:100%%"><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div><div style="height:22px"></div>') % (th, tr)
def cards(items):
    c = ''.join('<a href="%s" style="display:block;background:#FFFFFF;border:1px solid #E1EDF7;border-radius:16px;padding:16px 18px;text-decoration:none;color:#0B2A4A"><b style="font-family:\'Archivo\',sans-serif;font-size:17px;display:block;margin-bottom:4px">%s</b><span style="font-size:14.5px;line-height:1.5;color:#3D5873">%s</span></a>' % (h, e(t), e(d)) for h, t, d in items)
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;max-width:1100px;margin-bottom:8px">%s</div>' % c
def section(inner, bg='#F7FBFF'):
    return '<div style="background:%s"><div style="max-width:1400px;margin:0 auto;padding:48px 32px">%s</div></div>' % (bg, inner)
def note(t): return '<div style="background:#FFF9E8;border:1px solid #F3DE9B;border-radius:16px;padding:14px 18px;margin:0 0 22px;font-size:15px;line-height:1.55;color:#5B4708;max-width:980px">%s</div>' % t
D = '<details style="background:#FFFFFF;border-radius:16px;padding:16px 20px"><summary style="cursor:pointer;font-family:\'Archivo\',sans-serif;font-weight:700;font-size:17px">%s</summary><p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:#3D5873">%s</p></details>'

# ------------------------------------------------------------------ port code pages
BASE = 'customs-late-charges-calculator'
REGION = {  # customs code -> (city/area, region group)
 'INNSA1': ('Navi Mumbai', 'Mumbai'), 'INBOM1': ('Mumbai', 'Mumbai'), 'INBOM4': ('Mumbai', 'Mumbai'),
 'INMUN1': ('Mundra, Kutch', 'Gujarat'), 'INIXY1': ('Kandla, Kutch', 'Gujarat'), 'INAMD4': ('Ahmedabad', 'Gujarat'),
 'INMAA1': ('Chennai', 'Chennai'), 'INKAT1': ('Kattupalli, near Chennai', 'Chennai'), 'INENR1': ('Ennore, near Chennai', 'Chennai'), 'INMAA4': ('Chennai', 'Chennai'),
 'INCCU1': ('Kolkata', 'Kolkata'), 'INHAL1': ('Haldia', 'Kolkata'), 'INCCU4': ('Kolkata', 'Kolkata'),
 'INVTZ1': ('Visakhapatnam', 'South and east'), 'INCOK1': ('Kochi', 'South and east'), 'INNML1': ('Mangaluru', 'South and east'),
 'INCOK4': ('Kochi', 'South and east'), 'INBLR4': ('Bengaluru', 'South and east'), 'INHYD4': ('Hyderabad', 'South and east'),
 'INCJB4': ('Coimbatore', 'South and east'), 'INIGU6': ('Coimbatore', 'South and east'),
 'INDEL4': ('New Delhi', 'Delhi NCR'), 'INTKD6': ('New Delhi', 'Delhi NCR'), 'INPPG6': ('Delhi', 'Delhi NCR'),
 'INGHR6': ('Gurugram, Haryana', 'Delhi NCR'), 'INLON6': ('Ghaziabad, Uttar Pradesh', 'Delhi NCR'),
 'INJAI4': ('Jaipur', 'Rajasthan'), 'INJAI6': ('Jaipur', 'Rajasthan'),
}
LINKS = {  # existing pages on the site for the same station
 'INNSA1': [('tracking/nhava-sheva-jnpt-container-tracking', 'Nhava Sheva container tracking')],
 'INMUN1': [('tracking/mundra-container-tracking', 'Mundra container tracking')],
 'INIXY1': [('tracking/kandla-deendayal-container-tracking', 'Kandla container tracking')],
 'INMAA1': [('tracking/chennai-container-tracking', 'Chennai container tracking')],
 'INKAT1': [('tracking/kattupalli-container-tracking', 'Kattupalli container tracking')],
 'INENR1': [('tracking/ennore-kamarajar-container-tracking', 'Ennore container tracking')],
 'INCCU1': [('tracking/kolkata-container-tracking', 'Kolkata container tracking')],
 'INHAL1': [('tracking/haldia-container-tracking', 'Haldia container tracking')],
 'INVTZ1': [('tracking/visakhapatnam-container-tracking', 'Visakhapatnam container tracking')],
 'INCOK1': [('tracking/cochin-vallarpadam-container-tracking', 'Cochin container tracking')],
 'INNML1': [('tracking/new-mangalore-container-tracking', 'New Mangalore container tracking')],
 'INDEL4': [('air-cargo-clearance-delhi-igi', 'Air cargo clearance at Delhi IGI'), ('tracking/delhi-air-cargo-tracking', 'Delhi air cargo tracking')],
 'INBOM4': [('air-cargo-clearance-mumbai-sahar', 'Air cargo clearance at Mumbai Sahar'), ('tracking/mumbai-air-cargo-tracking', 'Mumbai air cargo tracking')],
 'INMAA4': [('air-cargo-clearance-chennai', 'Air cargo clearance at Chennai'), ('tracking/chennai-air-cargo-tracking', 'Chennai air cargo tracking')],
 'INBLR4': [('air-cargo-clearance-bengaluru', 'Air cargo clearance at Bengaluru'), ('tracking/bengaluru-air-cargo-tracking', 'Bengaluru air cargo tracking')],
 'INHYD4': [('air-cargo-clearance-hyderabad', 'Air cargo clearance at Hyderabad'), ('tracking/hyderabad-air-cargo-tracking', 'Hyderabad air cargo tracking')],
 'INAMD4': [('air-cargo-clearance-ahmedabad', 'Air cargo clearance at Ahmedabad'), ('tracking/ahmedabad-air-cargo-tracking', 'Ahmedabad air cargo tracking')],
 'INCCU4': [('tracking/kolkata-air-cargo-tracking', 'Kolkata air cargo tracking')],
 'INTKD6': [('tracking/icd-tughlakabad-container-tracking', 'ICD Tughlakabad container tracking'), ('customs-broker-in-delhi', 'Customs broker in Delhi')],
 'INPPG6': [('tracking/icd-patparganj-container-tracking', 'ICD Patparganj container tracking'), ('customs-broker-in-delhi', 'Customs broker in Delhi')],
 'INGHR6': [('tracking/icd-garhi-harsaru-container-tracking', 'ICD Garhi Harsaru container tracking'), ('customs-broker-in-delhi', 'Customs broker in Delhi')],
 'INLON6': [('tracking/icd-loni-container-tracking', 'ICD Loni container tracking'), ('customs-broker-in-delhi', 'Customs broker in Delhi')],
 'INJAI6': [('tracking/icd-jaipur-container-tracking', 'ICD Jaipur container tracking')],
}
ADDRESS = {
 'INDEL4': 'The customs station for INDEL4 is the New Customs House near IGI Airport, New Delhi, which handles air cargo at the Delhi airport cargo terminals.',
 'INBOM4': 'The customs station for INBOM4 is the air cargo complex at Sahar, Andheri East, Mumbai, next to Chhatrapati Shivaji Maharaj International Airport.',
}
# Round 7 (21 Dec 2026): the four port-code pages that Google indexed first got 2,387 impressions at 6-8 and no clicks; their
# searches ask for the port name, address and PIN code ("indel4 port address" 353, "innsa1 port name" 382, "inbom4 port name"
# 120 ...). ICEGATE location name as given in the ICEGATE 2.0 live-locations list (28 Dec 2022), read on patronaccounting.com
# on 21 Dec 2026: (name as written, short place for the title, PIN code).
ICEGATE = {
 'INNSA1': ('JNCH, NHAVA SHEVA, TAL:URAN, DIST-RAIGAD-400707', 'JNCH Nhava Sheva, Uran, Raigad', '400707'),
 'INDEL4': ('NEW CUSTOM HOUSE, IGI AIRPORT, NEW DELHI - 110037', 'New Custom House, IGI Airport, New Delhi', '110037'),
 'INBOM4': ('AIR CARGO COMPLEX, SAHAR, ANDHERI(E) MUMBAI 400099', 'Air Cargo Complex, Sahar, Andheri East, Mumbai', '400099'),
 'INTKD6': ('ICD TUGHLAKABAD, NEW DELHI 110020', 'ICD Tughlakabad, New Delhi', '110020'),
}
LAST = {'1': ('sea port', 'a sea port'), '4': ('air cargo complex', 'an air cargo complex at an airport'),
        '6': ('inland container depot (ICD)', 'an inland container depot, SEZ or similar inland customs station')}
def slug_of(code): return 'port-code-' + code.lower()

def short(name): return name.split(',')[0]

def port_page(n, code, loc, iata, typ):
    city, grp = REGION[code]
    last = code[-1]; lw, lwl = LAST[last]
    sl = slug_of(code)
    nm = short(name := n)
    T = '%s Port Code: %s – Indian Customs Location Code, UN/LOCODE %s%s' % (code, nm, loc, (' and IATA ' + iata) if iata != '–' else '')
    DESC = '%s is the Indian customs location code for %s, %s. UN/LOCODE %s%s. Where to use %s on bills of entry, shipping bills, GST returns and ICEGATE, what the final %s means, and nearby customs codes.' % (
        code, name, lwl, loc, ('; IATA airport code ' + iata) if iata != '–' else '', code, last)
    ig = ICEGATE.get(code)
    if ig:
        T = '%s Port Name & Address: %s %s (Port Code)' % (code, ig[1], ig[2])
        DESC = '%s port name on ICEGATE: %s. PIN code %s. %s is the Indian customs location code for %s, %s; UN/LOCODE %s%s. Where to use it on bills of entry, shipping bills and GST returns.' % (
            code, ig[0].title().replace('Jnch', 'JNCH').replace('Icd', 'ICD').replace('Igi', 'IGI').replace('(E)', '(East)'), ig[2], code, name, lwl, loc, ('; IATA ' + iata) if iata != '–' else '')
    intro = ('<b>%s</b> is the six-character Indian customs location code (port code) for <b>%s</b>, %s in %s. It goes in the port code field of bills of entry, shipping bills, '
             'GST returns and ICEGATE enquiries.') % (code, e(name), lwl, e(city))
    det = [['Customs location code (port code)', '<b>%s</b>' % code], ['Customs station', e(name)], ['Type', '%s (the final <b>%s</b>)' % (e(typ if typ != 'ICD' else 'Inland container depot (ICD)'), last)],
           ['UN/LOCODE', loc], ['IATA airport code', iata if iata != '–' else 'none (not an airport)'], ['City / area', e(city)]]
    if ig:
        det[2:2] = [['Port name and address on ICEGATE', '<b>%s</b>' % e(ig[0])], ['PIN code', '<b>%s</b>' % ig[2]]]
        intro += ' On ICEGATE the location is listed as <b>%s</b> (PIN code %s).' % (e(ig[0]), ig[2])
    uses = ['<b>Bill of entry</b> (imports) and <b>shipping bill</b> (exports) filed at this station: the port code is part of the document&#39;s identity, with its number and date.',
            '<b>ICEGATE enquiries</b>: the “location” you select when you look up a shipping bill, an IGM or a challan. See the <a href="icegate-status-guide" style="%s">ICEGATE status guide</a>.' % A,
            '<b>GST returns and export invoices</b>: exports are reported with the port code, shipping bill number and date, so the code must match the shipping bill.',
            '<b>Bank and RBI records</b>: export and import payment records (EDPMS / IDPMS) carry the port code of the shipping bill or bill of entry.']
    if last == '6':
        uses.append('Cargo moving between this ICD and a gateway port travels under transhipment or transit papers; the bill of entry or shipping bill is filed with the ICD&#39;s own code, not the port&#39;s.')
    if last == '1':
        uses.append('A container freight station (CFS) near the port usually files under the port&#39;s code, so a CFS at %s uses %s.' % (e(nm), code))
    same = [c for c in CODES if REGION[c[1]][1] == grp and c[1] != code]
    if len(same) < 3:
        same += [c for c in CODES if c[4] == typ and c[1] != code and c not in same][:4 - len(same)]
    near = cards([(slug_of(c[1]), '%s port code' % c[1], c[0]) for c in same])
    rel = LINKS.get(code, [])
    body = h2('PORT CODE ' + code, '%s: details of the customs code' % code) + table(['Item', 'Value'], det)
    if code in ADDRESS:
        body += p(ADDRESS[code])
    body += h3('What the code %s means' % code) + p(
        '<b>IN</b> is India. The middle letters <b>%s</b> come from the UN/LOCODE %s%s. The final <b>%s</b> marks %s; Indian customs uses 1 for sea ports, 4 for air cargo complexes, 6 for inland container depots and similar inland stations, and other characters for rail and land border stations.'
        % (code[2:5], loc, (', which here is also the IATA airport code ' + iata) if iata != '–' and iata == code[2:5] else '', last, lwl))
    body += h3('Where you use %s' % code) + '<ul style="%s;padding-left:22px">%s</ul>' % (P, ''.join('<li style="margin-bottom:8px">%s</li>' % u for u in uses))
    body += note('Codes are taken from published Indian port code lists (Masters India and ClearTax, checked on 30 Nov 2026) and the codes we file under. Customs occasionally adds or changes codes, so confirm the code for your station on ICEGATE or with your customs broker before filing.')
    if rel:
        body += h3('Shipping through %s' % nm) + cards([(h, t, 'Free page on yamlogistics.com') for h, t in rel])
    body += h3('Other customs port codes nearby') + near
    body += p('Need a code that is not here? Search any port, airport or inland depot in the <a href="port-airport-codes" style="%s">port and airport code finder</a>, which also lists the main Indian customs codes in one table.' % A)
    faq = [('What is the port code of %s?' % nm, 'The Indian customs location code for %s is %s. Its UN/LOCODE is %s%s.' % (name, code, loc, ('; its IATA airport code is ' + iata) if iata != '–' else '')),
           ('What does the %s at the end of %s mean?' % (last, code), 'It marks %s. Indian customs codes end in 1 for sea ports, 4 for air cargo complexes and 6 for inland container depots and similar inland stations.' % lwl),
           ('Is %s the same as the UN/LOCODE?' % code, 'No. The UN/LOCODE %s is the five-character United Nations code for the place. Indian customs adds a sixth character for the type of station, which gives %s. Bills of entry, shipping bills and GST returns use the six-character customs code.' % (loc, code))]
    if code in ADDRESS:
        faq.append(('What is the address of %s?' % code, ADDRESS[code]))
    if ig:
        faq.insert(0, ('What is the %s port name and address with PIN code?' % code,
                       'ICEGATE lists %s as %s. The PIN code is %s. Use the code %s, not the address, in the port code field of a bill of entry, shipping bill or GST return.' % (code, ig[0], ig[2], code)))
    return sl, T, DESC, '%s port code' % code, 'PORT CODE · INDIAN CUSTOMS · %s' % code, '%s port code.' % code, '%s.' % name, intro, section(body), faq

def build(slug, T, DESC, crumb, chip, h1a, h1b, intro, body, faq):
    s = rd(BASE + '.html')
    oT = re.search(r'<title>(.*?)</title>', s).group(1); oD = re.search(r'<meta name="description" content="(.*?)">', s).group(1)
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S); j = json.loads(m.group(2))
    g = []
    for n in j['@graph']:
        t = n['@type']
        if t in ('WebApplication', 'HowTo'): continue
        if t == 'WebPage':
            n['name'] = T; n['description'] = DESC; n.pop('mainEntity', None)
        if t == 'BreadcrumbList':
            n['itemListElement'][1]['name'] = 'Port & airport codes'; n['itemListElement'][1]['item'] = SITE + 'port-airport-codes'
            n['itemListElement'][2]['name'] = crumb
        if t == 'FAQPage': n['mainEntity'] = [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub(r'<[^>]+>', '', a)}} for q, a in faq]
        g.append(n)
    j['@graph'] = g
    s = s[:m.start(2)] + json.dumps(j, ensure_ascii=False, separators=(',', ':')) + s[m.end(2):]
    s = s.replace(oT, e(T + ' | YAM Logistics')).replace(oD, e(DESC))
    s = re.sub(r'(letter-spacing: 0\.08em; margin-bottom: 22px">)[^<]*(</div>)', lambda k: k.group(1) + e(chip) + k.group(2), s, count=1)
    s = re.sub(r'(<h1 [^>]*>).*?(</h1>)', lambda k: k.group(1) + e(h1a) + ' <span style="color: #0A6CC2">' + e(h1b) + '</span>' + k.group(2), s, count=1, flags=re.S)
    s = re.sub(r'(<p style="font-size: 20px;[^>]*>).*?(</p>)', lambda k: k.group(1) + intro + k.group(2), s, count=1, flags=re.S)
    a = s.index('<div style="background: #F7FBFF">'); b = s.index('<div style="background: #F2F8FD">')
    s = s[:a] + body + '\n' + s[b:]
    s = re.sub(r'<!--seo-r(\d+)-->.*?<!--/seo-r\1-->\n?', '', s, flags=re.S)   # base page blocks from rounds 4 and 6
    s = re.sub(r'\n?<!--seo-r(\d+)f-->.*?<!--/seo-r\1f-->', '', s, flags=re.S)
    a = s.index('<div style="display:grid;gap:10px;max-width:900px">'); b = s.index('</div>', s.rindex('</details>', a, s.index('<div style="background: #0A6CC2; color: #FFFFFF">')))
    s = s[:a] + '<div style="display:grid;gap:10px;max-width:900px">' + ''.join(D % (e(q), an) for q, an in faq) + s[b:]
    s = re.sub(r'(line-height: 1\.15; max-width: 640px">)[^<]*(</div>)', lambda k: k.group(1) + e('Clearing cargo through this station? Ask a licensed customs broker.') + k.group(2), s, count=1)
    s = s.replace('<script src="customs-late.js?v=1"></script>', '')
    s = s.replace(BASE, slug)
    low = s.lower()
    assert 'cl-root' not in s and 'customs-late' not in s and 'bill of entry late' not in low and 'late charges' not in low and 'late boe' not in low, 'leftover in ' + slug
    wr(slug + '.html', s)
    return slug

def link_table():
    """Codes in the round-4 table on port-airport-codes link to their pages."""
    f = 'port-airport-codes.html'; s = rd(f)
    for _, code, _, _, _ in CODES:
        s = s.replace('<b>%s</b></td>' % code, '<a href="%s" style="color: #0A6CC2"><b>%s</b></a></td>' % (slug_of(code), code))
    old = 'Search the finder above for any other port, airport or city in the world.'
    new = 'Each code links to its own page with the station details, nearby codes and where the code is used. Search the finder above for any other port, airport or city in the world.'
    if new not in s: s = s.replace(old, new)
    wr(f, s)

def sitemap(slugs, day='2026-12-07'):
    f = 'sitemap.xml'; s = rd(f)
    add = ''.join('<url><loc>%s%s</loc><lastmod>%s</lastmod></url>\n' % (SITE, sl, day) for sl in slugs if (SITE + sl + '<') not in s)
    if add:
        anchor = '<url><loc>%sport-airport-codes</loc>' % SITE
        i = s.find(anchor); i = s.find('\n', i) + 1 if i >= 0 else s.rfind('</urlset>')
        s = s[:i] + add + s[i:]
    for sl in ('port-airport-codes', 'icegate-status-guide'):
        s = re.sub(r'(<loc>%s%s</loc><lastmod>)[^<]*' % (re.escape(SITE), sl), lambda k: k.group(1) + day, s)
    for code in ICEGATE:   # round 7: name, address and PIN added on 21 Dec 2026
        s = re.sub(r'(<loc>%s%s</loc><lastmod>)[^<]*' % (re.escape(SITE), slug_of(code)), lambda k: k.group(1) + '2026-12-21', s)
    wr(f, s)

# ------------------------------------------------------------------ ICEGATE public enquiry
H2 = r4.H2; P4 = r4.P; TH = r4.TH; TD = r4.TD
def sec5(kicker, title, inner):
    return ('<!--seo-r5--><div style="background: #FFFFFF"><div style="max-width: 1100px; margin: 0 auto; padding: 72px 32px">'
            '<div style="font-family: \'Geist Mono\', monospace; font-size: 12px; letter-spacing: 0.12em; color: #0A6CC2; margin-bottom: 12px">%s</div>'
            '<h2 style="%s">%s</h2>%s</div></div><!--/seo-r5-->\n') % (kicker, H2, title, inner)
A4 = 'color: #0A6CC2'
PE = [
 ['Document Status → <b>Shipping Bill</b>', 'Export status of a shipping bill: Let Export Order (LEO) and EGM details', 'Location (port code), shipping bill number and date'],
 ['Document Status → <b>SAM/IGM Enquiry</b>', 'Whether the sea import manifest (IGM) lists your bill of lading, with the IGM number and line number', 'Location and master B/L number'],
 ['Document Status → <b>Air-IGM</b>', 'Whether the air import manifest lists your master air waybill', 'Location and master AWB number'],
 ['Document Status → <b>ICD BL Status</b>', 'Movement of a bill of lading booked through to an inland container depot', 'Location and B/L details'],
 ['Other Govt Agencies → <b>BE Ack Status</b> / <b>Release Order Status</b>', 'Whether an agency such as FSSAI or plant quarantine has acknowledged or released the bill of entry', 'Location, agency, bill of entry number and date'],
 ['<b>Status of BE Transmission to GSTN</b>', 'Whether the bill of entry has been sent to the GST network, which the importer needs for IGST input tax credit', 'Port code, bill of entry number and date'],
 ['<b>Status of BE in RBI-IDPMS</b>', 'Whether the bill of entry has reached the RBI import payment system your bank uses to match the payment', 'Bill of entry number, date and port code'],
 ['<b>Challan Enquiry</b>', 'Whether a duty challan has been paid', 'Challan number and the document number and date'],
 ['DGFT → <b>DGFT Shipping Bill Status</b>', 'Whether the shipping bill has reached DGFT, which export incentive claims depend on', 'Port code and shipping bill details'],
]
def tbl4(head, rows):
    return ('<div style="overflow-x: auto; max-width: 980px; margin: 0 0 18px"><table style="border-collapse: collapse; width: 100%%; min-width: 620px">'
            '<thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>') % (''.join('<th style="%s">%s</th>' % (TH, h) for h in head),
            ''.join('<tr>%s</tr>' % ''.join('<td style="%s">%s</td>' % (TD, c) for c in r) for r in rows))
def p4(t): return '<p style="%s">%s</p>' % (P4, t)
def h34(t): return '<h3 style="%s">%s</h3>' % (r4.H3, t)
def ol4(items): return '<ol style="%s">%s</ol>' % (r4.UL, ''.join('<li style="margin-bottom: 8px">%s</li>' % i for i in items))
ICE = sec5('ICEGATE PUBLIC ENQUIRY · NO LOGIN', 'ICEGATE enquiry without login: what you can check',
    p4('ICEGATE&#39;s public enquiry needs no registration: on icegate.gov.in open <b>Services → Enquiry → Public Enquiries 2.0</b>, pick the check and fill in the captcha. These are the checks on the public menu, with the names as they appeared in early December 2026 (ICEGATE changes its menus from time to time; if a name differs, look under Enquiry):') +
    tbl4(['Check', 'What it tells you', 'What you enter'], PE) +
    p4('The clearance status of a bill of entry (assessment, duty, examination, Out of Charge) is not on the public menu at the time of writing; it needs a login, or your customs broker can send you the screen. The GSTN and RBI-IDPMS checks are the nearest public checks for a bill of entry: they show that it exists and has moved on to GST or the bank, not that the goods are cleared.') +
    h34('How to check shipping bill status without login') +
    ol4(['On ICEGATE, open Services → Enquiry → Public Enquiries 2.0.', 'Choose Document Status, then Shipping Bill.',
         'Select the location: the six-character code of the customs station where the shipping bill was filed, for example <a href="port-code-innsa1" style="%s">INNSA1</a> for Nhava Sheva, <a href="port-code-indel4" style="%s">INDEL4</a> for Delhi air cargo or <a href="port-code-intkd6" style="%s">INTKD6</a> for ICD Tughlakabad.' % (A4, A4, A4),
         'Enter the shipping bill number and date exactly as filed, type the captcha and search.',
         'Read the result: the LEO date and the EGM details. To download the signed shipping bill, log in.']) +
    p4('<b>“No record found”</b> usually means the wrong location or date: for cargo stuffed at an ICD, the location is the ICD&#39;s code, not the gateway port&#39;s. The status words are explained in the lookup at the top of this page.') +
    h34('Sea IGM and air IGM: has my cargo been manifested?') +
    p4('Before a bill of entry can be filed against a shipment, the shipping line or airline (or its agent) files the import general manifest (IGM). <b>SAM/IGM Enquiry</b> with the location and the master bill of lading shows the IGM number, date and line number your broker needs for the bill of entry; <b>Air-IGM</b> does the same with the master air waybill. On a consolidated shipment use the master document, not the house B/L or house AWB. If nothing is found, the manifest has not been filed yet: ask the carrier or your forwarder.') +
    h34('EGM status on a shipping bill') +
    p4('The export general manifest (EGM) is filed by the shipping line, airline or their agent after the goods leave. It shows with the shipping bill result. Until the EGM is filed and matches the shipping bill, drawback, RoDTEP and the IGST refund do not move. An exporter cannot file it: ask your forwarder or the carrier&#39;s agent. Refund codes such as SB002 and SB006 point to EGM problems.') +
    h34('“Current queue” and history on a status screen') +
    p4('Where a status screen shows a current queue, it is the customs desk the document is waiting with now, for example an appraising or examination queue; the history lists the desks and dates it has passed through. A document that sits in one queue for long usually has a query or a pending action; your customs broker can see the query and reply. For the late filing charge if a bill of entry is filed after its due date, use the <a href="customs-late-charges-calculator" style="%s">late BOE filing charges calculator</a>.' % A4))
ICE_FAQ = [
 ('How can I check shipping bill status without login?', 'On ICEGATE open Services, Enquiry, Public Enquiries 2.0, then Document Status and Shipping Bill. Select the location (the port code where the shipping bill was filed), enter the shipping bill number and date, and fill in the captcha. The result shows the LEO and EGM details.'),
 ('What is ICEGATE Public Enquiries 2.0?', 'It is the no-login enquiry menu on ICEGATE. It covers shipping bill status, sea and air IGM, bill of entry transmission to GSTN, bill of entry status in RBI-IDPMS, agency acknowledgement and release orders, challan status and DGFT shipping bill status.'),
 ('How do I check sea IGM status on ICEGATE?', 'Use Public Enquiries 2.0, Document Status, SAM/IGM Enquiry. Select the location and enter the master bill of lading number. If the B/L is listed you get the IGM number, date and line number; if not, the shipping line or its agent has not filed the manifest yet.'),
 ('Who files the EGM and why does it matter?', 'The shipping line, airline or their agent files the export general manifest after departure. Drawback, RoDTEP and IGST refunds wait until the EGM is filed and matches the shipping bill.'),
]
OLD_A = 'At the time of writing, ICEGATE shows clearance status only after login. Ask your customs broker, who sees it in their filing system, or log in with the importer’s ICEGATE ID.'
NEW_A = 'Not the clearance status: at the time of writing, ICEGATE shows assessment, duty, examination and Out of Charge only after login, so ask your customs broker or log in with the importer’s ID. Without login, Public Enquiries 2.0 can show whether the bill of entry has been sent to GSTN, whether it is in RBI-IDPMS and, for agency cargo, the agency acknowledgement or release order.'
ICE_T = 'ICEGATE Bill of Entry & Shipping Bill Status: Public Enquiry Without Login, IGM, EGM | YAM Logistics'
ICE_D = 'How to check bill of entry and shipping bill status on ICEGATE: what the no-login Public Enquiries 2.0 menu shows (shipping bill, sea and air IGM, BE to GSTN, RBI-IDPMS, challan), what needs a login, and what each status means.'

def icegate():
    slug = 'icegate-status-guide'; f = R + slug + '.html'
    s = io.open(f, encoding='utf-8').read()
    T, Dd = r4.E(ICE_T), r4.E(ICE_D)
    s = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % T, s, count=1)
    for pat in (r'(<meta name="description" content=")[^"]*', r'(<meta property="og:description" content=")[^"]*', r'(<meta name="twitter:description" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + Dd, s, count=1)
    for pat in (r'(<meta property="og:title" content=")[^"]*', r'(<meta name="twitter:title" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + T, s, count=1)
    s = s.replace(OLD_A, NEW_A)
    s = re.sub(r'<!--seo-r5-->.*?<!--/seo-r5-->\n?', '', s, flags=re.S)
    s = re.sub(r'\n?<!--seo-r5f-->.*?<!--/seo-r5f-->', '', s, flags=re.S)
    h = s.find(r4.BEFORE); w = s.rfind('<div style="background', 0, h)
    assert h > 0 and w > 0
    s = s[:w] + ICE + s[w:]
    h = s.find(r4.BEFORE) + len(r4.BEFORE)
    s = s[:h] + '\n<!--seo-r5f-->' + ''.join(r4.DET % (q, a) for q, a in ICE_FAQ) + '<!--/seo-r5f-->' + s[h:]
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
    d = json.loads(m.group(2))
    for n in d['@graph']:
        if n.get('@type') == 'WebPage': n['name'] = ICE_T.replace(' | YAM Logistics', ''); n['description'] = ICE_D
        if n.get('@type') == 'FAQPage':
            have = {q['name'] for q in n['mainEntity']}
            for q, a in ICE_FAQ:
                if q not in have: n['mainEntity'].append({'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}})
    s = s[:m.start(2)] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[m.end(2):]
    io.open(f, 'w', encoding='utf-8', newline='').write(s)
    print(slug, 'faq+', len(ICE_FAQ))

if __name__ == '__main__':
    slugs = [build(*port_page(*c)) for c in CODES]
    link_table(); sitemap(slugs); icegate()
    print('port pages', len(slugs))
