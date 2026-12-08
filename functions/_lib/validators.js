/* YAM Logistics onboarding — offline validators (UMD).
 * Used by the browser form AND the Cloudflare function, so both sides agree.
 * Everything here is a format / checksum test. It proves a number is well-formed,
 * NOT that it exists or belongs to the client. Live checks go through /api/onboarding/verify.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.YV = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var up = function (s) { return String(s == null ? '' : s).trim().toUpperCase(); };
  var digits = function (s) { return String(s == null ? '' : s).replace(/\D/g, ''); };

  /* ---- PAN ---- */
  var PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
  // 4th character of a PAN tells the holder type.
  var PAN_TYPE = { P: 'Individual', C: 'Company', F: 'Firm / LLP', A: 'Association of Persons', B: 'Body of Individuals', G: 'Government', H: 'HUF', L: 'Local Authority', J: 'Artificial Juridical Person', T: 'Trust' };
  // Which 4th letters are acceptable for each constitution we offer.
  var PAN_FOR = {
    pvt: 'C', pub: 'C', opc: 'C', llp: 'F', partnership: 'F', proprietorship: 'P', individual: 'P',
    huf: 'H', trust: 'TA', aop: 'AB', govt: 'GLJ', foreign: 'CFPABGHLJT'
  };
  function isPAN(v) { return PAN_RE.test(up(v)); }
  function panHolderType(v) { v = up(v); return isPAN(v) ? (PAN_TYPE[v[3]] || 'Unknown') : ''; }
  function panMatchesConstitution(pan, constitution) {
    pan = up(pan);
    if (!isPAN(pan)) return false;
    var allowed = PAN_FOR[constitution];
    return !allowed || allowed.indexOf(pan[3]) >= 0;
  }

  /* ---- GSTIN (15 chars, mod-36 checksum) ---- */
  var GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
  var CP = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function gstinCheckChar(first14) {
    var sum = 0;
    for (var i = 0; i < 14; i++) {
      var v = CP.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
      sum += Math.floor(v / 36) + (v % 36);
    }
    return CP[(36 - (sum % 36)) % 36];
  }
  function isGSTIN(v) {
    v = up(v);
    if (!GSTIN_RE.test(v)) return false;
    return gstinCheckChar(v.slice(0, 14)) === v[14];
  }
  function gstinPAN(v) { v = up(v); return GSTIN_RE.test(v) ? v.slice(2, 12) : ''; }
  var GST_STATE = {
    '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory', '99': 'Centre Jurisdiction'
  };
  function gstinState(v) { v = up(v); return GST_STATE[v.slice(0, 2)] || ''; }

  /* ---- IEC: 10 alphanumerics. Most current IECs equal the entity PAN. ---- */
  function isIEC(v) { return /^[A-Z0-9]{10}$/.test(up(v)); }

  /* ---- MCA / other registrations ---- */
  function isCIN(v) { return /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(up(v)); }
  function isLLPIN(v) { return /^[A-Z]{3}-[0-9]{4}$/.test(up(v)); }
  function isUdyam(v) { return /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/.test(up(v)); }
  function isDIN(v) { return /^[0-9]{8}$/.test(String(v || '').trim()); }

  /* ---- Banking ---- */
  function isIFSC(v) { return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(up(v)); }
  function isAccount(v) { return /^[0-9]{9,18}$/.test(String(v || '').trim()); }
  function isADCode(v) { return /^[0-9A-Z]{7,14}$/.test(up(v)); }

  /* ---- Contact ---- */
  function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()) && String(v).length <= 254; }
  function isMobileIN(v) { var d = digits(v); if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); return /^[6-9][0-9]{9}$/.test(d); }
  function normMobileIN(v) { var d = digits(v); if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); return d; }
  function isPhoneIntl(v) { var d = digits(v); return d.length >= 8 && d.length <= 15; }
  function isPIN(v) { return /^[1-9][0-9]{5}$/.test(String(v || '').trim()); }

  /* ---- Personal ID numbers (shape only; DL and ration card vary by state, so those are loose) ---- */
  function isPassport(v) { return /^[A-PR-WY][0-9]{7}$/.test(up(v)); }
  function isEPIC(v) { return /^[A-Z]{3}[0-9]{7}$/.test(up(v)); }
  function isDL(v) { return /^[A-Z]{2}[0-9]{2}[ -]?[0-9]{4,11}$/.test(up(v).replace(/\s+/g, ' ')); }
  function isLast4(v) { return /^[0-9]{4}$/.test(String(v || '').trim()); }

  /* ---- Names: fuzzy comparison between what the client typed and what a registry returned ---- */
  var NAME_SYN = [[/\bPVT\.?\b/g, 'PRIVATE'], [/\bLTD\.?\b/g, 'LIMITED'], [/\bM\/S\.?\b/g, ''], [/\bMESSRS\.?\b/g, ''], [/\bCO\.?\b/g, 'COMPANY'], [/\bCORP\.?\b/g, 'CORPORATION'], [/\bINTL\.?\b/g, 'INTERNATIONAL'], [/&/g, ' AND ']];
  function normName(s) {
    s = up(s);
    NAME_SYN.forEach(function (p) { s = s.replace(p[0], p[1]); });
    return s.replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // 0..1 — share of tokens in common (order-insensitive), so "SHARMA RAJ KUMAR" ~ "RAJ KUMAR SHARMA".
  function nameMatch(a, b) {
    var A = normName(a).split(' ').filter(Boolean), B = normName(b).split(' ').filter(Boolean);
    if (!A.length || !B.length) return 0;
    var setB = {}; B.forEach(function (t) { setB[t] = 1; });
    var common = A.filter(function (t) { return setB[t]; }).length;
    return (2 * common) / (A.length + B.length);
  }

  /* ---- Cross-checks between numbers the client gave us ---- */
  function crossChecks(d) {
    var out = [];
    var pan = up(d.pan), iec = up(d.iec);
    (d.gstins || []).forEach(function (g) {
      g = up(g);
      if (isGSTIN(g) && isPAN(pan) && gstinPAN(g) !== pan) out.push({ level: 'error', msg: 'GSTIN ' + g + ' contains PAN ' + gstinPAN(g) + ', which does not match the PAN you entered (' + pan + ').' });
    });
    if (isPAN(pan) && isPAN(iec) && iec !== pan) out.push({ level: 'warn', msg: 'IEC ' + iec + ' is PAN-format but differs from the PAN ' + pan + '. IEC is normally the entity PAN — please check both.' });
    return out;
  }

  function humanSize(n) { if (n < 1024) return n + ' B'; if (n < 1048576) return (n / 1024).toFixed(0) + ' KB'; return (n / 1048576).toFixed(1) + ' MB'; }

  return {
    up: up, digits: digits,
    isPAN: isPAN, panHolderType: panHolderType, panMatchesConstitution: panMatchesConstitution, PAN_FOR: PAN_FOR, PAN_TYPE: PAN_TYPE,
    isGSTIN: isGSTIN, gstinPAN: gstinPAN, gstinState: gstinState, gstinCheckChar: gstinCheckChar, GST_STATE: GST_STATE,
    isIEC: isIEC, isCIN: isCIN, isLLPIN: isLLPIN, isUdyam: isUdyam, isDIN: isDIN,
    isIFSC: isIFSC, isAccount: isAccount, isADCode: isADCode,
    isEmail: isEmail, isMobileIN: isMobileIN, normMobileIN: normMobileIN, isPhoneIntl: isPhoneIntl, isPIN: isPIN,
    isPassport: isPassport, isEPIC: isEPIC, isDL: isDL, isLast4: isLast4,
    normName: normName, nameMatch: nameMatch, crossChecks: crossChecks, humanSize: humanSize
  };
});
