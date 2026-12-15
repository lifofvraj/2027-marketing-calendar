/* The 2027 Global Marketing Calendar: interactive explorer, soft-gated playbooks, lead form. Plain JS, no libraries. */
(function () {
  "use strict";
  var C = window.CONFIG || {}, D = window.CAL_DATA, T = window.Track || {};
  if (!D) { console.error("data.js failed to load"); return; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var UNLOCK_KEY = "cal_unlocked_v1", QUEUE_KEY = "cal_lead_queue";

  /* ---------- dates ---------- */
  function parse(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dayNum(d) { return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function diff(a, b) { return dayNum(b) - dayNum(a); }
  function fmt(d) { return MON[d.getMonth()] + " " + d.getDate() + (d.getFullYear() !== 2027 && d.getFullYear() !== today.getFullYear() ? ", " + d.getFullYear() : ""); }
  function rel(n) { if (n === 0) return "today"; if (n === 1) return "tomorrow"; if (n < 0) return Math.abs(n) + " days ago"; if (n <= 60) return "in " + n + " days"; return "in " + Math.round(n / 7) + " weeks"; }
  var qs = new URLSearchParams(location.search);
  var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var previewDate = false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(qs.get("today") || "")) { today = parse(qs.get("today")); previewDate = true; }

  /* ---------- data indexes ---------- */
  var months = D.months, monthBy = {}, evBy = {}, playBy = {}, regBy = {}, indBy = {};
  months.forEach(function (m) { monthBy[m.n] = m; });
  D.regions.forEach(function (r) { regBy[r.k] = r; });
  D.industries.forEach(function (i) { indBy[i.k] = i; });
  D.events.forEach(function (e) { e.sd = parse(e.s); e.ed = parse(e.e); evBy[e.id] = e; });
  D.plays.forEach(function (p) { p.ad = parse(p.a); p.psd = parse(p.ps); p.ped = parse(p.pe); playBy[p.id] = p; });

  function ink(hex) { var n = parseInt(hex.slice(1), 16), k = 0.68; return "#" + [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { return ("0" + Math.round(v * k).toString(16)).slice(-2); }).join(""); }
  function accStyle(m) { return "--acc:" + m.accent + ";--soft:" + m.soft + ";--acc-ink:" + ink(m.accent); }
  function pills(rs) { return rs.map(function (r) { return '<span class="pill"><i style="background:' + regBy[r].c + '"></i>' + esc(regBy[r].n) + "</span>"; }).join(" "); }
  function flag(f) { return f === "t" ? '<span class="flag t">Tentative</span>' : f === "a" ? '<span class="flag a">Approx / TBA</span>' : ""; }

  /* ---------- state ---------- */
  var state = { month: 1, prevMonth: null, regions: [], industry: "", q: "", onlyPlay: false, incUnlinked: false, unlocked: false, name: "", showAllNow: false, pending: null };
  (function () {
    var y = today.getFullYear();
    state.month = y === 2027 ? today.getMonth() + 1 : (y < 2027 ? 1 : 12);
    try { var u = JSON.parse(localStorage.getItem(UNLOCK_KEY) || "null"); if (u && u.ok) { state.unlocked = true; state.name = u.name || ""; } } catch (e) {}
  })();

  /* ---------- filtering ---------- */
  function playMatches(p) {
    if (state.regions.length && !p.r.some(function (r) { return state.regions.indexOf(r) > -1; })) return false;
    if (state.industry && p.ind.indexOf(state.industry) < 0) return false;
    return true;
  }
  function evMatches(e, ignoreSearch) {
    if (state.regions.length && !e.r.some(function (r) { return state.regions.indexOf(r) > -1; })) return false;
    if (state.industry) {
      if (e.p.length) { if (!e.p.some(function (id) { return playBy[id].ind.indexOf(state.industry) > -1; })) return false; }
      else if (!state.incUnlinked) return false;
    }
    if (state.onlyPlay && !e.p.length) return false;
    if (!ignoreSearch && state.q) {
      var hay = (e.name + " " + e.label + " " + monthBy[e.m].name + " " + e.r.map(function (r) { return regBy[r].n; }).join(" ") + " " + e.p.map(function (id) { return playBy[id].name; }).join(" ")).toLowerCase();
      if (state.q.toLowerCase().split(/\s+/).some(function (w) { return w && hay.indexOf(w) < 0; })) return false;
    }
    return true;
  }
  function filtered() { return D.events.filter(function (e) { return evMatches(e); }); }
  function anyFilter() { return !!(state.regions.length || state.industry || state.q || state.onlyPlay); }

  /* ---------- play status vs today ---------- */
  function playStatus(p) {
    if (p.ped < today) return "past";
    if (p.psd <= today) return "active";
    if (diff(today, p.psd) <= 21) return "soon";
    return "later";
  }

  /* ---------- "start promoting now" + "coming up next" ---------- */
  function renderNow() {
    var el = $("#now");
    var plays = D.plays.filter(function (p) { return playMatches(p); });
    var list = plays.filter(function (p) { var s = playStatus(p); return s === "active" || s === "soon"; });
    list.sort(function (a, b) {
      var sa = playStatus(a) === "active" ? 0 : 1, sb = playStatus(b) === "active" ? 0 : 1;
      if (sa !== sb) return sa - sb;
      var fa = a.ad >= today ? 0 : 1, fb = b.ad >= today ? 0 : 1;
      if (fa !== fb) return fa - fb;
      return (fa ? a.ped - b.ped : a.ad - b.ad);
    });
    var shown = state.showAllNow ? list : list.slice(0, 4);
    var upcoming = D.events.filter(function (e) {
      return evMatches(e, true) && e.ed >= today && diff(e.sd, e.ed) <= 9;
    }).sort(function (a, b) { return a.sd - b.sd; }).slice(0, 4);

    var h = '<section class="now-card" aria-labelledby="nowH1"><h3 id="nowH1"><span class="pulse" aria-hidden="true"></span>Start promoting now</h3><p class="now-sub">Based on ' + (previewDate ? "the preview date " : "today, ") + esc(today.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })) + ", and each playbook's lead time.</p>";
    if (!list.length) {
      h += '<p class="now-empty">' + (today > parse("2027-12-31") ? "That's a wrap on 2027. Download the PDF to plan your next year." : "Nothing needs a start today for this filter. Check “Coming up next” and plan ahead.") + "</p>";
    } else {
      h += '<ul class="now-list">' + shown.map(function (p) {
        var st = playStatus(p), m = monthBy[p.m], b, s;
        if (st === "active") {
          b = '<span class="ni-b">Start now</span>';
          s = p.ad >= today ? "Promotion window opened " + fmt(p.psd) + " · key date " + fmt(p.ad) + " (" + rel(diff(today, p.ad)) + ")" : "In season now · runs to " + fmt(p.ped);
        } else {
          b = '<span class="ni-b soon">Starts ' + rel(diff(today, p.psd)) + "</span>";
          s = "Begin on " + fmt(p.psd) + " · key date " + fmt(p.ad);
        }
        return '<li><button class="now-item" type="button" data-play="' + p.id + '" style="' + accStyle(m) + '"><span class="ni-t">' + esc(p.name) + (p.f ? flag(p.f) : "") + '</span>' + b + '<span class="ni-s">' + esc(s) + "</span></button></li>";
      }).join("") + "</ul>";
      if (list.length > 4) h += '<p class="now-more"><button class="linkbtn" type="button" id="nowMore" aria-expanded="' + state.showAllNow + '">' + (state.showAllNow ? "Show fewer" : "Show all " + list.length) + "</button></p>";
    }
    h += '</section><section class="now-card soft" aria-labelledby="nowH2"><h3 id="nowH2">Coming up next</h3><p class="now-sub">The next dates on the calendar' + (anyFilter() && (state.regions.length || state.industry) ? " for your filters" : "") + ".</p>";
    if (!upcoming.length) h += '<p class="now-empty">No upcoming dates left for this filter.</p>';
    else h += '<ul class="now-list">' + upcoming.map(function (e) {
      var m = monthBy[e.m], n = diff(today, e.sd);
      return '<li><button class="now-item" type="button" data-ev="' + e.id + '" style="' + accStyle(m) + '"><span class="ni-t">' + esc(e.name) + flag(e.f) + '</span><span class="ni-b d">' + (e.p.length ? "Playbook" : "Date") + '</span><span class="ni-s">' + esc(e.label) + " · " + (n <= 0 ? "on now" : rel(n)) + "</span></button></li>";
    }).join("") + "</ul>";
    h += "</section>";
    el.innerHTML = h;
  }

  /* ---------- controls ---------- */
  function buildControls() {
    $("#chips").innerHTML = D.regions.map(function (r) {
      return '<button type="button" class="chip" data-reg="' + r.k + '" aria-pressed="false"><i style="background:' + r.c + '"></i>' + esc(r.n) + "</button>";
    }).join("");
    $("#ind").insertAdjacentHTML("beforeend", D.industries.map(function (i) { return '<option value="' + i.k + '">' + esc(i.n) + "</option>"; }).join(""));
    $("#f-ind").insertAdjacentHTML("beforeend", D.industries.map(function (i) { return '<option value="' + esc(i.n) + '">' + esc(i.n) + "</option>"; }).join("") + '<option value="Other">Other</option>');
    var countries = ["India", "United States", "United Kingdom", "United Arab Emirates", "Canada", "Australia", "New Zealand", "Singapore", "Saudi Arabia", "Qatar", "Kuwait", "Oman", "Bahrain", "Germany", "France", "Spain", "Italy", "Netherlands", "Ireland", "Sweden", "Switzerland", "Portugal", "Brazil", "Mexico", "Argentina", "Colombia", "Chile", "Peru", "China", "Hong Kong", "Japan", "South Korea", "Taiwan", "Thailand", "Vietnam", "Malaysia", "Indonesia", "Philippines", "Sri Lanka", "Bangladesh", "Nepal", "Pakistan", "South Africa", "Nigeria", "Kenya", "Egypt", "Turkey", "Israel"];
    $("#countries").innerHTML = countries.map(function (c) { return '<option value="' + c + '">'; }).join("");
    $("#statOcc").textContent = D.events.length; $("#statPlay").textContent = D.plays.length; $("#statReg").textContent = D.regions.length;
    var strip = months.map(function (m) { return '<i style="background:' + m.accent + '"></i>'; }).join("");
    $("#coverStrip").innerHTML = strip; $("#coverStrip2").innerHTML = strip;
    $("#heroStrip").innerHTML = months.map(function (m) { return '<button type="button" data-jump="' + m.n + '" style="background:' + m.accent + '" aria-label="' + m.name + ' 2027">' + m.name.slice(0, 3) + "</button>"; }).join("");
  }
  function syncControls() {
    $$(".chip").forEach(function (b) { b.setAttribute("aria-pressed", String(state.regions.indexOf(b.getAttribute("data-reg")) > -1)); });
    $("#ind").value = state.industry; $("#onlyPlay").checked = state.onlyPlay; $("#q").value = state.q;
    $("#reset").hidden = !anyFilter();
  }

  /* ---------- tabs + panel ---------- */
  function renderTabs(list) {
    var counts = { all: list.length };
    months.forEach(function (m) { counts[m.n] = 0; });
    list.forEach(function (e) { counts[e.m]++; });
    var h = '<button role="tab" type="button" class="tab" id="tab-all" data-tab="all" aria-selected="' + (state.month === "all") + '" aria-controls="panel" tabindex="' + (state.month === "all" ? 0 : -1) + '" style="--acc:#1B1A1F;--soft:#F1ECE4"><span>All year</span><small>' + counts.all + " dates</small></button>";
    months.forEach(function (m) {
      var sel = state.month === m.n;
      h += '<button role="tab" type="button" class="tab' + (counts[m.n] ? "" : " zero") + '" id="tab-' + m.n + '" data-tab="' + m.n + '" aria-selected="' + sel + '" aria-controls="panel" tabindex="' + (sel ? 0 : -1) + '" style="' + accStyle(m) + '"><span>' + m.name + "</span><small>" + counts[m.n] + " " + (counts[m.n] === 1 ? "date" : "dates") + "</small></button>";
    });
    $("#tabs").innerHTML = h;
    $("#panel").setAttribute("aria-labelledby", "tab-" + state.month);
  }

  function evRow(e) {
    var m = monthBy[e.m], hasP = e.p.length, p0 = hasP ? playBy[e.p[0]] : null;
    var active = e.p.some(function (id) { return playStatus(playBy[id]) === "active"; });
    var past = e.ed < today;
    var title = hasP
      ? '<button type="button" class="ev-open" data-ev="' + e.id + '" aria-label="Open playbook: ' + esc(e.name) + '">' + esc(e.name) + "</button>"
      : '<span>' + esc(e.name) + "</span>";
    var act = "";
    if (hasP) {
      var open = p0.free || state.unlocked;
      act = '<button type="button" class="pbtn' + (p0.free ? " free" : "") + '" data-ev="' + e.id + '">' + (open ? "Playbook" : LOCK + "Playbook") + (p0.free && !state.unlocked ? " · free" : "") + "</button>";
    }
    return '<li class="ev' + (past ? " past" : "") + '" id="ev-' + e.id + '" style="' + accStyle(m) + '"><div class="ev-date">' + esc(e.label) + '</div><div><div class="ev-title">' + title + flag(e.f) + (active ? '<span class="badge-now">Start promoting now</span>' : "") + '</div><div class="ev-reg">' + pills(e.r) + '</div></div><div class="ev-act">' + act + "</div></li>";
  }

  function miniGrid(n, evs) {
    var marks = {}, first = (new Date(2027, n - 1, 1).getDay() + 6) % 7, dim = new Date(2027, n, 0).getDate();
    evs.forEach(function (e) { e.d.forEach(function (d) { marks[d] = (marks[d] === "m" || e.f !== "t") ? "m" : "tt"; }); });
    var h = '<div class="mgrid" role="img" aria-label="Month grid with ' + Object.keys(marks).length + ' marked days">' + "MTWTFSS".split("").map(function (c) { return '<span class="gh">' + c + "</span>"; }).join("");
    for (var i = 0; i < first; i++) h += "<span></span>";
    for (var d = 1; d <= dim; d++) h += '<span class="' + (marks[d] || "") + ((first + d - 1) % 7 > 4 ? " we" : "") + '">' + d + "</span>";
    return h + "</div>";
  }

  function renderPanel(list) {
    var el = $("#panel"), h = "";
    var hiddenUnlinked = 0;
    if (state.industry) {
      var n = D.events.filter(function (e) {
        if (e.p.length) return false;
        var saved = state.incUnlinked; state.incUnlinked = true; var ok = evMatches(e); state.incUnlinked = saved; return ok;
      }).length;
      hiddenUnlinked = n;
    }
    var note = "";
    if (state.industry && hiddenUnlinked) {
      note = '<div class="note-bar"><span>Showing occasions with a playbook for <b>' + esc(indBy[state.industry].n) + "</b>.</span> " +
        '<button type="button" class="linkbtn" id="incUnl">' + (state.incUnlinked ? "Hide the other dates" : "Include " + hiddenUnlinked + " dates without a playbook") + "</button></div>";
    }
    if (!list.length) {
      el.innerHTML = note + '<div class="empty"><h3>No occasions match</h3><p>Try a different word, or clear a filter.</p><p><button class="btn btn-sm btn-ghost-dark" type="button" id="emptyReset">Reset filters</button></p></div>';
      return;
    }
    if (state.month === "all") {
      months.forEach(function (m) {
        var evs = list.filter(function (e) { return e.m === m.n; });
        if (!evs.length) return;
        h += '<div class="grp-h" style="' + accStyle(m) + '"><b>' + m.name + "</b><span>" + evs.length + " " + (evs.length === 1 ? "date" : "dates") + '</span><button type="button" class="linkbtn" data-jump="' + m.n + '" data-keepfilters="1">Open month</button></div><ul class="ev-list">' + evs.map(evRow).join("") + "</ul>";
      });
      el.innerHTML = note + h;
    } else {
      var m = monthBy[state.month], evs = list.filter(function (e) { return e.m === m.n; });
      h = '<div style="' + accStyle(m) + '"><div class="mhead"><div><div class="mh-l"><div class="mnum" aria-hidden="true">' + ("0" + m.n).slice(-2) + '</div><div><h3 class="mname">' + m.name + " 2027</h3><p class=\"mtheme\">" + esc(m.theme) + '</p></div></div><p class="mfocus">' + esc(m.focus) + "</p></div>" + miniGrid(m.n, evs) + "</div>" + note;
      h += evs.length ? '<ul class="ev-list">' + evs.map(evRow).join("") + "</ul>" : '<div class="empty"><h3>Nothing in ' + m.name + " for these filters</h3><p>Try another month or reset the filters.</p></div>";
      h += '<p class="prep"><b>Start now for what\'s next</b>' + esc(m.prep) + "</p></div>";
      el.innerHTML = h;
    }
  }

  function renderCount(list) {
    var withP = list.filter(function (e) { return e.p.length; }).length;
    $("#count").textContent = "Showing " + list.length + " of " + D.events.length + " occasions" + (anyFilter() ? " · " + withP + " with a playbook" : "");
  }

  function renderExplorer() {
    var list = filtered();
    syncControls(); renderTabs(list); renderPanel(list); renderCount(list); renderNow();
    return list;
  }

  /* ---------- playbooks: teasers, dialog, toolkit ---------- */
  function playFull(p) {
    if (p.full) return p.full;
    if (state.unlocked && window.CAL_VAULT && CAL_VAULT.plays[p.id]) return CAL_VAULT.plays[p.id];
    return null;
  }
  function renderTeasers() {
    var ids = ["2-2", "5-0", "10-3", "10-1", "11-1", "12-0"];
    $("#pbGrid").innerHTML = ids.map(function (id) {
      var p = playBy[id], m = monthBy[p.m], full = playFull(p), open = !!full;
      var hook = full ? '<p class="pc-hook">' + esc(full.ads[0].h) + "</p>" : '<div><p class="pc-date">Ad 1 · ' + esc(p.ad1.o) + " · " + esc(p.ad1.f) + '</p></div><div class="skel" aria-hidden="true"><i></i><i></i><i></i></div>';
      var tag = p.free ? '<span class="tag free">Free to read</span>' : (open ? '<span class="tag free">Unlocked</span>' : '<span class="tag lock">' + LOCK + "Unlocks with PDF</span>");
      return '<button class="pcard" type="button" data-play="' + id + '" style="' + accStyle(m) + '"><span class="pc-top"><span class="pc-date">' + esc(m.name) + "</span>" + tag + "</span><h3>" + esc(p.name) + '</h3><span class="pc-date">' + esc(p.date) + (p.f ? " " + flag(p.f) : "") + '</span><span class="pc-lead"><b>Start promoting</b>' + esc(p.lead) + "</span>" + hook + '<span class="pc-go">' + (open ? "Read the playbook →" : "See what's inside →") + "</span></button>";
    }).join("");
  }

  var dlg = $("#pbDialog"), dlgReturn = null;
  function playBody(p, full) {
    var m = monthBy[p.m], st = playStatus(p), h = "";
    var ev = p.ev.map(function (id) { return evBy[id]; });
    var also = [];
    ev.forEach(function (e) { e.p.forEach(function (id) { if (id !== p.id && also.indexOf(id) < 0) also.push(id); }); });
    if (also.length) h += '<div class="also"><span>Related playbook' + (also.length > 1 ? "s" : "") + ":</span>" + also.map(function (id) { return '<button type="button" data-play="' + id + '">' + esc(playBy[id].name) + "</button>"; }).join("") + "</div>";
    var when;
    if (st === "past") when = "This window has passed for " + today.getFullYear() + ".";
    else if (st === "active") when = "Start now. The window opened on " + fmt(p.psd) + (p.ad >= today ? " and the key date is " + fmt(p.ad) + " (" + rel(diff(today, p.ad)) + ")." : " and runs to " + fmt(p.ped) + ".");
    else when = "Begin around " + fmt(p.psd) + " (" + rel(diff(today, p.psd)) + "). Key date: " + fmt(p.ad) + ".";
    h += '<div class="lead-box"><b>Start promoting</b><strong>' + esc(p.lead) + "</strong><small>" + esc(when) + "</small></div>";
    if (full) {
      h += '<div><div class="dg-lbl">Meta ad ideas</div>' + full.ads.map(function (a, i) { return '<div class="ad"><div class="ad-h"><b>Ad ' + (i + 1) + "</b> · " + esc(a.o) + " · " + esc(a.f) + '</div><div class="hook">' + esc(a.h) + "</div></div>"; }).join("") + "</div>";
      h += '<div><div class="dg-lbl">Content / Reel idea</div><p>' + esc(full.content) + "</p></div>";
      h += '<div><div class="dg-lbl">Best for</div><p>' + esc(full.best) + "</p></div>";
      h += '<div class="tip"><b>Budget &amp; timing tip</b>' + esc(full.tip) + "</div>";
      if (!state.unlocked) h += '<div class="gate-ov"><h3>Want the other ' + (D.plays.length - 3) + " playbooks?</h3><p>This is one of three free previews. Get the free PDF and every playbook unlocks on this page.</p><button class=\"btn btn-accent\" type=\"button\" data-unlock>Get the free PDF &amp; unlock all</button></div>";
    } else if (state.unlocked) {
      h += '<p class="loading">Loading the playbook…</p>';
    } else {
      var sec = function (t) { return '<div class="sec"><div class="dg-lbl">' + LOCK + esc(t) + '</div><div class="skel" aria-hidden="true"><i></i><i></i><i></i></div></div>'; };
      h += '<div class="gate"><div><div class="dg-lbl">Meta ad ideas</div><div class="ad"><div class="ad-h"><b>Ad 1</b> · ' + esc(p.ad1.o) + " · " + esc(p.ad1.f) + '</div><div class="skel" aria-hidden="true" style="margin-top:8px"><i></i><i></i></div></div></div><div class="gate-ov"><h3>Unlock this playbook, free</h3><p>Get the 31-page PDF and every playbook opens on this page: ad copy, Reel ideas, who it suits and budget tips.</p><button class="btn btn-accent" type="button" data-unlock>Get the free PDF &amp; unlock</button></div><div class="gate-box"><div class="blur" aria-hidden="true">' + sec("Ad 2 and the full ad copy") + sec("Content / Reel idea") + sec("Best for") + sec("Budget & timing tip") + '</div></div></div>';
    }
    return h;
  }
  function openPlaybook(id, opts) {
    var p = playBy[id]; if (!p) return;
    var m = monthBy[p.m], full = playFull(p);
    dlgReturn = document.activeElement;
    var locked = !full && !state.unlocked;
    if (locked) state.pending = id;
    dlg.setAttribute("style", accStyle(m));
    dlg.innerHTML = '<div class="dg-head"><button class="dg-close" type="button" aria-label="Close playbook" data-close>×</button><p class="dg-k">' + m.name + " · Occasion playbook" + (p.free ? " · Free preview" : "") + '</p><h2 id="pbTitle">' + esc(p.name) + '</h2><div class="dg-meta"><span>' + esc(p.date) + "</span>" + flag(p.f) + pills(p.r) + '</div></div><div class="dg-body">' + playBody(p, full) + "</div>";
    dlg.dataset.play = id;
    if (!dlg.open) { dlg.showModal(); document.body.style.overflow = "hidden"; }
    dlg.scrollTop = 0;
    if (T.playbookOpen && !(opts && opts.silent)) T.playbookOpen({ id: id, name: p.name, month: m.name, locked: locked });
    if (state.unlocked && !full) loadVault().then(function () { if (dlg.open && dlg.dataset.play === id) openPlaybook(id, { silent: true }); });
  }
  function closeDialog() { if (dlg.open) dlg.close(); }
  dlg.addEventListener("close", function () { document.body.style.overflow = ""; if (dlgReturn && document.contains(dlgReturn)) { try { dlgReturn.focus({ preventScroll: true }); } catch (e) {} } });
  dlg.addEventListener("click", function (e) {
    if (e.target === dlg) return closeDialog();
    var t = e.target.closest("[data-close],[data-play],[data-unlock]"); if (!t) return;
    if (t.hasAttribute("data-close")) closeDialog();
    else if (t.hasAttribute("data-play")) { openPlaybook(t.getAttribute("data-play")); }
    else if (t.hasAttribute("data-unlock")) { closeDialog(); scrollToForm(); }
  });

  function renderToolkit() {
    var K = D.toolkit, V = window.CAL_VAULT, open = state.unlocked && V;
    var checks = open ? V.checklist : null, hooks = open ? V.hooks : null;
    var unlockBtn = state.unlocked ? "" : '<button class="btn btn-accent" type="button" data-scroll-form>Unlock the full ' + "toolkit — free</button>";
    var c = '<h3>Festive-season Meta Ads checklist</h3><p class="meta">6 sections · 30 checks. Run through it 4–6 weeks before every peak: Diwali, Eid, Christmas, Black Friday or your own sale.</p>';
    if (open) {
      c += checks.map(function (s, i) { return "<h4>" + (i + 1) + ". " + esc(s.t) + "</h4><ul>" + s.items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }).join("");
    } else {
      c += "<h4>1. " + esc(K.checklist_free.t) + "</h4><ul>" + K.checklist_free.items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
      c += '<div class="lk">' + K.checklist_titles.slice(1).map(function (t, i) { return '<div class="lk-row">' + LOCK + "<span>" + (i + 2) + ". " + esc(t) + '</span></div>'; }).join("") + "</div>";
    }
    var hk = '<h3>Creative hooks swipe file</h3><p class="meta">32 opening lines for Reels, ad headlines and captions in 8 styles. Swap the [brackets] for your product, city and occasion.</p>';
    if (open) {
      hk += hooks.map(function (s) { return "<h4>" + esc(s.t) + "</h4><ol>" + s.items.map(function (x) { return "<li>“" + esc(x) + "”</li>"; }).join("") + "</ol>"; }).join("");
    } else {
      hk += "<h4>" + esc(K.hooks_free.t) + "</h4><ol>" + K.hooks_free.items.map(function (x) { return "<li>“" + esc(x) + "”</li>"; }).join("") + "</ol>";
      hk += '<div class="lk">' + K.hooks_titles.slice(1).map(function (t) { return '<div class="lk-row">' + LOCK + "<span>" + esc(t) + " hooks</span></div>"; }).join("") + "</div>";
    }
    $("#tkChecklist").innerHTML = c + unlockBtn;
    $("#tkHooks").innerHTML = hk + unlockBtn;
  }

  /* ---------- vault (full playbooks) ---------- */
  var vaultPromise = null;
  function loadVault() {
    if (window.CAL_VAULT) return Promise.resolve(window.CAL_VAULT);
    if (vaultPromise) return vaultPromise;
    vaultPromise = new Promise(function (res) {
      var s = document.createElement("script"); s.src = "vault.js";
      s.onload = function () { res(window.CAL_VAULT); }; s.onerror = function () { vaultPromise = null; res(null); };
      document.head.appendChild(s);
    });
    return vaultPromise;
  }

  /* ---------- scrolling helpers ---------- */
  function scrollToEl(el) { el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }); }
  function scrollToForm() {
    var el = $("#get"); scrollToEl(el);
    if (!state.unlocked && window.matchMedia && matchMedia("(pointer:fine)").matches) setTimeout(function () { var f = $("#f-name"); if (f) f.focus({ preventScroll: true }); }, reduceMotion ? 0 : 650);
  }
  function toast(msg) { var t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 3200); }

  /* ---------- explorer actions ---------- */
  function setMonth(n, keep) {
    state.month = n; state.prevMonth = null;
    if (state.q) state.q = ""; /* picking a month ends a search; region/industry filters stay */
    var list = renderExplorer();
    if (T.filter) T.filter("month", n === "all" ? "all year" : monthBy[n].name, list.filter(function (e) { return n === "all" || e.m === n; }).length);
  }
  function goToEvent(id) {
    var e = evBy[id]; if (!e) return;
    if (!evMatches(e)) { state.regions = []; state.industry = ""; state.q = ""; state.onlyPlay = false; state.incUnlinked = false; }
    state.month = e.m; renderExplorer();
    var row = $("#ev-" + id);
    if (row) { scrollToEl($("#explore .controls")); setTimeout(function () { row.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); row.classList.add("flash"); }, reduceMotion ? 0 : 350); }
  }
  function openForEvent(id) {
    var e = evBy[id]; if (!e) return;
    if (e.p.length) openPlaybook(e.p[0]); else goToEvent(id);
  }
  var qTimer;
  function onFilterChange(type, value) {
    var list = renderExplorer();
    if (T.filter) T.filter(type, value, list.length);
  }

  /* ---------- lead form ---------- */
  var form = $("#leadForm");
  var fields = { name: "f-name", email: "f-email", business: "f-biz", industry: "f-ind", country: "f-country", instagram: "f-ig" };
  var errIds = { name: "e-name", email: "e-email", business: "e-biz", industry: "e-ind", country: "e-country", instagram: "e-ig" };
  function igHandle(v) {
    v = v.trim(); if (!v) return "";
    var m = v.match(/instagram\.com\/([A-Za-z0-9._]+)/i); if (m) v = m[1];
    return v.replace(/^@+/, "");
  }
  function validate() {
    var v = {}; Object.keys(fields).forEach(function (k) { v[k] = $("#" + fields[k]).value.trim(); });
    var e = {};
    if (v.name.length < 2) e.name = "Please tell me your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) e.email = "Please enter a valid email, like name@business.com.";
    if (v.business.length < 2) e.business = "Please add your business name.";
    if (!v.industry) e.industry = "Please choose your industry.";
    if (v.country.length < 2) e.country = "Please add your country.";
    var ig = igHandle(v.instagram);
    if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) e.instagram = "That doesn't look like an Instagram handle. Try @yourbrand.";
    return { v: v, ig: ig, e: e };
  }
  function showErrors(errs) {
    var keys = Object.keys(fields), first = null, msgs = [];
    keys.forEach(function (k) {
      var inp = $("#" + fields[k]), out = $("#" + errIds[k]);
      if (errs[k]) { inp.setAttribute("aria-invalid", "true"); out.textContent = errs[k]; msgs.push(errs[k]); if (!first) first = inp; }
      else { inp.removeAttribute("aria-invalid"); out.textContent = ""; }
    });
    var sum = $("#errSum");
    if (msgs.length) { sum.hidden = false; sum.textContent = msgs.length === 1 ? "One thing to fix: " + msgs[0] : msgs.length + " things need a quick fix below."; if (first) first.focus(); }
    else sum.hidden = true;
  }
  $$("input,select", form).forEach(function (el) {
    el.addEventListener("input", function () {
      if (el.getAttribute("aria-invalid")) { el.removeAttribute("aria-invalid"); var o = $("#e-" + ({ "f-name": "name", "f-email": "email", "f-biz": "biz", "f-ind": "ind", "f-country": "country", "f-ig": "ig" }[el.id] || "x")); if (o) o.textContent = ""; }
    });
  });

  function queueLead(p) { try { var q = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); q.push(p); localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-5))); } catch (e) {} }
  function post(p, ms) {
    /* Apps Script web apps answer cross-origin POSTs without CORS headers, so we send "no-cors" with a
       text/plain body (a "simple" request, no preflight). The response is opaque; success = request went out. */
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctrl && setTimeout(function () { ctrl.abort(); }, ms || 5000);
    return fetch(C.LEAD_ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(p), signal: ctrl ? ctrl.signal : undefined, keepalive: true })
      .then(function () { return "sent"; }, function () { queueLead(p); return "queued"; })
      .then(function (r) { if (t) clearTimeout(t); return r; });
  }
  function sendLead(p) {
    if (!C.LEAD_ENDPOINT) { if (T.debug) console.log("[lead] LEAD_ENDPOINT is empty, demo mode. Payload:", p); else console.info("Demo mode: set CONFIG.LEAD_ENDPOINT in config.js to save leads."); return Promise.resolve("demo"); }
    return post(p);
  }
  function retryQueue() {
    if (!C.LEAD_ENDPOINT) return;
    var q = []; try { q = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch (e) {}
    if (!q.length) return;
    try { localStorage.removeItem(QUEUE_KEY); } catch (e) {}
    q.forEach(function (p) { post(p, 8000); });
  }

  function download() {
    var a = document.createElement("a"); a.href = C.PDF_PATH; a.download = C.PDF_FILE_NAME || "calendar.pdf"; a.rel = "noopener"; a.style.display = "none";
    document.body.appendChild(a); a.click(); a.remove();
    if (T.download) T.download({ name: C.PDF_FILE_NAME, url: new URL(C.PDF_PATH, location.href).href });
  }

  function applyUnlockedUI(fresh) {
    $$("[data-scroll-form]").forEach(function (b) { b.textContent = "Download the PDF"; b.setAttribute("data-dl", "1"); });
    $("#sticky").hidden = true;
    form.hidden = true;
    var s = $("#success"); s.hidden = false;
    var first = (state.name || "").split(" ")[0];
    $("#okH").textContent = fresh ? "You're in" + (first ? ", " + first : "") + "!" : "Welcome back" + (first ? ", " + first : "") + "!";
    $("#okP").textContent = fresh ? "Your PDF is downloading and every playbook on this page is now unlocked." : "Everything on this page is unlocked. Grab the PDF whenever you need it.";
    if (state.pending && playBy[state.pending]) { var g = $("#goExplore"); g.textContent = "Open “" + playBy[state.pending].name + "”"; g.setAttribute("data-open-play", state.pending); }
  }
  function unlock(name, fresh) {
    state.unlocked = true; state.name = name || state.name;
    try { localStorage.setItem(UNLOCK_KEY, JSON.stringify({ ok: 1, name: state.name, ts: Date.now() })); } catch (e) {}
    applyUnlockedUI(fresh);
    return loadVault().then(function () { renderExplorer(); renderTeasers(); renderToolkit(); });
  }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if ($("#f-web").value) { return unlock("", true); } /* honeypot: pretend success, send nothing */
    var r = validate(); showErrors(r.e);
    if (Object.keys(r.e).length) return;
    var btn = $("#submitBtn"), lbl = btn.querySelector(".btn-t");
    btn.disabled = true; lbl.classList.add("spin"); lbl.textContent = "Unlocking…";
    var A = T.attribution ? T.attribution() : {}, eventId = T.eventId ? T.eventId() : String(Date.now());
    var payload = Object.assign({
      timestamp: new Date().toISOString(), source: C.LEAD_SOURCE || "calendar", name: r.v.name, email: r.v.email, business: r.v.business,
      industry: r.v.industry, country: r.v.country, instagram: r.ig ? "@" + r.ig : "", audit_requested: $("#f-audit").checked,
      event_id: eventId, page_url: location.href.split("#")[0], language: navigator.language || "", user_agent: navigator.userAgent
    }, A);
    sendLead(payload).then(function (status) {
      if (T.lead) T.lead({ eventId: eventId, industry: r.v.industry, country: r.v.country, audit: $("#f-audit").checked });
      return unlock(r.v.name, true).then(function () {
        $("#okAudit").hidden = !$("#f-audit").checked;
        if (status === "queued") toast("Saved on this device. We'll retry sending your details shortly.");
        download();
        $("#success").focus();
      });
    }).then(function () { btn.disabled = false; lbl.classList.remove("spin"); lbl.innerHTML = "Unlock &amp; download the PDF"; });
  });

  /* ---------- wiring ---------- */
  function init() {
    buildControls();
    renderExplorer(); renderTeasers(); renderToolkit();
    if (state.unlocked) { applyUnlockedUI(false); loadVault().then(function () { renderExplorer(); renderTeasers(); renderToolkit(); }); }

    $("#tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (!b) return; var v = b.getAttribute("data-tab"); setMonth(v === "all" ? "all" : +v, true); var nb = $("#tab-" + v); if (nb) nb.focus(); });
    $("#tabs").addEventListener("keydown", function (e) {
      var keys = ["ArrowLeft", "ArrowRight", "Home", "End"]; if (keys.indexOf(e.key) < 0) return;
      var tabs = $$('[role="tab"]'), i = tabs.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault();
      i = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      tabs[i].focus(); tabs[i].click();
    });
    $("#chips").addEventListener("click", function (e) {
      var b = e.target.closest("[data-reg]"); if (!b) return; var k = b.getAttribute("data-reg"), i = state.regions.indexOf(k);
      if (i > -1) state.regions.splice(i, 1); else state.regions.push(k);
      onFilterChange("region", state.regions.map(function (r) { return regBy[r].n; }).join(", ") || "all regions");
      $('[data-reg="' + k + '"]').focus();
    });
    $("#ind").addEventListener("change", function (e) { state.industry = e.target.value; state.incUnlinked = false; onFilterChange("industry", state.industry ? indBy[state.industry].n : "all industries"); });
    $("#onlyPlay").addEventListener("change", function (e) { state.onlyPlay = e.target.checked; onFilterChange("playbooks_only", state.onlyPlay ? "on" : "off"); });
    $("#q").addEventListener("input", function (e) {
      var v = e.target.value; state.q = v.trim();
      if (state.q && state.month !== "all") { state.prevMonth = state.month; state.month = "all"; }
      else if (!state.q && state.prevMonth) { state.month = state.prevMonth; state.prevMonth = null; }
      var list = filtered(); renderTabs(list); renderPanel(list); renderCount(list); $("#reset").hidden = !anyFilter(); renderNow();
      clearTimeout(qTimer); qTimer = setTimeout(function () { if (state.q.length > 1 && T.filter) T.filter("search", state.q.toLowerCase(), list.length); }, 900);
    });
    function resetAll() { state.regions = []; state.industry = ""; state.q = ""; state.onlyPlay = false; state.incUnlinked = false; if (state.prevMonth) { state.month = state.prevMonth; state.prevMonth = null; } renderExplorer(); }
    $("#reset").addEventListener("click", resetAll);
    $("#explore").addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("#emptyReset")) return resetAll();
      if (t.closest("#incUnl")) { state.incUnlinked = !state.incUnlinked; return renderExplorer(); }
      if (t.closest("#nowMore")) { state.showAllNow = !state.showAllNow; return renderNow(); }
      var pl = t.closest("[data-play]"); if (pl) return openPlaybook(pl.getAttribute("data-play"));
      var ev = t.closest("[data-ev]"); if (ev) { var id = ev.getAttribute("data-ev"); return ev.closest(".now-item") ? (evBy[id].p.length ? openPlaybook(evBy[id].p[0]) : goToEvent(id)) : openForEvent(id); }
      var jm = t.closest("[data-jump]"); if (jm) { setMonth(+jm.getAttribute("data-jump"), true); scrollToEl($("#explore .tabs-wrap")); }
    });
    $("#heroStrip").addEventListener("click", function (e) { var b = e.target.closest("[data-jump]"); if (!b) return; setMonth(+b.getAttribute("data-jump"), true); scrollToEl($("#explore")); });
    $("#pbGrid").addEventListener("click", function (e) { var b = e.target.closest("[data-play]"); if (b) openPlaybook(b.getAttribute("data-play")); });
    $("#browseAll").addEventListener("click", function () { state.onlyPlay = true; state.month = "all"; state.q = ""; state.prevMonth = null; renderExplorer(); scrollToEl($("#explore .controls")); if (T.filter) T.filter("playbooks_only", "browse_all", filtered().length); });

    document.addEventListener("click", function (e) {
      var s = e.target.closest("[data-scroll-form]");
      if (s) { if (state.unlocked) { download(); toast("Downloading your PDF…"); } else scrollToForm(); return; }
      var op = e.target.closest("[data-open-play]"); if (op) { e.preventDefault(); openPlaybook(op.getAttribute("data-open-play")); state.pending = null; return; }
      var c = e.target.closest("[data-cta]"); if (c && T.cta) T.cta(c.getAttribute("data-cta"));
    });
    $("#dlAgain").addEventListener("click", function () { download(); toast("Downloading your PDF…"); });
    $("#goExplore").addEventListener("click", function (e) { if (!e.currentTarget.hasAttribute("data-open-play")) { e.preventDefault(); scrollToEl($("#explore")); } });
    $("#copyAudit").addEventListener("click", function () {
      var done = function () { toast("Copied. Paste it in a DM to " + (C.INSTAGRAM_HANDLE || "@lifeofvraj") + "."); if (T.cta) T.cta("copy_audit"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText("AUDIT").then(done, function () { toast("Just send the word AUDIT as a DM."); });
      else { toast("Just send the word AUDIT as a DM."); }
    });

    /* sticky mobile CTA: visible once the hero has scrolled away, hidden at the form */
    if ("IntersectionObserver" in window) {
      var hero = $(".hero"), getEl = $("#get"), vis = { hero: true, get: false };
      var upd = function () { $("#sticky").hidden = state.unlocked || vis.hero || vis.get; };
      new IntersectionObserver(function (en) { vis.hero = en[0].isIntersecting; upd(); }, { threshold: 0.05 }).observe(hero);
      new IntersectionObserver(function (en) { vis.get = en[0].isIntersecting; upd(); }, { threshold: 0.1 }).observe(getEl);
    }

    /* scroll depth (25/50/75/100) */
    var seen = {}, tick = false;
    window.addEventListener("scroll", function () {
      if (tick) return; tick = true;
      requestAnimationFrame(function () {
        tick = false;
        var h = document.documentElement, pct = (window.scrollY + window.innerHeight) / h.scrollHeight * 100;
        [25, 50, 75, 100].forEach(function (t) { if (pct >= t - 0.5 && !seen[t]) { seen[t] = 1; if (T.scroll) T.scroll(t); } });
      });
    }, { passive: true });

    if (T.pageView) T.pageView();
    retryQueue();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
