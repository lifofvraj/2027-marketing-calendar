/*
 * ONE place to configure the site. Everything here is a placeholder until you fill it in.
 * - Leave an ID empty ("") and that tracker is NOT loaded at all.
 * - Leave LEAD_ENDPOINT empty and the form still unlocks the content and the PDF,
 *   but nothing is sent anywhere (demo mode). See README.md for the Apps Script setup.
 */
window.CONFIG = {
  // Meta Pixel ID, digits only. Events Manager > Data sources > your Pixel. Example: "123456789012345"
  META_PIXEL_ID: "",

  // Google Analytics 4 Measurement ID. GA4 > Admin > Data streams > Web. Example: "G-ABCDE12345"
  GA4_MEASUREMENT_ID: "",

  // Google Apps Script web app URL ("/exec" link) that appends each lead to your Google Sheet.
  // Example: "https://script.google.com/macros/s/AKfycb.../exec"
  LEAD_ENDPOINT: "",

  // The downloadable PDF (already copied into this folder).
  PDF_PATH: "assets/2027-Global-Marketing-Calendar-Vraj-Shah.pdf",
  PDF_FILE_NAME: "2027-Global-Marketing-Calendar-Vraj-Shah.pdf",

  // Links used in the "Want this done for you?" section.
  PORTFOLIO_URL: "https://lifofvraj.github.io/portfolio/",
  INSTAGRAM_URL: "https://www.instagram.com/lifeofvraj/",
  INSTAGRAM_HANDLE: "@lifeofvraj",

  // Tag stored in the sheet so you can tell this form apart from any other lead source.
  LEAD_SOURCE: "2027-global-marketing-calendar",

  // true = log every tracking event and lead payload to the browser console. Also on with ?debug=1
  DEBUG: false
};
