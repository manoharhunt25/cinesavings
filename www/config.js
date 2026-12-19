/* Cinesavings build configuration.
   googleClientId: an OAuth 2.0 "Web application" client ID from Google Cloud Console with the Gmail API enabled.
   Leave empty to ship without Gmail sync (users can still import/export data). See docs/GMAIL_SETUP.md. */
window.CS_CONFIG = {
  googleClientId: '850075305105-c6jlfg8stqndsjdo71j4hcmkbvjpsnfb.apps.googleusercontent.com',

  // AMC Stubs A-List plan history (monthly price before tax, and reservations per Friday-to-Thursday week).
  // Used as your membership history unless you change prices in Settings.
  alistPlan: {
    prices: [
      { from: '2022-08', fee: 22.95, note: '45 states + D.C.; 3 movies a week' },
      { from: '2025-05', fee: 25.99, note: 'From May 7, 2025: 48 states + D.C.; 4 movies a week' },
      { from: '2026-07', fee: 27.99, note: 'From July 15, 2026: 48 states + D.C.; 4 movies a week' }
    ],
    weeklyLimit: [
      { from: '2022-08-01', limit: 3 },
      { from: '2025-05-07', limit: 4 }
    ]
  },

  // Premium auditoriums, keyed '<theatre as printed on the receipt>|<auditorium number>'.
  // AMC order emails don't name the format, so this table (plus formats you correct in the app,
  // which it learns per auditorium) decides IMAX / Dolby Cinema / PLF. Add your theaters here.
  premiumAuditoriums: {
    'AMC Easton Town Center 30|14': 'IMAX',
    'AMC Easton Town Center 30|16': 'Dolby Cinema',
    'AMC Edwardsville 12|9': 'Dolby Cinema',
    'AMC Grand Prairie 18|10': 'IMAX',
    'AMC Hawthorn 12|1': 'Dolby Cinema',
    'AMC Jersey Gardens 20|11': 'IMAX',
    'AMC Lincoln Square 13|1': 'IMAX',
    'AMC Naperville 16|1': 'Dolby Cinema',
    'AMC Naperville 16|9': 'IMAX',
    'AMC River East 21|10': 'Dolby Cinema',
    'AMC River East 21|12': 'Premium (PLF)',
    'AMC South Barrington 24|15': 'Dolby Cinema',
    'AMC South Barrington 24|16': 'IMAX',
    'AMC Streets Of St Charles 8|6': 'Dolby Cinema',
    'AMC Streets of Woodfield 20|15': 'IMAX',
    'AMC Waterfront 22|13': 'IMAX'
  }
};
