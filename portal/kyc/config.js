/* Client-side settings. Edit this file to change company details used in the form and PDF pack.
 * Nothing secret goes here — API keys live in Cloudflare (see SETUP.md). */
window.YAM_CFG = {
  api: '/api/onboarding',
  company: {
    name: 'YAM Logistics Pvt. Ltd.',
    short: 'YAM Logistics',
    licence: 'R-7/92',                        // Customs Broker licence number (from your CBLR licence)
    cin: 'U74899DL1987PTC027852',
    pan: 'AAACH0681D',
    address: ['E-51, Kalkaji', 'New Delhi – 110019', 'India'],
    phone: '+91 11 4160 3301 / 02',
    email: 'queries@yamlogistics.com',
    web: 'www.yamlogistics.com',
    courierTo: 'YAM Logistics Pvt. Ltd., E-51, Kalkaji, New Delhi – 110019 (Attn: KYC Desk)',
    logoUrl: '/yam-logo.svg',                 // optional; falls back to a text wordmark if the file is missing
    termsUrl: ''                              // link to YAM's standard trading terms; leave '' to hide that checkbox
  },
  brand: { blue: '#0A6CC2', deep: '#0B2A4A', sun: '#FFC93C' },
  limits: { fileMB: 10, totalMB: 60, maxFilesPerSlot: 6 },
  noticeDays: 7,                              // "we will inform you within N days of any change" in the client's undertaking
  ports: ['Delhi Air Cargo (IGI)', 'ICD Tughlakabad (Delhi)', 'ICD Dadri', 'ICD Patparganj', 'Mumbai Air Cargo (Sahar)', 'JNPT / Nhava Sheva', 'Mundra', 'Pipavav', 'Chennai', 'Kolkata', 'Other']
};
