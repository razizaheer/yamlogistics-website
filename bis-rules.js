/* BIS checker: the look-up rules. No page code here, so the file can be tested on its own (tools/bis/test.js).
   Data: bis-data.json, built from gazette orders. A miss is never shown as an exemption. */
(function (root) {
  'use strict';
  function day(s) { var m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(s || ''); return m ? +(m[3] + m[2] + m[1]) : 0; }
  var RANK = { need: 0, court: 1, from: 2, pause: 3, defer: 4, free: 5 };
  // Status of one product for goods landing on day A (yyyymmdd). ld is the same day as dd/mm/yyyy.
  function verdict(p, A, ld) {
    var f = day(p.fr), u = day(p.un);
    if (p.st === 'rescinded') return { k: 'free', c: 'free', h: 'BIS not needed now', w: 'The order was withdrawn. ' + p.nt };
    if (p.peso) return { k: 'need', c: 'need', h: 'Government approval needed', w: 'Gas cylinders, valves and regulators need approval from the explosives authority (PESO), and the item must meet the Indian Standard. This rule comes from the Gas Cylinders Rules, 2016.' };
    if (p.st === 'court') return { k: 'court', c: 'court', h: 'Before the court: treat as needed', w: p.nt };
    if (p.st === 'upcoming' && A < f) return { k: 'from', c: 'from', h: 'Needed from ' + p.fr, w: 'If the goods land on ' + ld + ', BIS is not yet compulsory. From ' + p.fr + ' it is, whatever the order or shipping date, unless the order itself says otherwise.' };
    if (p.st === 'suspended' && A <= u) return { k: 'pause', c: 'pause', h: 'Paused up to ' + p.un, w: 'The Government has put this rule on hold, so BIS is not needed for goods landing on ' + ld + '. It comes back after ' + p.un + ' unless extended.' };
    if (p.st === 'deferred' && !f) return { k: 'defer', c: 'pause', h: 'Put off until further orders', w: 'There is no start date at present, so BIS is not needed now. A new order can set one.' };
    if (p.st === 'deferred' && A < f) return { k: 'defer', c: 'pause', h: 'Not needed until ' + p.fr, w: p.nt };
    var back = p.st === 'suspended' || p.st === 'deferred';
    return { k: 'need', c: 'need', h: 'BIS needed', w: back ? 'The relief runs out before ' + ld + '. Unless the Government extends it, the goods must carry the BIS mark when they land.' : 'Goods landing on ' + ld + ' must carry the BIS mark, under a licence held by the factory that made them.' };
  }
  function byCode(P, c) { return P.filter(function (p) { return p.h.some(function (h) { return h[0].indexOf(c) === 0 || c.indexOf(h[0]) === 0; }); }); }

  var SYN = { ac: 'air conditioner', acs: 'air conditioner', mobile: 'phone', cellphone: 'phone', fridge: 'refrigerator', tv: 'television', earbuds: 'earphones', headset: 'headphones', torch: 'flashlight', ss: 'stainless', ply: 'plywood', spanner: 'wrench', charger: 'adaptor', adapter: 'adaptor', tire: 'tyre', nappy: 'diaper', sneaker: 'shoe', trainers: 'shoe', scooter: 'transporter', escooter: 'transporter', espresso: 'coffee', screen: 'display', thermos: 'flask', mixie: 'mixer', geyser: 'water heater', hdpe: 'polyethylene', ldpe: 'polyethylene', lldpe: 'polyethylene', pp: 'polypropylene', bike: 'bicycle', cycle: 'bicycle', notebook: 'laptop', ups: 'ups', powerbank: 'power bank', ms: 'steel' };
  var STOP = { 'for': 1, and: 1, the: 1, of: 1, 'with': 1, from: 1, to: 1, 'in': 1, is: 1, made: 1, set: 1, 'new': 1, type: 1, item: 1, goods: 1, kg: 1, mm: 1, or: 1, on: 1, by: 1, my: 1 };
  function stem(w) { return w.length > 4 ? w.replace(/(ss|sh|ch|x)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w; }
  function words(q) {
    var out = [];
    String(q).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).forEach(function (w) {
      if (w.length < 2 || STOP[w]) return; w = stem(w); (SYN[w] || w).split(' ').forEach(function (x) { x = stem(x); if (out.indexOf(x) < 0) out.push(x); });
    });
    return out;
  }
  /* full = every word fits. Otherwise near matches, and only when at least half of what was typed (rare words weigh more,
     unknown words weigh most) is on the product, so that "servo motor" never brings up motorised furniture. */
  function search(P, q) {
    var ws = words(q); if (!ws.length) return { hits: [], full: false };
    var re = ws.map(function (w) { return new RegExp('[^a-z0-9]' + w + '(e?s)?(?![a-z0-9])'); });
    var pre = ws.map(function (w) { return w.length > 5 ? new RegExp('[^a-z0-9]' + w) : null; });
    var m = P.map(function (p) {
      var a = (' ' + p.n + ' ').toLowerCase(), b = (' ' + p.s + ' ' + p.is + ' ' + p.q + ' ').toLowerCase();
      return ws.map(function (w, k) { return re[k].test(a) ? 1 : re[k].test(b) ? 0.6 : pre[k] && pre[k].test(a) ? 0.5 : 0; });
    });
    var idf = ws.map(function (w, k) { var c = 0; m.forEach(function (r) { if (r[k]) c++; }); return Math.log(1 + P.length / Math.max(c, 1)); });
    var tot = idf.reduce(function (a, b) { return a + b; }, 0);
    var out = P.map(function (p, i) { var g = 0; m[i].forEach(function (x, k) { g += x * idf[k]; }); return { p: p, all: m[i].every(Boolean), r: g / tot, s: g - p.n.length / 300 - (p.st === 'rescinded' ? 0.4 : 0) }; });
    var by = function (a, b) { return b.s - a.s; }, get = function (x) { return x.p; };
    var full = out.filter(function (x) { return x.all; }).sort(by), rest = out.filter(function (x) { return !x.all; });
    if (full.length) return { hits: full.map(get), full: true, more: full.length > 8 ? [] : rest.filter(function (x) { return x.r >= 0.4; }).sort(by).slice(0, 6).map(get) };
    var mx = Math.max.apply(null, out.map(function (x) { return x.r; }));
    if (mx < 0.3) return { hits: [], full: false };
    return { hits: out.filter(function (x) { return x.r >= 0.3 && x.r >= mx * 0.6; }).sort(by).slice(0, 12).map(get), full: false };
  }

  /* Goods people often ask about that no order names. Each note says what was read, and what can still need BIS. */
  var U = {
    mach: ['https://www.bis.gov.in/wp-content/uploads/2026/01/Machinery-and-Electrical-Equipment-Safety-Omnibus-Technical-Regulation-Order-2024.pdf', 'Withdrawal order S.O. 239(E)'],
    mach0: ['https://www.bis.gov.in/wp-content/uploads/2024/09/256766.pdf', 'Machinery order S.O. 3649(E), 2024'],
    mot: ['https://bis.gov.in/wp-content/uploads/2019/03/SO-178E.pdf', 'Motor order S.O. 178(E)'],
    motpm: ['https://bis.gov.in/wp-content/uploads/2018/11/PM_IS-12615.pdf', 'BIS product manual for IS 12615'],
    faq: ['https://www.meity.gov.in/static/uploads/2026/10/94c3c044a1fd837e373fd6064ccf53f5.pdf', 'MeitY FAQ, October 2026'],
    cro: ['https://meity.gov.in/static/uploads/2026/10/7773bbbcfda87d4575f8e1c4533d2bfc.pdf', 'Electronics registration order and its list'],
    furn: ['https://www.bis.gov.in/wp-content/uploads/2025/02/Furniture-QCO-17-02-2025.pdf', 'Furniture order S.O. 801(E)'],
    bolt: ['https://bis.gov.in/wp-content/uploads/2024/07/Bolts-Nuts-and-Fateners-QCO-2024.pdf', 'Fasteners order S.O. 2771(E)'],
    bot: ['https://www.bis.gov.in/wp-content/uploads/2024/03/Potable-Water-Bottles-Quality-ControlOrder-2024.pdf', 'Water bottles order S.O. 1071(E)'],
    list: ['https://www.bis.gov.in/product-certification/products-under-compulsory-certification/scheme-1/?lang=en', 'BIS list of compulsory products']
  };
  var TOPICS = [
    { w: /\b(robots?|robotic|cobots?|manipulators?|robot arms?)\b/i, not: /vacuum|clean|toy|mop/i, c: /^847950/, h: 'No BIS order in force names robots', t: 'Industrial robots',
      b: 'No BIS order in force names an industrial robot. The 2024 machinery order listed three lines of heading 8479 (8479 10 00, 8479 89 99 and 8479 90 90), not 8479 50 00, and it was withdrawn on 16/01/2026 before it ever started. Items sent loose with the robot are judged on their own: a three-phase squirrel cage motor, a power supply, a battery pack, a circuit breaker up to 630 A or a roll of PVC cable can need BIS.', l: ['mach', 'mach0'] },
    { w: /\b(servo|servos|stepper|bldc|brushless|frameless|torque motors?|spindle motors?|permanent magnet|dc motors?|pmsm)\b/i, not: /fan/i, c: /^8501(?!(51|52|53))/, h: 'The motor order names one kind of motor only', t: 'Servo, brushless, stepper and DC motors',
      b: 'The motor order names one kind only: the energy efficient three-phase squirrel cage induction motor under IS 12615, a line operated motor of 0.12 to 1000 kW, 2 to 8 poles, up to 1000 V. A permanent magnet servo, a frameless torque motor, a brushless or stepper motor and a DC motor are different machines, and we found no BIS order that names them. One case is unclear: a servo or spindle motor that is itself a squirrel cage induction motor. Ask BIS in writing before you ship that one. Keep a catalogue page that shows the motor type, because the tariff line for three-phase motors is shared.', l: ['mot', 'motpm'] },
    { w: /\b(harmonic|strain wave|gearbox(es)?|gear ?motors?|reducers?|speed reducers?|planetary)\b/i, c: /^848340/, h: 'No BIS order in force names gearboxes', t: 'Gearboxes and speed reducers, strain wave type included',
      b: 'No BIS order in force names gears, gearboxes or reducers. The 2024 machinery order did list gears, and it was withdrawn on 16/01/2026 before it started. A geared motor is different: if the motor on it is a three-phase squirrel cage motor that can be taken off and tested, the motor order can apply.', l: ['mach', 'mach0'] },
    { w: /\b(encoders?|resolvers?|force sensors?|torque sensors?|load cells?|force torque|transducers?|strain gauges?|lidar|proximity)\b/i, c: /^(9031(80|90)|9026|9025|9024|9029)/, h: 'No BIS order names these sensors', t: 'Encoders, force and torque sensors, load cells',
      b: 'We found no BIS order that names encoders, force or torque sensors, load cells or other measuring sensors. The list of electronics that need registration does not have them. Scanners and smart watches appear beside 9031 80 00 only because the ministry or our own reading put them on that shared code. Proximity switches are listed in the switchgear order, but that part is put off until further orders.', l: ['cro', 'faq'] },
    { w: /\b(wi ?fi (router|modem|dongle)s?|wi-fi|routers?|modems?|mouse|mice|lan cards?|data cards?)\b/i, c: /^847160(60)/, h: 'The ministry says these are not covered', t: 'Wi-Fi modems, computer mice, USB data and LAN cards',
      b: 'The ministry says that Wi-Fi modems, Bluetooth mice, USB data cards and USB LAN cards are not covered by the registration order. An adaptor or battery sent with them still needs its own registration, and radio goods need WPC approval, which is not BIS.', l: ['faq'] },
    { w: /\bdesktops?( computers?| pcs?)?\b/i, not: /monitor|display|screen|printer/i, h: 'The ministry has exempted desktop computers', t: 'Desktop computers',
      b: 'The ministry has specially exempted desktop computers from the electronics registration order. All-in-one PCs, mini PCs, servers and workstations are still covered, and so are the monitor, keyboard and power adaptor when they come as goods of their own.', l: ['faq'] },
    { w: /\b(sofas?|couch(es)?|settees?)\b/i, h: 'Sofas are not in the furniture order', t: 'Sofas',
      b: 'The furniture order lists work chairs, general chairs and stools, tables, storage units, beds and bunk beds. It does not list sofas. A sofa with a motor falls under the household appliances order, and upholstery for offices and hotels has an order of its own.', l: ['furn'] },
    { w: /\btiles?\b|\bsanitary ?ware\b/i, not: /gypsum|ceiling|roof|carpet|wood/i, c: /^(6907|6910)/, h: 'No BIS order in force names tiles or sanitaryware', t: 'Ceramic tiles and sanitaryware',
      b: 'No BIS order is in force for ceramic tiles or sanitaryware. A draft was put out for comments in February 2023 and has not become an order. Anti-dumping duty may still apply to tiles from some countries.', l: ['list'] },
    { w: /\bplastic (water )?bottles?\b/i, not: /baby|feed/i, h: 'Plastic water bottles are not in the bottles order', t: 'Plastic water bottles',
      b: 'The water bottles order covers bottles of copper, stainless steel and aluminium. Plastic bottles are not in it. Plastic baby feeding bottles are different and need the ISI mark.', l: ['bot'] },
    { w: /\b(hex )?nuts?\b/i, not: /cashew|ground|coco|pea|betel|dry|food/i, c: /^731816/, h: 'Only two kinds of nut are listed', t: 'Ordinary metric nuts',
      b: 'The fasteners order lists only two kinds of nut: hexagon nuts of product grade C (IS 1363 Part 3) and high strength structural nuts (IS 6623). Common class 8 nuts of product grade A or B are not named in it. Customs often asks, so keep a certificate that shows the product grade.', l: ['bolt'] },
    { w: /\b(water |centrifugal |submersible )?pumps?\b/i, not: /heat|breast|shoe/i, c: /^8413/, h: 'No BIS order in force names pumps', t: 'Pumps',
      b: 'We found no BIS order in force that names pumps. The 2024 machinery order listed them, and it was withdrawn on 16/01/2026 before it started. The motor is judged on its own: a three-phase squirrel cage motor that can be taken off the pump needs the ISI mark.', l: ['mach', 'mot'] }
  ];
  function topic(q, c) {
    for (var i = 0; i < TOPICS.length; i++) { var t = TOPICS[i]; if (c ? t.c && t.c.test(c) : t.w.test(q || '') && !(t.not && t.not.test(q))) return { h: t.h, t: t.t, b: t.b, l: t.l.map(function (k) { return U[k]; }) }; }
    return null;
  }
  root.BIS = { day: day, RANK: RANK, verdict: verdict, byCode: byCode, search: search, words: words, topic: topic };
})(typeof window === 'undefined' ? globalThis : window);
