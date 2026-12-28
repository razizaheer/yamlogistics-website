#!/usr/bin/env python3
"""Ranking round 8 (weekly run 28 Dec 2026). icegate-status-guide: 1,952 impressions at 10.4 (20-26 Dec), stuck at the
bottom of page 1. Searches it appears for without clicks: "shipping bill status" (389 impr at 9.4), "icegate public enquiry"
(166 at 10.2), "public enquiry 2.0" (90 at 7.7), "egm status" (45 at 10.1), "icegate shipping bill status" (45 at 10.8).
Rival pages walk through the shipping bill enquiry result tab by tab. New section: the shipping bill result tab by tab, the
export stages in order, the two other no-login shipping bill checks (SB in RBI-EDPMS, DGFT); 3 FAQs; title and description
name Public Enquiry 2.0, EGM and EDPMS. Tab and tile names are hedged as seen in December 2026; IGST codes match the page's
existing text. Idempotent: marker blocks <!--seo-r8--> / <!--seo-r8f-->. Helpers come from round4.py / round6.py."""
import json, re, os, importlib.util
R = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'
spec = importlib.util.spec_from_file_location('r4', R + 'tools/seo/round4.py'); r4 = importlib.util.module_from_spec(spec); spec.loader.exec_module(r4)
E = r4.E; p = r4.p; h3 = r4.h3; ul = r4.ul; table = r4.table; A = r4.A

def section(kicker, title, inner):
    return r4.section(kicker, title, inner).replace('<!--seo-r4-->', '<!--seo-r8-->').replace('<!--/seo-r4-->', '<!--/seo-r8-->')
def ol(items): return '<ol style="%s">%s</ol>' % (r4.UL, ''.join('<li style="margin-bottom: 8px">%s</li>' % i for i in items))

TABS = [
    ['Shipping Bill Details', 'IEC, customs broker, FOB value, packages, drawback and total claimed', 'Nothing comes back: check the location (an ICD bill uses the ICD&#39;s own code), the number and the date'],
    ['Current Status', 'The current queue, the LEO date, the EP copy print status and the drawback scroll number and date', 'No LEO date yet: assessment or examination is still open; ask your customs broker what is pending'],
    ['EGM Status', 'The EGM number and date, the container and seal, and any error message', 'An error means the carrier&#39;s manifest and the shipping bill disagree; the shipping line, airline or its agent corrects the EGM'],
    ['Gateway EGM Status', 'For a bill cleared at an inland depot, the manifest filed at the gateway port', 'Not available: the gateway EGM is not filed yet (IGST refund code SB006)'],
    ['Drawback Query Details', 'A query the drawback officer raised, whom it is pending with and the reply date', 'Your broker replies on ICEGATE; the drawback does not scroll until the query is answered'],
    ['IGST Invoice Details', 'GSTIN, invoice number and date, and IGST paid, as the shipping bill carries them', 'These must match the GST return; a mismatch shows as SB005'],
]
SEC = section('SHIPPING BILL STATUS', 'Shipping bill status on ICEGATE, tab by tab',
    p('The Shipping Bill check under Public Enquiries 2.0, Document Status, needs no login: select the location, enter the shipping bill number and date, and search. The answer comes in tabs. Read them in this order:') +
    table(['Tab', 'What to look at', 'If something is wrong'], TABS) +
    p('Tab names as they appeared in December 2026; ICEGATE renames tabs and menus from time to time. A manual, courier or postal shipping bill has its own entry in the Document Status menu.') +
    h3('The export stages, in order') +
    ol(['<b>Filed.</b> The shipping bill is on ICEGATE with a number and date.',
        '<b>Assessed or facilitated.</b> Customs accepts the declaration, or the risk system clears it without assessment.',
        '<b>Examination</b>, only if the goods are selected for checking at the port, CFS or ICD.',
        '<b>Let Export Order (LEO).</b> The goods may be loaded. The LEO date shows in the Current Status tab.',
        '<b>EGM filed.</b> After departure the carrier or its agent files the export general manifest; the EGM Status tab shows its number and date.',
        '<b>Drawback and IGST refund scroll.</b> Refunds are sent once the EGM matches the shipping bill. The <a href="icegate-status-guide#ig-root" style="%s">status lookup above</a> explains each IGST refund code.' % A,
        '<b>Realisation in EDPMS.</b> The shipping bill goes to RBI&#39;s export monitoring system, where the bank later reports the payment received.']) +
    h3('Two more no-login checks for a shipping bill') +
    ul(['<b>SB in RBI-EDPMS</b> (its own tile on Public Enquiries 2.0): the LEO date, the date the bill was sent to RBI and its status there, SUCCESS or an error code.',
        '<b>DGFT &rarr; DGFT Shipping Bill Status Enquiry</b>: whether customs has sent the bill to DGFT, which matters for export incentives, with the EGM date or an error code.']) +
    p('A printable copy of the shipping bill or bill of entry is not part of the public enquiry; ask your customs broker for the PDF. For the codes of the ports in the location list, see the <a href="port-airport-codes" style="%s">port code finder</a>.' % A))
