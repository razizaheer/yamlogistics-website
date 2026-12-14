#!/usr/bin/env python3
"""Ranking round 6 (weekly run 14 Dec 2026). Wording taken from the searches each page appears for in Search Console
(29 Nov - 12 Dec 2026):
- ru/track-shipment (clicks fell 87 to 43 a week; position 9.2 to 10.1): searches are "отследить контейнер по номеру бесплатно"
  (442 impr at 6.3), "отследить контейнер по номеру" (166), "найти контейнер по номеру" (105), "отслеживание контейнеров" (93),
  "поиск контейнера по номеру" (33) and many "... из США" searches. New Russian section: how to track a container by number
  (where the number is, what the letters mean, check digit), tracking a container from the USA, what the tracker does not show;
  3 FAQs; title and description lead with "Отследить контейнер по номеру бесплатно"; fixes left-over English words in the
  carrier list.
- lithium-battery-checker (9.9 to 14.2 while impressions doubled): searches "un3480 un3481" (9 at 26.6), "un3480 or un3481",
  "un3481 pi 967", "unterschied un 3480 und un 3481", "un3480 un3481 違い". Rival pages are dedicated "UN3480 vs UN3481"
  articles. New section: UN3480 vs UN3481 (and UN3090 / UN3091) side by side, how to choose in three questions, examples;
  3 FAQs; title leads with "UN3480 vs UN3481". Facts are the same ones the checker (li-battery.js) already uses.
- customs-late-charges-calculator (5.3 to 5.5, still outside the top 3): searches "customs duty interest calculator" (4.3),
  "duty interest calculator" (4.2), "boe charges" (4), "customs penalty charges for late filing" (9.3), "penalty for late
  filing of bill of entry in customs" (8.3), "overdue bill of entry" (7.3). New section: interest on customs duty by number of
  days (table), the same rules in plain words for "penalty" searches; 3 FAQs; title adds "Penalty".
Idempotent: marker blocks <!--seo-r6--> / <!--seo-r6f-->. Helpers come from round4.py."""
import json, re, os, importlib.util
R = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')) + '/'
SITE = 'https://www.yamlogistics.com/'
spec = importlib.util.spec_from_file_location('r4', R + 'tools/seo/round4.py'); r4 = importlib.util.module_from_spec(spec); spec.loader.exec_module(r4)
E = r4.E; p = r4.p; h3 = r4.h3; ul = r4.ul; table = r4.table; A = r4.A; inr = r4.inr

def section(kicker, title, inner):
    return r4.section(kicker, title, inner).replace('<!--seo-r4-->', '<!--seo-r6-->').replace('<!--/seo-r4-->', '<!--/seo-r6-->')
def ol(items): return '<ol style="%s">%s</ol>' % (r4.UL, ''.join('<li style="margin-bottom: 8px">%s</li>' % i for i in items))

# ---------------------------------------------------------------- ru/track-shipment
RU = section('ОТСЛЕЖИВАНИЕ ПО НОМЕРУ', 'Как отследить контейнер по номеру бесплатно',
    p('Вставьте номер контейнера в поле вверху страницы: трекер сам определит судоходную линию и откроет её данные. Регистрация не нужна, и проверять можно сколько угодно контейнеров.') +
    ol(['<b>Найдите номер.</b> Он есть в коносаменте (B/L), в подтверждении бронирования и на дверях самого контейнера: четыре буквы и семь цифр, например MSCU 123456 6.',
        '<b>Проверьте буквы.</b> Первые три буквы — код владельца, четвёртая буква U означает грузовой контейнер. MSKU и MAEU — Maersk, MSCU и MEDU — MSC, CMAU — CMA CGM, HLXU — Hapag-Lloyd.',
        '<b>Проверьте последнюю цифру.</b> Это контрольная цифра по ISO 6346. Если трекер отмечает номер как неверный, скорее всего, в нём опечатка; проверить номер можно в <a href="ru/container-number-checker" style="%s">проверке номера контейнера</a>.' % A,
        '<b>Смотрите события.</b> Погрузка на судно, выход из порта, перевалка, прибытие и выгрузка приходят из системы линии, поэтому статус настолько свежий, насколько свежи данные перевозчика.']) +
    h3('Контейнер из США: как отследить') +
    p('Попросите у отправителя или экспедитора в США номер контейнера и номер коносамента. По номеру контейнера трекер покажет морской этап у линии, которая его везёт, включая порты перевалки. Если контейнер арендован у лизинговой компании (коды TGHU, TCNU, SEGU, CAIU и подобные), ищите его по номеру коносамента на сайте линии: по коду владельца линию не определить.') +
    h3('Что трекер не показывает') +
    ul(['Таможенные этапы: судоходные линии их не публикуют.',
        'Железнодорожный и автомобильный этап после выгрузки в порту за пределами Индии: этот участок отслеживает ваш экспедитор или железная дорога.',
        'Точное местоположение на карте в реальном времени: линии публикуют события, а не GPS-координаты, поэтому «отследить контейнер на карте» можно только по портам и датам.']) +
    p('Номер авианакладной (11 цифр) вводится в то же поле. Для индийского этапа после выгрузки в Нава-Шеве, Мундре или Ченнаи используйте кнопку «Индийский этап».'))
