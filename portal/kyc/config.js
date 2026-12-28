/* Client-side settings. Edit this file to change company details used in the form and PDF pack.
 * Nothing secret goes here — API keys live in Cloudflare (see SETUP.md). */
// The two YAM offices (address, licence number, Customs addressee) are in formats.js, OFFICES.
window.YAM_CFG = {
  api: '/api/onboarding',
  company: {
    name: 'YAM Logistics Pvt. Ltd.',
    short: 'YAM Logistics',
    cin: 'U74899DL1987PTC027852',
    pan: 'AAACH0681D',
    phone: '+91 11 4160 3301 / 02',
    email: 'queries@yamlogistics.com',
    web: 'www.yamlogistics.com',
    termsUrl: ''                              // link to YAM's standard trading terms; leave '' to hide that checkbox
  },
  brand: { blue: '#0A6CC2', deep: '#0B2A4A', sun: '#FFC93C' },
  limits: { fileMB: 10, totalMB: 60, maxFilesPerSlot: 6 },
  partnersWhoSign: 1,                         // partnership and LLP: how many partners must sign the papers (1 or 2)
  ports: ['Delhi Air Cargo (IGI)', 'ICD Tughlakabad (Delhi)', 'ICD Dadri', 'ICD Patparganj', 'Mumbai Air Cargo (Sahar)', 'JNPT / Nhava Sheva', 'Mundra', 'Pipavav', 'Chennai', 'Kolkata', 'Other']
};
