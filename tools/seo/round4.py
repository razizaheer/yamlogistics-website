#!/usr/bin/env python3
"""Ranking round 4 (weekly run 30 Nov 2026). Three tool pages, wording taken from the searches they appear for in Search Console:
- customs-late-charges-calculator (slipped out of the top 3): "late BOE filing charges" table day by day, worked examples
  for the late filing charge (with the cap) and for interest on late duty, 3 FAQs, HowTo, title leads with late BOE filing charges.
- port-airport-codes (slipped to page 2 on code searches such as "nsa port code", "indel4 port address", "nhava sheva unlocode"):
  a list of the main Indian customs location codes (sea ports, air cargo, ICDs) with UN/LOCODE and IATA codes, what the last
  character means, 3 FAQs.
- bl-awb-draft ("draft awb" / "awb draft" around 4): title leads with Draft AWB; what goes in each part of an air waybill
  draft, rate class letters, HAWB vs MAWB draft, 2 FAQs.
Idempotent: marker blocks <!--seo-r4--> / <!--seo-r4f-->. English pages only; translations follow through tools/i18n.
Customs facts reuse the rules already quoted by customs-late.js (section 46(3) and 47(2) of the Customs Act, 1962;
Notifications 34/2021 and 35/2021-Customs (N.T.); Notification 33/2016-Customs (N.T.))."""
import json, re, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..') + '/'
SITE = 'https://www.yamlogistics.com/'
E = lambda s: s.replace('&', '&amp;')

H2 = "font-family: 'Archivo', sans-serif; font-weight: 900; font-stretch: 110%; font-size: clamp(30px, 3.4vw, 46px); line-height: 1.05; letter-spacing: -0.03em; margin: 0 0 22px"
H3 = "font-family: 'Archivo', sans-serif; font-weight: 800; font-size: 22px; margin: 26px 0 10px"
P = 'font-size: 16.5px; line-height: 1.7; color: #3D5873; margin: 0 0 14px; max-width: 860px'
UL = 'font-size: 16px; line-height: 1.7; color: #3D5873; padding-left: 22px; margin: 0 0 16px; max-width: 900px'
A = 'color: #0A6CC2'
TH = 'text-align: left; padding: 10px 12px; background: #0B2A4A; color: #FFFFFF; font-size: 14px'
TD = 'padding: 9px 12px; border-bottom: 1px solid #E3ECF5; font-size: 15px; color: #0B2A4A; vertical-align: top'

def section(kicker, title, inner, sid=''):
    return ('<!--seo-r4--><div style="background: #FFFFFF"><div style="max-width: 1100px; margin: 0 auto; padding: 72px 32px">'
            '<div style="font-family: \'Geist Mono\', monospace; font-size: 12px; letter-spacing: 0.12em; color: #0A6CC2; margin-bottom: 12px">%s</div>'
            '<h2%s style="%s">%s</h2>%s</div></div><!--/seo-r4-->\n') % (kicker, (' id="%s"' % sid) if sid else '', H2, title, inner)
def ul(items): return '<ul style="%s">%s</ul>' % (UL, ''.join('<li style="margin-bottom: 8px">%s</li>' % i for i in items))
def p(t): return '<p style="%s">%s</p>' % (P, t)
def h3(t): return '<h3 style="%s">%s</h3>' % (H3, t)
def table(head, rows, minw=560):
    return ('<div style="overflow-x: auto; max-width: 980px; margin: 0 0 18px"><table style="border-collapse: collapse; width: 100%%; min-width: %dpx">'
            '<thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>') % (minw,
        ''.join('<th style="%s">%s</th>' % (TH, h) for h in head),
        ''.join('<tr>%s</tr>' % ''.join('<td style="%s">%s</td>' % (TD, c) for c in r) for r in rows))
DET = ('<details style="background: #FFFFFF; border-radius: 16px; padding: 16px 20px; margin-bottom: 10px; max-width: 900px">'
       '<summary style="cursor: pointer; font-family: \'Archivo\', sans-serif; font-weight: 700; font-size: 17px">%s</summary>'
       '<p style="margin: 10px 0 0; font-size: 15px; line-height: 1.6; color: #3D5873">%s</p></details>')