RU_FAQ = [
    ('Как найти контейнер по номеру?', 'Вставьте номер (четыре буквы и семь цифр) в поле трекера. Мы определим линию по коду владельца и откроем её данные: где контейнер сейчас, на каком судне и когда ожидается прибытие.'),
    ('Как отследить контейнер из США?', 'Нужен номер контейнера или номер коносамента от отправителя в США. По номеру контейнера трекер показывает морской этап у линии, включая перевалку; арендованные контейнеры ищите по номеру коносамента.'),
    ('Почему трекер не находит мой контейнер?', 'Чаще всего из-за опечатки (проверьте контрольную цифру), потому что линия ещё не загрузила данные после бронирования, или потому что контейнер арендован и линия показывает его только по номеру коносамента.'),
]
RU_TITLE = 'Отследить контейнер по номеру бесплатно: все судоходные линии, AWB и B/L | YAM Logistics'
RU_DESC = 'Отследить контейнер по номеру бесплатно и без регистрации: Maersk, MSC, CMA CGM, Hapag-Lloyd, COSCO и другие линии, авианакладные 380+ авиакомпаний, контейнеры из США и Китая, индийский этап в порту, CFS и ICD.'
RU_FIX = [('Unifeeder and more, plus leased containers through any line.', 'Unifeeder и другие, а также арендованные контейнеры через любую линию.'),
          ('Shipping Corporation из Индия', 'Shipping Corporation of India'),
          ('Cargolux, FedEx, UPS and 380+ more airlines, each recognised by its AWB prefix.', 'Cargolux, FedEx, UPS и ещё более 380 авиакомпаний, каждая распознаётся по префиксу AWB.')]

