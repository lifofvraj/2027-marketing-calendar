/* Tracking layer: loads Meta Pixel / GA4 only when their IDs are set in config.js,
   captures UTM + referrer, and exposes window.Track for app.js. */
(function () {
  "use strict";
  var C = window.CONFIG || {};
  var qs = new URLSearchParams(location.search);
  var DEBUG = !!C.DEBUG || qs.get("debug") === "1";
  var PIXEL = String(C.META_PIXEL_ID || "").replace(/\D/g, "");
  var GA = String(C.GA4_MEASUREMENT_ID || "").trim();
  if (GA && !/^G-[A-Z0-9]+$/i.test(GA)) GA = "";

  function log() { if (DEBUG && window.console) console.log.apply(console, ["[track]"].concat([].slice.call(arguments))); }

  /* ---------- attribution: UTM, click ids, referrer ---------- */
  var KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"];
  var FT_KEY = "cal_first_touch", LT_KEY = "cal_last_touch", MAX_AGE = 30 * 864e5;
  function store(kind) { try { return window[kind]; } catch (e) { return null; } }
  function read(st, k) { try { return JSON.parse(st.getItem(k) || "null"); } catch (e) { return null; } }
  function write(st, k, v) { try { st.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function currentTouch() {
    var t = { ts: Date.now(), landing_page: location.origin + location.pathname };
    var has = false;
    KEYS.forEach(function (k) { var v = qs.get(k); if (v) { t[k] = v.slice(0, 200); has = true; } });
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer) : ""; } catch (e) {}
    t.referrer = ref && ref.hostname !== location.hostname ? ref.origin + ref.pathname : "";
    t.has_params = has;
    return t;
  }
  var cur = currentTouch();
  var ls = store("localStorage"), ss = store("sessionStorage");
  var first = ls && read(ls, FT_KEY);
  if (!first || Date.now() - first.ts > MAX_AGE) { first = cur; if (ls) write(ls, FT_KEY, first); }
  var last = ss && read(ss, LT_KEY);
  if (cur.has_params || cur.referrer || !last) { last = cur; if (ss) write(ss, LT_KEY, last); }

  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function attribution() {
    var a = {};
    KEYS.forEach(function (k) { a[k] = last[k] || ""; });
    a.referrer = last.referrer || first.referrer || "";
    a.landing_page = last.landing_page || "";
    a.source_guess = a.utm_source || host(a.referrer) || "direct";
    a.first_touch_source = first.utm_source || host(first.referrer) || "direct";
    a.first_touch_medium = first.utm_medium || "";
    a.first_touch_campaign = first.utm_campaign || "";
    return a;
  }

  /* ---------- Meta Pixel ---------- */
  if (PIXEL) {
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", PIXEL);
  }

  /* ---------- GA4 ---------- */
  if (GA) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA, { send_page_view: false });
    var gs = document.createElement("script"); gs.async = true;
    gs.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA);
    document.head.appendChild(gs);
  }

  function ga(name, params) { if (GA && window.gtag) window.gtag("event", name, params || {}); }
  function fb(kind, name, params, opts) {
    if (!PIXEL || !window.fbq) return;
    if (opts) window.fbq(kind, name, params || {}, opts); else window.fbq(kind, name, params || {});
  }
  function eventId() { return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  var T = {
    enabled: { pixel: !!PIXEL, ga4: !!GA },
    attribution: attribution,
    eventId: eventId,
    pageView: function () {
      log("PageView / page_view");
      fb("track", "PageView");
      ga("page_view", { page_title: document.title, page_location: location.href, page_referrer: last.referrer || "" });
    },
    playbookOpen: function (p) {
      var month = p.month || "";
      log("ViewContent / playbook_open", p);
      fb("track", "ViewContent", { content_name: p.name, content_ids: [p.id], content_category: month, content_type: "playbook" });
      ga("playbook_open", { playbook_id: p.id, playbook_name: p.name, month: month, locked: !!p.locked });
    },
    lead: function (info) {
      var id = info.eventId || eventId();
      log("Lead / generate_lead", info);
      fb("track", "Lead", { content_name: "2027 Global Marketing Calendar", content_category: info.industry || "", wants_audit: !!info.audit }, { eventID: id });
      ga("generate_lead", { lead_source: "calendar_pdf", industry: info.industry || "", country: info.country || "", wants_audit: !!info.audit });
      return id;
    },
    download: function (file) {
      log("DownloadPDF / file_download", file);
      fb("trackCustom", "DownloadPDF", { content_name: file.name });
      ga("file_download", { file_name: file.name, file_extension: "pdf", link_url: file.url });
    },
    filter: function (type, value, results) {
      log("filter_used", type, value, results);
      ga("filter_used", { filter_type: type, filter_value: String(value).slice(0, 60), results_count: results });
    },
    scroll: function (pct) { log("scroll_depth", pct); ga("scroll_depth", { percent_scrolled: pct }); },
    cta: function (name) {
      log("cta_click", name);
      fb("trackCustom", "CTAClick", { cta: name });
      ga("cta_click", { cta: name });
    }
  };
  window.Track = T;
  window.Track.debug = DEBUG;
})();
