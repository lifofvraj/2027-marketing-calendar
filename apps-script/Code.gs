/**
 * Lead capture for "The 2027 Global Marketing Calendar".
 * Receives the JSON the website POSTs and appends one row per lead to a Google Sheet.
 *
 * WHY THE SITE SENDS text/plain: browsers block cross-origin POSTs that need a CORS "preflight",
 * and Apps Script web apps cannot answer one (no doOptions). The site therefore sends the JSON as a
 * "simple" request (mode: "no-cors", Content-Type: text/plain). The body is still JSON, which we parse below.
 * The browser cannot read the reply (it is opaque), so the page treats "request sent" as success.
 *
 * Setup: see README.md > "Google Sheet + Apps Script".
 */

var SHEET_NAME = "Leads";        // tab name; created automatically
var NOTIFY_EMAIL = "";            // optional: your own address to get an email per lead. Leave "" to skip.
var SPREADSHEET_ID = "";          // leave "" if this script was created from the sheet (Extensions > Apps Script)

// [column title, key in the posted JSON]
var COLUMNS = [
  ["Received at", "_received"],
  ["Submitted at (browser)", "timestamp"],
  ["Name", "name"],
  ["Email", "email"],
  ["Business", "business"],
  ["Industry", "industry"],
  ["Country", "country"],
  ["Instagram", "instagram"],
  ["Wants free audit", "audit_requested"],
  ["Source (best guess)", "source_guess"],
  ["utm_source", "utm_source"],
  ["utm_medium", "utm_medium"],
  ["utm_campaign", "utm_campaign"],
  ["utm_term", "utm_term"],
  ["utm_content", "utm_content"],
  ["fbclid", "fbclid"],
  ["gclid", "gclid"],
  ["Referrer", "referrer"],
  ["Landing page", "landing_page"],
  ["First-touch source", "first_touch_source"],
  ["First-touch medium", "first_touch_medium"],
  ["First-touch campaign", "first_touch_campaign"],
  ["Page URL", "page_url"],
  ["Language", "language"],
  ["User agent", "user_agent"],
  ["Event ID (Pixel dedupe)", "event_id"],
  ["Lead source tag", "source"]
];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // avoids two simultaneous leads overwriting the same row
  try {
    var data = parseBody_(e);
    if (!data || !data.email) return json_({ ok: false, error: "missing email" });

    data._received = new Date();
    var sheet = getSheet_();
    var row = COLUMNS.map(function (c) { return clean_(data[c[1]]); });
    sheet.appendRow(row);

    if (NOTIFY_EMAIL) {
      MailApp.sendEmail(NOTIFY_EMAIL, "New calendar lead: " + clean_(data.name) + " (" + clean_(data.business) + ")",
        COLUMNS.map(function (c) { return c[0] + ": " + clean_(data[c[1]]); }).join("\n"));
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Visiting the /exec URL in a browser shows this, which is a handy "is it deployed?" check.
function doGet() {
  return json_({ ok: true, service: "2027 calendar lead capture", time: new Date().toISOString() });
}

// Optional: run once from the editor (Run > setup) to create the Leads tab with a header row.
function setup() { getSheet_(); }

function parseBody_(e) {
  if (e && e.postData && e.postData.contents) {
    try { return JSON.parse(e.postData.contents); } catch (x) { /* fall through to form fields */ }
  }
  return (e && e.parameter) ? e.parameter : null;
}

function getSheet_() {
  var ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS.map(function (c) { return c[0]; }));
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight("bold");
  }
  return sheet;
}

// Stops spreadsheet formula injection (a value like =HYPERLINK(...)) and keeps cells to a sane size.
function clean_(v) {
  if (v === undefined || v === null) return "";
  if (v instanceof Date) return v;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  var s = String(v).slice(0, 500);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