# ---------------------------------------------------------------- lithium-battery-checker
LI_ROWS = [
    ['What is in the box', 'Lithium ion batteries or cells on their own, including power banks', 'Lithium ion batteries packed with equipment (PI 966) or inside equipment (PI 967)'],
    ['IATA packing instruction', 'PI 965', 'PI 966 or PI 967'],
    ['Passenger aircraft', 'Forbidden: cargo aircraft only, with the Cargo Aircraft Only label', 'Allowed within the packing instruction&#39;s limits'],
    ['State of charge', '30% or less', 'PI 966: 30% or less for batteries above 2.7 Wh from 1 January 2026. PI 967: 30% recommended, some airlines require it'],
    ['Section II (lighter rules)', 'Cells up to 20 Wh, batteries up to 100 Wh, within the quantity limits', 'Same Wh limits, within the quantity limits'],
    ['Typical examples', 'Spare laptop batteries, power banks, e-bike batteries shipped alone', 'Mobile phones, laptops, tools with the battery fitted; a phone with a spare battery in the same box'],
    ['Lithium metal equivalent', 'UN3090 (PI 968)', 'UN3091 (PI 969 packed with, PI 970 contained in equipment)'],
]
LI = section('UN3480 VS UN3481', 'UN3480 vs UN3481: the difference in one table',
    p('Both are lithium ion. The difference is whether the battery travels on its own or with the equipment it powers, and that decides the packing instruction, whether it can fly on a passenger aircraft and the charge it must be shipped at.') +
    table(['', 'UN3480', 'UN3481'], LI_ROWS, 560) +
    h3('UN3480 or UN3481? Three questions') +
    ol(['<b>Is it lithium ion (rechargeable) or lithium metal?</b> Lithium metal is UN3090 or UN3091, not UN3480 or UN3481.',
        '<b>Is the battery inside the equipment?</b> Then it is UN3481 under PI 967, for example phones and laptops.',
        '<b>Is the battery in the same box as the equipment but not fitted, or with no equipment at all?</b> With the equipment it is UN3481 under PI 966; on its own it is UN3480 under PI 965, and it flies on freighters only.']) +
    p('Then check the watt-hours (mAh ÷ 1000 × V) to see whether Section II applies. The checker above does all of this from the battery details and lists the label, the air waybill statement and the documents. Guidance only, based on the IATA Dangerous Goods Regulations (2026 edition); airline and state variations can be stricter. For the full DG picture, see the <a href="dg-cargo-checker" style="%s">DG cargo checker</a> and <a href="dg-labels" style="%s">DG labels</a>.' % (A, A)))
LI_FAQ = [
    ('Is a power bank UN3480 or UN3481?', 'A power bank shipped on its own is treated as a battery, so it is UN3480 under PI 965: cargo aircraft only and at 30% state of charge or less.'),
    ('Can UN3480 lithium batteries go on a passenger aircraft?', 'No. Lithium ion batteries shipped on their own (UN3480, PI 965) are forbidden on passenger aircraft, Section I and Section II alike, and must carry the Cargo Aircraft Only label.'),
    ('What is UN3481 PI 967?', 'Lithium ion batteries contained in equipment, such as phones, laptops and tools with the battery fitted. Most consumer devices ship under PI 967 Section II.'),
]
LI_TITLE = 'Lithium Battery Shipping Checker: UN3480 vs UN3481, PI 965–970 for Air Cargo | YAM Logistics'
LI_DESC = 'UN3480 or UN3481? Free lithium battery checker for air cargo: UN number, IATA packing instruction (PI 965–970), Section I or II, 30% state-of-charge rule, labels and documents, with UN3480 vs UN3481 side by side.'

# ---------------------------------------------------------------- customs-late-charges-calculator
DAYS = (7, 15, 30, 60, 90)
int_rows = [[str(d) + ' days'] + [inr(round(a * 0.15 * d / 365)) for a in (100000, 500000, 1000000)] for d in DAYS]
LATE = section('CUSTOMS DUTY INTEREST', 'Customs duty interest calculator: 15% a year, by number of days',
    p('Interest on customs duty paid late is simple interest at 15% a year: <b>duty × 15% × days late ÷ 365</b>. This table shows it for common amounts and delays; the second calculator above works it out from your own dates.') +
    table(['Days late', 'Duty ₹1,00,000', 'Duty ₹5,00,000', 'Duty ₹10,00,000'], int_rows, 480) +
    h3('Penalty for late filing of bill of entry: what customs charges') +
    ul(['<b>Late filing charge</b> (often called the BOE late fee or penalty): ₹5,000 a day for the first three days, ₹10,000 a day after that, capped at the duty payable, or ₹50,000 where no duty is payable. Section 46(3), Notifications 34/2021 and 35/2021-Customs (N.T.).',
        '<b>Interest on late duty</b>: 15% a year from the day the duty was due. Section 47(2), Notification 33/2016-Customs (N.T.).',
        '<b>Not customs charges</b>: demurrage at the CFS or terminal and container detention from the shipping line keep running while a bill of entry is overdue, but they are billed by those parties, not by customs.']) +
    p('A bill of entry becomes <b>overdue</b> after the end of the day before the vessel arrives (for air cargo, land customs stations and sea cargo from the five neighbouring countries, after the end of the day of arrival). Filing in advance avoids the charge altogether. The customs system calculates the final amount; to follow the bill once it is filed, see the <a href="icegate-status-guide" style="%s">ICEGATE bill of entry status guide</a>.' % A))