inr = lambda n: '₹' + format(n, ',')

# ---------------------------------------------------------------- late BOE charges (same formula as customs-late.js)
def late(d): return 5000 * min(d, 3) + 10000 * max(0, d - 3)
late_rows = [[str(d) + (' day' if d == 1 else ' days'), inr(5000 if d <= 3 else 10000), '<b>%s</b>' % inr(late(d))] for d in (1, 2, 3, 4, 5, 7, 10, 15)]
int_ex = round(200000 * 0.15 * 10 / 365)
LATE = section('LATE BOE FILING CHARGES', 'Late BOE filing charges, day by day',
    p('The charge for filing a bill of entry late is ₹5,000 a day for the first three days of delay and ₹10,000 a day after that. This table shows the total before the cap:') +
    table(['Delay', 'Charge that day', 'Total charge'], late_rows, 300) +
    p('<b>The cap.</b> The total cannot be more than the duty payable on the bill of entry. Where no duty is payable, it cannot be more than ₹50,000.') +
    h3('Worked example: late bill of entry filing penalty') +
    p('A sea shipment arrives on a Tuesday, so the bill of entry was due by the end of Monday. It is filed on Friday: four days late. The charge is ₹5,000 × 3 + ₹10,000 × 1 = <b>%s</b>. If the duty payable on that bill of entry were only ₹18,000, the charge would stop at ₹18,000.' % inr(late(4))) +
    h3('Worked example: interest on late payment of customs duty') +
    p('Duty of ₹2,00,000 on a self-assessed bill of entry is paid 10 days after it fell due. Interest at 15%% a year: ₹2,00,000 × 15%% × 10 ÷ 365 = <b>%s</b>. The calculator above works out the due date for you, including the one-day window after an assessed bill is returned for payment.' % inr(int_ex)) +
    p('The late filing charge and the interest are separate: a bill of entry filed late and paid late can attract both. Demurrage and detention charged by the terminal, CFS or shipping line are on top and are not covered here. Sources: section 46(3) and section 47(2) of the Customs Act, 1962; Notifications 34/2021 and 35/2021-Customs (N.T.) and Circular 08/2021-Customs; Notification 33/2016-Customs (N.T.). The customs system works out the actual amount.') +
    p('To check a bill of entry once it is filed, see the <a href="icegate-status-guide" style="%s">ICEGATE bill of entry status guide</a>; for the duty itself, use the <a href="customs-duty-calculator" style="%s">import duty calculator</a>.' % (A, A)))
LATE_FAQ = [
    ('What are the late BOE filing charges for 4 days?', 'Rs 5,000 a day for the first three days and Rs 10,000 for the fourth day: Rs 25,000 in all, but never more than the duty payable on the bill of entry (Rs 50,000 at most where no duty is payable).'),
    ('Is the late filing charge the same as interest on customs duty?', 'No. The late filing charge is for presenting the bill of entry after the time allowed. Interest at 15% a year is for paying the duty after it falls due. One bill of entry can attract both.'),
    ('How is interest on late payment of customs duty calculated?', 'Duty amount × 15% × number of days late ÷ 365. For example, Rs 2,00,000 paid 10 days late carries about Rs 822 of interest.'),
]
LATE_STEPS = [('Enter the arrival date', 'Enter the date the vessel or aircraft arrived (or is expected) and the date the bill of entry was filed.'),
              ('Add the duty payable', 'Add the duty on the bill of entry so the cap is applied, or tick that no duty is payable.'),
              ('Read the charge and the rule', 'See the days of delay, the late filing charge and the rule it comes from.'),
              ('Work out interest on late duty', 'In the second calculator, enter the duty, the due date and the payment date to get interest at 15% a year.')]

