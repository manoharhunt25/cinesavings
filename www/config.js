/* Cinesavings build configuration.
   googleClientId: an OAuth 2.0 "Web application" client ID from Google Cloud Console with the Gmail API enabled.
   Leave empty to ship without Gmail sync (users can still import/export data). See docs/GMAIL_SETUP.md. */
window.CS_CONFIG = {
  googleClientId: '850075305105-c6jlfg8stqndsjdo71j4hcmkbvjpsnfb.apps.googleusercontent.com',

  // Premium auditoriums at your theaters, used to detect format on new tickets.
  // Example: 'AMC Riverside 16|1': 'IMAX', 'AMC Riverside 16|12': 'Dolby Cinema'
  premiumAuditoriums: {}
};