LATE_FAQ = [
    ('How do I calculate interest on customs duty?', 'Multiply the duty by 15%, then by the number of days it was paid late, and divide by 365. Rs 5,00,000 paid 30 days late carries about Rs 6,164 of interest.'),
    ('What is the penalty for late filing of a bill of entry in customs?', 'A late filing charge of Rs 5,000 a day for the first three days and Rs 10,000 a day after that, capped at the duty payable (Rs 50,000 at most where no duty is payable). Interest at 15% a year applies separately if the duty is also paid late.'),
    ('Are demurrage and detention part of the BOE late charges?', 'No. Customs charges only the late filing charge and interest. Demurrage (CFS or terminal) and detention (shipping line) are separate bills that keep running until the cargo is cleared and the container is returned.'),
]
assert inr(round(500000 * 0.15 * 30 / 365)) == '₹6,164'
LATE_TITLE = 'Late BOE Filing Penalty & Customs Duty Interest Calculator (India) | YAM Logistics'
LATE_DESC = 'Free calculator for the penalty for late filing of a bill of entry in India (Rs 5,000 a day for three days, then Rs 10,000 a day, capped at the duty) and interest at 15% a year on customs duty paid late, with day-by-day tables and worked examples.'

PAGES = {
    'ru/track-shipment': dict(title=RU_TITLE, desc=RU_DESC, sec=RU, faq=RU_FAQ, before='>Вопросы об отслеживании</h2>', fix=RU_FIX),
    'lithium-battery-checker': dict(title=LI_TITLE, desc=LI_DESC, sec=LI, faq=LI_FAQ, before='>Questions people ask</h2>'),
    'customs-late-charges-calculator': dict(title=LATE_TITLE, desc=LATE_DESC, sec=LATE, faq=LATE_FAQ, before='>Good to know.</h2>'),
}

def run(slug, c):
    f = R + slug + '.html'
    s = open(f, encoding='utf-8').read()
    for a, b in c.get('fix', []): s = s.replace(a, b)
    T, D = E(c['title']), E(c['desc'])
    s = re.sub(r'<title>[^<]*</title>', '<title>%s</title>' % T, s, count=1)
    for pat in (r'(<meta name="description" content=")[^"]*', r'(<meta property="og:description" content=")[^"]*', r'(<meta name="twitter:description" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + D, s, count=1)
    for pat in (r'(<meta property="og:title" content=")[^"]*', r'(<meta name="twitter:title" content=")[^"]*'):
        s = re.sub(pat, lambda m: m.group(1) + T, s, count=1)
    s = re.sub(r'<!--seo-r6-->.*?<!--/seo-r6-->\n?', '', s, flags=re.S)
    s = re.sub(r'\n?<!--seo-r6f-->.*?<!--/seo-r6f-->', '', s, flags=re.S)
    h = s.find(c['before']); w = s.rfind('<div style="background', 0, h)
    assert h > 0 and w > 0, slug
    s = s[:w] + c['sec'] + s[w:]
    h = s.find(c['before']) + len(c['before'])
    s = s[:h] + '\n<!--seo-r6f-->' + ''.join(r4.DET % (q, a) for q, a in c['faq']) + '<!--/seo-r6f-->' + s[h:]
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', s, re.S)
    d = json.loads(m.group(2))
    for n in d['@graph']:
        if n.get('@type') == 'WebPage':
            n['name'] = c['title'].replace(' | YAM Logistics', ''); n['description'] = c['desc']
        if n.get('@type') == 'FAQPage':
            have = {q['name'] for q in n['mainEntity']}
            for q, a in c['faq']:
                if q not in have:
                    n['mainEntity'].append({'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': re.sub(r'<[^>]+>', '', a)}})
    s = s[:m.start(2)] + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + s[m.end(2):]
    open(f, 'w', encoding='utf-8').write(s)
    print(slug, 'faq+', len(c['faq']))

if __name__ == '__main__':
    for k, v in PAGES.items():
        run(k, v)