# ---------------------------------------------------------------- Indian customs location codes
# Codes as given in published Indian port code lists (Masters India, ClearTax, read 30 Nov 2026) and our own filings.
CODES = [
    ('Nhava Sheva (JNPT), Maharashtra', 'INNSA1', 'INNSA', '–', 'Sea'), ('Mumbai Port, Maharashtra', 'INBOM1', 'INBOM', '–', 'Sea'),
    ('Mundra, Gujarat', 'INMUN1', 'INMUN', '–', 'Sea'), ('Kandla (Deendayal), Gujarat', 'INIXY1', 'INIXY', '–', 'Sea'),
    ('Chennai, Tamil Nadu', 'INMAA1', 'INMAA', '–', 'Sea'), ('Kattupalli, Tamil Nadu', 'INKAT1', 'INKAT', '–', 'Sea'),
    ('Ennore (Kamarajar), Tamil Nadu', 'INENR1', 'INENR', '–', 'Sea'), ('Kolkata, West Bengal', 'INCCU1', 'INCCU', '–', 'Sea'),
    ('Haldia, West Bengal', 'INHAL1', 'INHAL', '–', 'Sea'), ('Visakhapatnam, Andhra Pradesh', 'INVTZ1', 'INVTZ', '–', 'Sea'),
    ('Cochin, Kerala', 'INCOK1', 'INCOK', '–', 'Sea'), ('New Mangalore, Karnataka', 'INNML1', 'INNML', '–', 'Sea'),
    ('Delhi air cargo (IGI Airport)', 'INDEL4', 'INDEL', 'DEL', 'Air cargo'), ('Mumbai air cargo (Sahar)', 'INBOM4', 'INBOM', 'BOM', 'Air cargo'),
    ('Chennai air cargo', 'INMAA4', 'INMAA', 'MAA', 'Air cargo'), ('Bengaluru air cargo', 'INBLR4', 'INBLR', 'BLR', 'Air cargo'),
    ('Hyderabad air cargo', 'INHYD4', 'INHYD', 'HYD', 'Air cargo'), ('Kolkata air cargo', 'INCCU4', 'INCCU', 'CCU', 'Air cargo'),
    ('Ahmedabad air cargo', 'INAMD4', 'INAMD', 'AMD', 'Air cargo'), ('Cochin air cargo', 'INCOK4', 'INCOK', 'COK', 'Air cargo'),
    ('Jaipur air cargo', 'INJAI4', 'INJAI', 'JAI', 'Air cargo'), ('Coimbatore air cargo', 'INCJB4', 'INCJB', 'CJB', 'Air cargo'),
    ('ICD Tughlakabad, Delhi', 'INTKD6', 'INTKD', '–', 'ICD'), ('ICD Patparganj, Delhi', 'INPPG6', 'INPPG', '–', 'ICD'),
    ('ICD Garhi Harsaru, Gurugram', 'INGHR6', 'INGHR', '–', 'ICD'), ('ICD Loni, Ghaziabad', 'INLON6', 'INLON', '–', 'ICD'),
    ('ICD Jaipur', 'INJAI6', 'INJAI', '–', 'ICD'), ('ICD Irugur, Coimbatore', 'INIGU6', 'INIGU', '–', 'ICD'),
]
code_rows = [['<b>%s</b>' % c, n, l, i, t] for n, c, l, i, t in CODES]
PORTS = section('INDIAN CUSTOMS PORT CODES', 'Indian customs port codes list: sea ports, air cargo and ICDs',
    p('These are the six-character location codes used on bills of entry, shipping bills, GST export invoices and ICEGATE for the busiest customs stations, with the matching UN/LOCODE and IATA airport code. Search the finder above for any other port, airport or city in the world.') +
    table(['Customs code', 'Customs station', 'UN/LOCODE', 'IATA', 'Type'], code_rows, 620) +
    h3('What the last character of the code means') +
    ul(['<b>1</b>: sea port, for example INNSA1 (Nhava Sheva), INMUN1 (Mundra).',
        '<b>4</b>: air cargo complex, for example INDEL4 (Delhi), INBOM4 (Mumbai). The letters in the middle are usually the IATA airport code.',
        '<b>6</b>: inland container depot, SEZ or similar inland station, for example INTKD6 (Tughlakabad).',
        '<b>2</b> (railway station), <b>8</b> and <b>B</b> (land customs stations on the borders) appear on some codes.']) +
    p('A container freight station (CFS) near a port usually files under that port&#39;s code, so a CFS at Nhava Sheva uses INNSA1. People often search for the three-letter part alone: “NSA port code” means Nhava Sheva (INNSA, customs code INNSA1), “DEL4” is Delhi air cargo. These codes come from published Indian port code lists, checked on 30 Nov 2026; customs occasionally adds or changes codes, so confirm the code for your station on ICEGATE or with your customs broker before filing.') +
    p('The address of a customs station is the address of its custom house or air cargo complex: Delhi air cargo (INDEL4) is the New Customs House near IGI Airport, New Delhi, and Mumbai air cargo (INBOM4) is the Sahar air cargo complex, Andheri East. For anything else, the <a href="contact" style="%s">desk</a> can confirm.' % A))