FAQ = [
    ('What does the Current Status tab of a shipping bill show?', 'Where the shipping bill is now: the current queue, the Let Export Order (LEO) date, the EP copy print status and, once paid, the drawback scroll number and date. No LEO date means assessment or examination is still open.'),
    ('How do I check the EGM status of a shipping bill?', 'On ICEGATE open Public Enquiries 2.0, Document Status, Shipping Bill, and search with the location, shipping bill number and date. The EGM Status tab shows the EGM number and date and any error. For a bill cleared at an ICD, also look at the Gateway EGM Status tab.'),
    ('How do I check if my shipping bill has reached EDPMS?', 'Use the SB in RBI-EDPMS tile on Public Enquiries 2.0 with the same location, number and date. It shows the LEO date, the date the bill was sent to RBI and its status there: SUCCESS or an error code.'),
]
TITLE = 'ICEGATE Bill of Entry & Shipping Bill Status Check: Public Enquiry 2.0 Without Login, EGM, IGM | YAM Logistics'
DESC = 'How to check bill of entry and shipping bill status on ICEGATE: the no-login Public Enquiries 2.0 menu, the shipping bill result tab by tab (LEO, EGM status, drawback scroll), sea and air IGM, EDPMS and DGFT checks, and what each status means.'
FIX = [('and fill in the captcha.', 'and fill in the captcha if one is shown.'), ('and fill in the captcha. The result', 'and fill in the captcha if one is shown. The result')]
BEFORE = '>Good to know.</h2>'

def run(slug='icegate-status-guide'):
    f = R + slug + '.html'
    s = open(f, encoding='utf-8').read()
    for a, b in FIX: s = s.replace(a, b)
    T, D = E(TITLE), E(DESC)
    s = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % T, s, count=1)
    for pat in (r'(<meta name="description" content=")[^"]*', r'(<meta property="og:description" content=")[^"]*', r'(<meta name="twitter:description" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + D, s, count=1)
    for pat in (r'(<meta property="og:title" content=")[^"]*', r'(<meta name="twitter:title" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + T, s, count=1)
    s = re.sub(r'<!--seo-r8-->.*?<!--/seo-r8-->\n?', '', s, flags=re.S)
    s = re.sub(r'\n?<!--seo-r8f-->.*?<!--/seo-r8f-->', '', s, flags=re.S)
    h = s.find(BEFORE); w = s.rfind('<div style="background', 0, h)
    assert h > 0 and w > 0, slug
    s = s[:w] + SEC + s[w:]
    h = s.find(BEFORE) + len(BEFORE)
    s = s[:h] + '\n<!--seo-r8f-->' + ''.join(r4.DET % (q, a) for q, a in FAQ) + '<!--/seo-r8f-->' + s[h:]
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
    d = json.loads(m.group(2))
    for n in d['@graph']:
        if n.get('@type') == 'WebPage':
            n['name'] = TITLE.replace(' | YAM Logistics', ''); n['description'] = DESC
        if n.get('@type') == 'FAQPage':
            have = {q['name'] for q in n['mainEntity']}
            for q, a in FAQ:
                if q not in have:
                    n['mainEntity'].append({'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}})
    s = s[:m.start(2)] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[m.end(2):]
    open(f, 'w', encoding='utf-8').write(s)
    sm = R + 'sitemap.xml'; x = open(sm, encoding='utf-8').read()
    x = re.sub(r'(<loc>https://www\.yamlogistics\.com/%s</loc><lastmod>)[^<]*' % slug, r'\g<1>2026-12-28', x)
    open(sm, 'w', encoding='utf-8').write(x)
    print(slug, 'faq+', len(FAQ))

if __name__ == '__main__':
    run()
