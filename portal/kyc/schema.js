/* What we ask and which documents we need, by type of client.
 * Basis: CBLR 2018 Reg. 10(a) authorisation + Reg. 10(n) verification of IEC / GSTIN / identity / address,
 * and the KYC Annexure to CBEC Circular 9/2010-Customs (as extended by Circular 7/2015 and 2/2018).
 * Commodity- and scheme-specific licences are good practice, not part of the Annexure, and are marked "if applicable".
 */
(function (root) {
  'use strict';

  var CONSTITUTIONS = [
    { id: 'pvt', label: 'Private Limited Company', sub: 'Pvt. Ltd.', icon: 'building', reg: 'CIN', regRe: 'cin', people: 'Directors', person: 'Director', din: 'DIN' },
    { id: 'pub', label: 'Public Limited Company', sub: 'Listed or unlisted', icon: 'building', reg: 'CIN', regRe: 'cin', people: 'Directors', person: 'Director', din: 'DIN' },
    { id: 'opc', label: 'One Person Company (OPC)', sub: 'Single-member company', icon: 'user-tie', reg: 'CIN', regRe: 'cin', people: 'Directors / Member', person: 'Director', din: 'DIN' },
    { id: 'llp', label: 'LLP', sub: 'Limited Liability Partnership', icon: 'handshake', reg: 'LLPIN', regRe: 'llpin', people: 'Designated Partners', person: 'Designated Partner', din: 'DPIN' },
    { id: 'partnership', label: 'Partnership Firm', sub: 'Registered or unregistered', icon: 'handshake', reg: 'Firm Registration No. (if registered)', regRe: '', people: 'Partners', person: 'Partner' },
    { id: 'proprietorship', label: 'Sole Proprietorship', sub: 'One owner, trading name', icon: 'user', reg: '', regRe: '', people: 'Proprietor', person: 'Proprietor', single: true },
    { id: 'huf', label: 'HUF', sub: 'Hindu Undivided Family', icon: 'users', reg: '', regRe: '', people: 'Karta and Coparceners', person: 'Karta', single: false },
    { id: 'individual', label: 'Individual', sub: 'Not carrying on a business', icon: 'user', reg: '', regRe: '', people: 'Individual', person: 'Individual', single: true },
    { id: 'trust', label: 'Trust / Society / Foundation', sub: 'Registered or unregistered', icon: 'landmark', reg: 'Registration No. (if registered)', regRe: '', people: 'Trustees / Office Bearers', person: 'Trustee' },
    { id: 'aop', label: 'AOP / BOI / Club', sub: 'Association or Body of Individuals', icon: 'users', reg: 'Registration No. (if any)', regRe: '', people: 'Members / Office Bearers', person: 'Member' },
    { id: 'govt', label: 'Government / PSU / Local Authority', sub: 'Department, undertaking, municipality', icon: 'flag', reg: 'Registration / Department code (if any)', regRe: '', people: 'Nodal Officer / Authorised Officers', person: 'Authorised Officer' },
    { id: 'foreign', label: 'Foreign / Non-resident Entity', sub: 'Registered outside India', icon: 'globe', reg: 'Foreign registration number', regRe: '', people: 'Directors / Authorised Representatives', person: 'Representative' }
  ];
  var C = {}; CONSTITUTIONS.forEach(function (c) { C[c.id] = c; });

  var ROLES = [
    { id: 'import', label: 'Importer', sub: 'Goods coming into India', icon: 'ship-in' },
    { id: 'export', label: 'Exporter', sub: 'Goods leaving India', icon: 'ship-out' },
    { id: 'both', label: 'Both', sub: 'Import and export', icon: 'both' }
  ];

  var GOODS = [
    { id: 'general', label: 'General cargo / other' },
    { id: 'food', label: 'Food, beverages, agri produce, spices' },
    { id: 'electronics', label: 'Electronics, IT, telecom, wireless' },
    { id: 'pharma', label: 'Drugs, medical devices, cosmetics' },
    { id: 'chemicals', label: 'Chemicals, hazardous / dangerous goods' },
    { id: 'metals', label: 'Metals, scrap, plastics, rubber, waste' },
    { id: 'machinery', label: 'Machinery, vehicles, used / second-hand goods' },
    { id: 'textiles', label: 'Textiles, apparel, leather, handicrafts' },
    { id: 'gems', label: 'Gems, jewellery, precious metals' },
    { id: 'restricted', label: 'Restricted / licensed / prohibited items' }
  ];

  var SCHEMES = [
    { id: 'epcg', label: 'EPCG (Export Promotion Capital Goods)' },
    { id: 'aa', label: 'Advance Authorisation / DFIA' },
    { id: 'aeo', label: 'AEO status' },
    { id: 'sez', label: 'SEZ / EOU / STPI / FTWZ unit' },
    { id: 'deferred', label: 'Deferred duty payment (Manufacturer / Eligible importer)', only: 'import' },
    { id: 'bond', label: 'Bonded warehouse / warehousing' },
    { id: 'merchant', label: 'Merchant exporter (buys from manufacturers)', only: 'export' },
    { id: 'highsea', label: 'High-sea sales, re-export or third-country trade' },
    { id: 'fta', label: 'Claims preferential duty under a trade agreement (FTA / CEPA)', only: 'import' }
  ];

  var ID_TYPES = [ // Annexure to Circular 9/2010 + Aadhaar (Circular 7/2015)
    { id: 'passport', label: 'Passport', num: 'Passport number', re: 'passport', addr: true },
    { id: 'pan', label: 'PAN card', num: 'PAN', re: 'pan', addr: false },
    { id: 'voter', label: "Voter's Identity card (EPIC)", num: 'EPIC number', re: 'epic', addr: true },
    { id: 'dl', label: 'Driving licence', num: 'Licence number', re: 'dl', addr: true },
    { id: 'aadhaar', label: 'Aadhaar (masked copy or DigiLocker)', num: 'Last 4 digits only', re: 'last4', addr: true, aadhaar: true },
    { id: 'bank', label: 'Bank account statement', num: '', re: '', addr: true },
    { id: 'ration', label: 'Ration card', num: 'Ration card number', re: '', addr: true }
  ];

  var STATES = [];
  (function () { var g = root.YV ? root.YV.GST_STATE : {}; Object.keys(g).forEach(function (k) { if (k !== '97' && k !== '99') STATES.push(g[k]); }); STATES.sort(); })();

  var HEARD = ['Google search', 'Referral from a client', 'LinkedIn', 'Existing relationship', 'Association / trade body', 'Other'];
  var TURNOVER = ['Below ₹40 lakh', '₹40 lakh – ₹1.5 crore', '₹1.5 – ₹5 crore', '₹5 – ₹25 crore', '₹25 – ₹100 crore', 'Above ₹100 crore', 'New business / not applicable'];
  var NATURE = ['Manufacturer', 'Trader / Distributor', 'Merchant exporter', 'Service provider', 'E-commerce / retail', 'Project / EPC', 'Other'];
  var MODES = ['Sea – FCL', 'Sea – LCL', 'Air', 'Road / ICD', 'Courier', 'Rail'];
  var INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

  var COMPLIANCE_Q = [
    { id: 'denied', q: 'Is the entity, or any director / partner / proprietor, on a DGFT denied-entity list, or has any IEC been suspended or cancelled?' },
    { id: 'proceedings', q: 'In the last 5 years, has the entity or any of its directors / partners faced a show-cause notice, investigation, penalty, confiscation or prosecution under the Customs Act, FEMA, GST or by DRI / DGGI?' },
    { id: 'thirdparty', q: 'Will shipments ever be cleared on behalf of another party (a different shipper or consignee from the IEC holder)?' },
    { id: 'pep', q: 'Is any director / partner / owner a politically exposed person (holds or recently held a senior public office)?' }
  ];

  /* ------------------------------------------------------------------
   * Document slots.
   * req: true  = must upload before submitting
   *      false = optional
   *      'if'  = upload if applicable (shown, not blocking)
   * ------------------------------------------------------------------ */
  function docSlots(S) {
    var c = S.constitution, role = S.role || 'import';
    var isExp = role !== 'import', isImp = role !== 'export';
    var out = [];
    var add = function (group, id, label, hint, req, o) { out.push(Object.assign({ id: id, group: group, label: label, hint: hint || '', req: req }, o || {})); };
    var G = 'Identity of the entity', R = 'Tax & trade registrations', P = 'Business premises', A = 'Authority to act', B = 'Banking', L = 'Licences & schemes', O = 'Other';
    var company = c === 'pvt' || c === 'pub' || c === 'opc';
    var hasEntityPan = c !== 'individual';

    // --- Identity of the entity (Circular 9/2010 Annexure, by constitution) ---
    if (company) {
      add(G, 'coi', 'Certificate of Incorporation', 'Issued by the Registrar of Companies (and any fresh certificate after a name change).', true);
      add(G, 'moa', 'Memorandum of Association (MoA)', 'Full copy.', true);
      add(G, 'aoa', 'Articles of Association (AoA)', 'Full copy.', true);
      add(G, 'directors_list', 'List of directors (MCA master data or Form DIR-12)', 'Recent print-out from the MCA website.', false);
    }
    if (c === 'llp') {
      add(G, 'llp_cert', 'LLP Certificate of Incorporation', '', true);
      add(G, 'llp_agreement', 'LLP Agreement (with latest amendments)', '', true);
      add(G, 'llp_partners', 'List of partners (Form 3 / Form 4 / MCA master data)', '', false);
    }
    if (c === 'partnership') {
      add(G, 'pship_reg', 'Partnership registration certificate', 'Only if the firm is registered.', 'if');
      add(G, 'pship_deed', 'Partnership Deed (with amendments)', 'Full, stamped copy.', true);
    }
    if (c === 'proprietorship') {
      add(G, 'prop_proof', 'Proof of the business in the trading name', 'Any one: GST certificate, Udyam certificate, Shops & Establishment licence, trade licence.', true);
    }
    if (c === 'huf') {
      add(G, 'huf_decl', 'HUF declaration / deed', 'Signed by the Karta and coparceners.', true);
      add(G, 'huf_list', 'List of coparceners', '', false);
    }
    if (c === 'trust' || c === 'aop') {
      add(G, 'trust_reg', c === 'trust' ? 'Registration certificate' : 'Registration certificate (if registered)', 'Trust / Society / Foundation registration.', c === 'trust' ? 'if' : 'if');
      add(G, 'trust_deed', c === 'trust' ? 'Trust deed / Society bye-laws and Memorandum' : 'Deed / agreement forming the association', 'Full copy.', true);
      add(G, 'trust_res', 'Resolution of the managing body', 'Resolving to engage a Customs Broker and naming the authorised signatory.', true);
      add(G, 'trust_12a', '12A / 80G / FCRA registration', 'If held.', false);
    }
    if (c === 'govt') {
      add(G, 'govt_letter', 'Office order / authority letter on official letterhead', 'Naming the nodal officer.', true);
    }
    if (c === 'foreign') {
      add(G, 'f_coi', 'Certificate of incorporation (apostilled / notarised)', 'English translation if in another language.', true);
      add(G, 'f_india', 'RBI / government approval for the Indian office', 'For liaison, branch or project offices.', 'if');
      add(G, 'f_rep', 'Details of the Indian representative', 'Letter naming the person in India who will sign.', true);
    }
    if (hasEntityPan) add(G, 'entity_pan', c === 'proprietorship' ? 'PAN card of the proprietor' : (company ? 'PAN allotment letter / PAN card of the company' : 'PAN card of the entity'), 'Clear, full-page copy.', c !== 'foreign');
    if (c !== 'individual' && c !== 'proprietorship' && c !== 'foreign') {
      add(G, 'utility_entity', 'Telephone bill (or other utility bill) in the entity\'s name', 'The Annexure asks for a telephone bill; an electricity or broadband bill showing the same address is a sensible substitute.', true);
    }

    // --- Tax & trade registrations ---
    add(R, 'iec_cert', 'Importer Exporter Code (IEC) certificate', 'Download from the DGFT website. Include the branch annexure if you have branches.', c !== 'govt' || true);
    if (S.ids && S.ids.gstRegistered === 'yes') {
      (S.ids.gstins || []).forEach(function (g, i) {
        var no = (g.no || '').toUpperCase();
        add(R, 'gst_' + i, 'GST registration certificate' + (no ? ' – ' + no : ' #' + (i + 1)), 'Form GST REG-06 (all pages, including the additional places of business).', true);
      });
    } else if (S.ids && S.ids.gstRegistered === 'no') {
      add(R, 'gst_exempt', 'Document supporting why GST registration is not held', 'For example a declaration or exemption note. Skip if not applicable.', 'if');
    }

    add(R, 'udyam', 'Udyam / MSME certificate', 'Optional. Upload if you are registered.', false);
    var gstMode = S.trade && S.trade.exportGst; // 'lut' | 'refund' | 'both'
    if (isExp && (gstMode === 'lut' || gstMode === 'both')) add(R, 'lut_ack', 'LUT copy - acknowledgement of Form GST RFD-11, current financial year', 'Required because you export under LUT. Upload the filed LUT with its ARN / acknowledgement.', true);

    add(B, 'cheque', 'Cancelled cheque (or bank letter confirming the account)', 'Name of the account holder and account number must be visible.', true);

    // --- Premises ---
    var prem = (S.addr && S.addr.premises) || '';
    if (prem === 'rented') {
      add(P, 'prem_rent', 'Rent / lease agreement', 'Current and signed, showing the business address and the lease period.', true);
      add(P, 'prem_owner', 'Landlord\'s ownership proof (utility bill in the landlord\'s name)', 'Latest electricity, water or gas bill, or property tax receipt, in the landlord\'s name for this property.', true);
      add(P, 'prem_noc', 'NOC from the landlord to use the premises as business address', 'Only if the lease does not already allow business use.', 'if');
    } else if (prem === 'owned') {
      add(P, 'prem_own', 'Proof of ownership of the premises', 'Any one: sale deed, property tax receipt, or latest electricity bill in the entity\'s name.', true);
    } else if (prem) {
      add(P, 'prem_other', 'Proof of address of the premises', 'A document linking the entity to this address (for example a utility bill, or a letter from the owner / co-working operator).', true);
    }

    // --- Authority to act ---
    // The authorisation letter itself (CBLR Reg. 10(a)) is generated by this form. A resolution / PoA is needed only when
    // someone other than a director / partner / proprietor will sign.
    var outsider = (S.people || []).some(function (p) { return p && p.signatory && !isPrincipal(p); });
    var T_BR = { label: 'Board resolution format', docx: 'templates/Board-Resolution-Format.docx', pdf: 'templates/Board-Resolution-Format.pdf' };
    var T_AL = { label: 'Authority letter format', docx: 'templates/Authority-Letter-Format.docx', pdf: 'templates/Authority-Letter-Format.pdf' };
    var why = outsider ? 'Required because the authorised signatory is not a director / partner. ' : 'Needed only if someone other than a director / partner will sign. ';
    if (company) add(A, 'poa_board', 'Board resolution / Power of Attorney for the authorised signatory', why + 'Authorising the signatory to deal with Customs and appoint a Customs Broker.', outsider ? true : false, { tpl: T_BR });
    if (c === 'llp') add(A, 'poa_llp', 'Resolution of partners / Power of Attorney for the authorised signatory', why, outsider ? true : false, { tpl: T_AL });
    if (c === 'partnership') add(A, 'poa_pship', 'Power of Attorney to the partner / employee who will sign', why + 'If a partner signs, a letter from all partners is acceptable.', outsider ? true : false, { tpl: T_AL });
    if (c === 'huf' || c === 'trust' || c === 'aop') add(A, 'poa_other', 'Authority letter / resolution for the authorised signatory', why, outsider ? true : false, { tpl: T_AL });
    if (c === 'foreign') add(A, 'poa_foreign', 'Board resolution / Power of Attorney (apostilled / notarised)', '', true, { tpl: T_BR });
    if (c === 'govt') add(A, 'poa_govt', 'Authorisation of the officer to sign Customs documents', '', true);

    return out;
  }

  // People who need an Annexure-style ID proof pack (two documents) — see Circular 9/2010 para 6.
  function personNeedsId() { return true; }          // every director / partner / proprietor / signatory: ID + photo
  // Principals = owners / directors / partners. Others (company secretary, separate authorised signatories) are not.
  function isPrincipal(p) { return !/^(Authorised|Company Secretary)/.test((p && p.role) || ''); }

  function personRoles(S) {
    var c = C[S.constitution] || {};
    var r = {
      pvt: ['Director', 'Managing Director', 'Whole-time Director', 'Company Secretary', 'Authorised Signatory (non-director)'],
      pub: ['Director', 'Managing Director', 'Whole-time Director', 'Company Secretary', 'Authorised Signatory (non-director)'],
      opc: ['Director', 'Member / Nominee', 'Authorised Signatory (non-director)'],
      llp: ['Designated Partner', 'Partner', 'Authorised Signatory (non-partner)'],
      partnership: ['Managing Partner', 'Partner', 'Authorised Signatory (non-partner)'],
      proprietorship: ['Proprietor'],
      individual: ['Individual'],
      huf: ['Karta', 'Coparcener', 'Authorised Signatory'],
      trust: ['Managing Trustee', 'Trustee', 'Secretary / Office Bearer', 'Authorised Signatory'],
      aop: ['Member / Office Bearer', 'Authorised Signatory'],
      govt: ['Nodal Officer', 'Authorised Officer'],
      foreign: ['Director', 'Authorised Representative in India', 'Authorised Signatory']
    }[S.constitution] || ['Authorised Signatory'];
    return r;
  }

  root.YS = { CONSTITUTIONS: CONSTITUTIONS, C: C, ROLES: ROLES, GOODS: GOODS, SCHEMES: SCHEMES, ID_TYPES: ID_TYPES, STATES: STATES, HEARD: HEARD, TURNOVER: TURNOVER, NATURE: NATURE, MODES: MODES, INCOTERMS: INCOTERMS, COMPLIANCE_Q: COMPLIANCE_Q, docSlots: docSlots, personNeedsId: personNeedsId, isPrincipal: isPrincipal, personRoles: personRoles };
  if (typeof module === 'object' && module.exports) module.exports = root.YS;
})(typeof self !== 'undefined' ? self : this);
