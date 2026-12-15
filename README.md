# The 2027 Global Marketing Calendar: live lead-magnet site

A fast, mobile-first, static website (plain HTML, CSS and JavaScript, no frameworks and no build step) that turns Vraj Shah's 30-page PDF into an interactive calendar with a lead form.

- **123 dated occasions** across 8 regions, all free to browse (month tabs, region and industry filters, search)
- **"Start promoting now"** and **"Coming up next"** panels, computed from today's date and each playbook's lead time
- **48 playbooks**: 3 free to read, the other 45 unlock after the lead form (plus the checklist and the hooks swipe file)
- **Lead form** that saves to a Google Sheet (Apps Script), unlocks the content, and downloads the PDF
- **Meta Pixel + GA4**, UTM and referrer capture, all driven from one file: `config.js`

## What is in the folder

```
calendar-site/
├── index.html              the page
├── styles.css              design, matched to the Vraj Shah portfolio (mono, Bricolage Grotesque)
├── app.js                  calendar explorer, playbook dialog, lead form, unlock logic
├── track.js                Meta Pixel / GA4 loaders, UTM + referrer capture, event helpers
├── config.js               THE one file you edit: Pixel ID, GA4 ID, lead endpoint (placeholders now)
├── data.js                 public data: 123 occasions, 48 playbook summaries, 3 free playbooks
├── vault.js                full playbook text + checklist + hooks; loaded only after the form is submitted
├── favicon.ico
├── .nojekyll               tells GitHub Pages to serve the files as they are
├── assets/
│   ├── 2027-Global-Marketing-Calendar-Vraj-Shah.pdf   the download
│   ├── og-image.png        1200x630 social preview
│   ├── favicon.svg, favicon-32.png, apple-touch-icon.png
│   └── fonts/              legacy Fraunces + Inter files (the page loads Bricolage Grotesque, Instrument Sans and DM Mono the same way as the portfolio)
├── apps-script/Code.gs     Google Apps Script that writes leads to a Sheet
└── tools/
    ├── build_data.py       regenerates data.js and vault.js from the PDF source (data.py)
    └── og-template.html    the design the OG image was rendered from
```

## Preview it locally

```bash
cd calendar-site
python3 -m http.server 8000
# open http://localhost:8000
```

Handy URL options while testing:

| Add to the URL | What it does |
| --- | --- |
| `?today=2027-10-01` | Pretends today is that date, so you can see how "Start promoting now" changes through the year |
| `?debug=1` | Logs every tracking event and the lead payload in the browser console, and turns on GA4 DebugView |
| `?utm_source=meta&utm_medium=paid_social&utm_campaign=test` | Simulates an ad click so you can check attribution |

To reset the "unlocked" state, clear the site's local storage (DevTools > Application > Local Storage) or use a private window.

## Deploy on GitHub Pages

1. Create a new public repository on GitHub, for example `2027-marketing-calendar`.
2. Put the **contents** of this folder in the root of the repo (so `index.html` sits at the top level) and push to `main`.
3. In the repo go to **Settings > Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then Save.
4. After a minute the site is live at `https://<your-username>.github.io/<repo-name>/`.
5. **Update the social-preview URLs.** `index.html` currently uses the placeholder `https://lifofvraj.github.io/2027-marketing-calendar/` in the `canonical`, `og:url`, `og:image` and `twitter:image` tags. If your final address differs, replace it everywhere:

   ```bash
   sed -i 's#https://lifofvraj.github.io/2027-marketing-calendar/#https://YOUR-USER.github.io/YOUR-REPO/#g' index.html
   ```

   Then check the preview with the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) (click "Scrape Again" after any change).

All paths in the site are relative, so it works both at `user.github.io/repo/` and on a custom domain.

## Set the Pixel ID, GA4 ID and lead endpoint

Open `config.js` and fill in the three values:

```js
META_PIXEL_ID: "123456789012345",                      // Events Manager > Data sources > your Pixel
GA4_MEASUREMENT_ID: "G-ABCDE12345",                    // GA4 > Admin > Data streams > Web
LEAD_ENDPOINT: "https://script.google.com/macros/s/.../exec",   // from the Apps Script step below
```

- A tracker whose ID is empty is **never loaded**: no script request, no cookies.
- With `LEAD_ENDPOINT` empty the form still unlocks the content and downloads the PDF, but nothing is saved anywhere (demo mode).

### What gets tracked

| Action | Meta Pixel | GA4 |
| --- | --- | --- |
| Page load | `PageView` | `page_view` |
| Open a playbook (free or locked) | `ViewContent` (content_name, content_category = month) | `playbook_open` (playbook_id, playbook_name, month, locked) |
| Submit the lead form | `Lead` (with an eventID you can reuse for the Conversions API) | `generate_lead` (industry, country, wants_audit) |
| PDF download starts | custom `DownloadPDF` | `file_download` (file_name, file_extension, link_url) |
| Use a filter, search or month tab | n/a | `filter_used` (filter_type, filter_value, results_count) |
| Scroll 25 / 50 / 75 / 100% | n/a | `scroll_depth` (percent_scrolled) |
| Click Instagram / portfolio / copy "AUDIT" | custom `CTAClick` | `cta_click` |