PORTS_FAQ = [
    ('What is the port code INDEL4?', 'INDEL4 is the Indian customs location code for Delhi air cargo at IGI Airport, New Delhi. DEL is its IATA airport code and the final 4 means an air cargo complex.'),
    ('What is the NSA port code?', 'NSA stands for Nhava Sheva (Jawaharlal Nehru Port). Its UN/LOCODE is INNSA and its Indian customs location code is INNSA1, which is the code to use on shipping bills, bills of entry and GST export invoices.'),
    ('Is an IATA code a port code?', 'IATA codes such as DEL or BOM identify airports, not sea ports. For customs in India use the six-character location code (INDEL4, INBOM4); for sea ports use the UN/LOCODE (INNSA) or the customs code (INNSA1).'),
]

# ---------------------------------------------------------------- Draft AWB
AWB_ROWS = [
    ['Shipper and consignee', 'Names, addresses and phone numbers exactly as on the commercial invoice.'],
    ['Issuing carrier&#39;s agent', 'The forwarder or IATA agent issuing the AWB, with its IATA code.'],
    ['Airport of departure and routing', 'Departure airport, the first carrier, transfer points and the airport of destination (IATA codes such as DEL, BOM, FRA).'],
    ['Currency and charges code', 'Currency of the charges; PP for prepaid or CC for collect, for weight charges and other charges, in line with the Incoterm.'],
    ['Declared value for carriage / customs', 'Usually NVD (no value declared) for carriage and NCV (no commercial value) or the invoice value for customs, as agreed.'],
    ['Handling information', 'Marks, special handling (for example DG, perishable, keep cool), documents attached and notify party.'],
    ['Pieces, gross weight, rate class', 'Number of pieces, gross weight in kg and the rate class: M minimum, N normal (under 45 kg), Q quantity, C specific commodity.'],
    ['Chargeable weight', 'The higher of gross and volume weight; the draft maker works it out from your dimensions.'],
    ['Nature and quantity of goods', 'Description as on the invoice, with dimensions or volume, and HS code if the destination asks for it.'],
    ['Other charges', 'Fuel and security surcharges, AWB fee and similar, marked as due agent or due carrier.'],
]
AWB = section('DRAFT AWB', 'Draft AWB: what goes in each part of the air waybill',
    p('A draft AWB is the air waybill typed out for checking before the airline or its agent issues the real one. These are the parts your forwarder and consignee will look at first:') +
    table(['Part of the AWB', 'What to put and check'], AWB_ROWS, 340) +
    h3('Draft HAWB and draft MAWB') +
    p('On a consolidated shipment there are two air waybills. The <b>house air waybill (HAWB)</b> is issued by the forwarder to you, with your own shipper and consignee. The <b>master air waybill (MAWB)</b> is issued by the airline to the forwarder, with the forwarder and its destination agent as shipper and consignee. Make the draft for the HAWB from your invoice; the forwarder prepares the MAWB. The AWB number on the MAWB starts with the airline&#39;s three-digit prefix, for example 098 for Air India; see <a href="track-shipment" style="%s">track shipment</a> to look up a prefix.' % A) +
    p('For a sea shipment, the same draft maker produces a draft bill of lading; the checklist above covers its lines. To compare the draft with your invoice and packing list line by line, use the <a href="document-checker" style="%s">document checker</a>.' % A))
AWB_FAQ = [
    ('What is a draft AWB?', 'A draft air waybill is a copy of the AWB details typed out for checking before the airline or its agent issues the final AWB. It lets the shipper, forwarder and consignee correct names, weights and charges before the cargo flies, when a change is free.'),
    ('Can I make a draft HAWB here?', 'Yes. Fill in your shipper, consignee, pieces, weights and goods from your invoice and the draft maker produces an A4 draft marked DRAFT. Your forwarder then issues the real house air waybill and its number.'),
]

PAGES = {
 'customs-late-charges-calculator': dict(
   title='Late BOE Filing Charges & Customs Duty Interest Calculator (India) | YAM Logistics',
   desc='Free calculator for late bill of entry filing charges in India (Rs 5,000 a day for three days, then Rs 10,000 a day, capped at the duty) and interest at 15% on customs duty paid late. Day-by-day table, worked examples and the rule used.',
   section=LATE, faq=LATE_FAQ, steps=LATE_STEPS),
 'port-airport-codes': dict(
   title='Port Codes India & Worldwide: Indian Customs Port Code List, UN/LOCODE and IATA Airport Codes | YAM Logistics',
   desc='Find any port or airport code: Indian customs port codes such as INNSA1, INDEL4, INBOM4 and INTKD6, UN/LOCODEs for 30,000+ places and IATA airport codes, with what each code means and where to use it.',
   section=PORTS, faq=PORTS_FAQ),
 'bl-awb-draft': dict(
   title='Draft AWB & Draft B/L Maker: Free Air Waybill and Bill of Lading Draft PDF | YAM Logistics',
   desc='Make a draft AWB or draft bill of lading as a clean A4 PDF from your invoice: check digits for AWB and container numbers, chargeable weight, a checklist of every AWB box, HAWB and MAWB explained. Free, no sign-up.',
   section=AWB, faq=AWB_FAQ),
}
BEFORE = '>Good to know.</h2>'

def run(slug, c):
    f = R + slug + '.html'
    s = open(f, encoding='utf-8').read()
    T, D = E(c['title']), E(c['desc'])
    s = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % T, s, count=1)
    for pat in (r'(<meta name="description" content=")[^"]*', r'(<meta property="og:description" content=")[^"]*', r'(<meta name="twitter:description" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + D, s, count=1)
    for pat in (r'(<meta property="og:title" content=")[^"]*', r'(<meta name="twitter:title" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + T, s, count=1)
    s = re.sub(r'<!--seo-r4-->.*?<!--/seo-r4-->\n?', '', s, flags=re.S)
    s = re.sub(r'<!--seo-r4f-->.*?<!--/seo-r4f-->', '', s, flags=re.S)
    h = s.find(BEFORE); w = s.rfind('<div style="background', 0, h)
    assert h > 0 and w > 0, slug
    s = s[:w] + c['section'] + s[w:]
    h = s.find(BEFORE) + len(BEFORE)
    s = s[:h] + '\n<!--seo-r4f-->' + ''.join(DET % (q, a) for q, a in c['faq']) + '<!--/seo-r4f-->' + s[h:]
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
    d = json.loads(m.group(2)); g = d['@graph']
    name = None
    for n in g:
        if n.get('@type') == 'WebPage':
            n['name'] = c['title'].replace(' | YAM Logistics', ''); n['description'] = c['desc']; name = n['name']
        if n.get('@type') == 'FAQPage':
            have = {q['name'] for q in n['mainEntity']}
            for q, a in c['faq']:
                if q not in have:
                    n['mainEntity'].append({'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}})
    if c.get('steps'):
        g[:] = [n for n in g if n.get('@type') != 'HowTo']
        g.append({'@type': 'HowTo', 'name': name.split(' (')[0].split(':')[0] + ': how to use it',
                  'step': [{'@type': 'HowToStep', 'position': i + 1, 'name': a, 'text': b, 'url': SITE + slug} for i, (a, b) in enumerate(c['steps'])]})
    s = s[:m.start(2)] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[m.end(2):]
    open(f, 'w', encoding='utf-8').write(s)
    print(slug, 'faq+', len(c['faq']), 'steps', len(c.get('steps', [])))

if __name__ == '__main__':
    for k, v in PAGES.items():
        run(k, v)