In GA4, mark `generate_lead` as a **key event** (Admin > Events). In Meta, use `Lead` as your campaign's conversion event.

### Which ad or source did each lead come from?

The site reads `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `fbclid`, `gclid` and the referrer when someone lands, and sends them with the lead (last touch, plus a 30-day first-touch copy). The sheet also gets a **Source (best guess)** column: the UTM source, otherwise the referring site, otherwise "direct".

In Meta Ads Manager, add this to the ad's **URL parameters** field so every ad is labelled automatically:

```
utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{adset.name}}
```

## Google Sheet + Apps Script (saves the leads)

1. Create a new Google Sheet, for example "2027 Calendar Leads".
2. In the sheet choose **Extensions > Apps Script**. Delete the sample code and paste in everything from `apps-script/Code.gs`. Save.
3. (Optional) Choose the function `setup` and press **Run** once. It asks for permission, then creates a "Leads" tab with the header row. If you skip this, the tab is created when the first lead arrives.
4. Click **Deploy > New deployment**, then the gear icon > **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and approve the permissions.
5. Copy the **Web app URL** (it ends in `/exec`) into `LEAD_ENDPOINT` in `config.js`.
6. Test the endpoint from a terminal (the `-L` matters, Apps Script answers with a redirect):

   ```bash
   curl -L -X POST -H "Content-Type: text/plain" \
     --data '{"name":"Test","email":"test@example.com","business":"Test Co","industry":"Other","country":"India"}' \
     "https://script.google.com/macros/s/XXXX/exec"
   ```

   You should see `{"ok":true}` and a new row in the sheet. Opening the URL in a browser shows a small "ok" message.
7. **If you edit Code.gs later**, use **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The URL stays the same.
8. Optional: put your own address in `NOTIFY_EMAIL` at the top of Code.gs to get an email per lead.

**Why "no-cors" and text/plain?** Browsers refuse cross-origin POSTs that need a CORS preflight, and Apps Script web apps cannot answer a preflight. So the site sends the JSON with `mode: "no-cors"` and `Content-Type: text/plain` (a "simple" request that needs no preflight). The body is still JSON and Code.gs parses it. The browser cannot read the reply, so the page treats "request sent" as success. If the network fails, the lead is kept in the visitor's browser and retried on their next visit.

## Verify the tracking

**Meta Pixel**
1. Install the **Meta Pixel Helper** Chrome extension and open the live site. It should show your Pixel with a green tick and a `PageView`.
2. In **Events Manager > your Pixel > Test events**, enter the site URL and open it from there. Open a playbook (`ViewContent`), then submit the form with a test email (`Lead` and `DownloadPDF`).
3. The Pixel Helper also confirms `Lead` fires **after** you submit, not on page load.

**GA4**
1. Open the site with `?debug=1` added to the URL.
2. In GA4 go to **Admin > DebugView**. Your device should appear, with events appearing in real time: `page_view`, `filter_used`, `playbook_open`, `scroll_depth`, `generate_lead`, `file_download`.
3. Also check **Reports > Realtime** to see the visit, and its source/medium once your UTM links are in use.

**Without any extension**, open the browser console on `?debug=1`: every event is logged as `[track] ...`.

## How the content gate works (and its limits)

- All 123 dates are always visible. Three playbooks (Valentine's Day, Mother's Day, Halloween) are fully readable. The others show their date, lead time and the first ad's objective and format, with the rest locked.
- Submitting the form saves `cal_unlocked_v1` in the visitor's local storage, loads `vault.js` (the locked text), and starts the PDF download. They stay unlocked on return visits.
- **This is a "soft" gate.** The locked text is not in the page until the form is submitted, but `vault.js` and the PDF are still public files on GitHub Pages, so anyone who knows the URL can open them. That is normal for a lead magnet on static hosting. A real paywall needs a server.
- To change which playbooks are free, edit `FREE` in `tools/build_data.py` and run `python3 tools/build_data.py /path/to/lead-magnet/src`.

## Privacy and consent

The form includes a short privacy note. If you will advertise to people in the EU, UK or other regions that require cookie consent, add a consent banner before switching on the Pixel and GA4 (or use a consent-management tool), and update the privacy line in `index.html` to match. Nothing here stores the visitor's email on their device: local storage only holds an "unlocked" flag and their name, and a lead is queued locally only if sending failed.

## Placeholders to replace

- `META_PIXEL_ID`, `GA4_MEASUREMENT_ID`, `LEAD_ENDPOINT` in `config.js` (all empty now)
- the site address in `index.html` social tags (`https://lifofvraj.github.io/2027-marketing-calendar/` is a guess)
- no phone number or email appears anywhere on purpose; the call to action is an Instagram DM saying "AUDIT"

## Updating the data or the PDF

- New PDF: replace `assets/2027-Global-Marketing-Calendar-Vraj-Shah.pdf` (keep the file name, or change `PDF_PATH` and `PDF_FILE_NAME` in `config.js`).
- New dates or playbook text: edit `data.py` in the lead-magnet source and re-run `tools/build_data.py`. It rewrites `data.js` and `vault.js`.
- Dates marked **Tentative** (moon-dependent) or **Approx / TBA** keep those labels on the site, in the same way as in the PDF.
