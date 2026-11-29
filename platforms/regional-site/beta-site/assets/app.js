/* BoulderTree anonymity scanner (Traditions Eleven & Twelve). UMD: inlined in the browser as
 * window.btAnonScan, and require()-able in Node for tests. No network, no dependencies.
 *   anonIssues(text)                 -> ["a phone number", ...]
 *   scanFlyer({ name, type, bytes, typedText }) -> { block: [...], warn: [...], metadata: {...} }
 * File scanning is heuristic: it reads filename, typed text, PDF Info / XMP metadata, JPEG EXIF/APP strings,
 * PNG tEXt/iTXt chunks, and SVG text. It cannot read text inside images or compressed PDF page streams,
 * so the chair's anonymity checkbox stays required. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.btAnonScan = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var PHONE = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/;
  var EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  var NON_NAME = ("a an and the of for at in on to with by or Anonymous Cocaine Fellowship Group Groups Club Line Bottom Meeting Meetings Region Regional Area Areas Southwest Central Texas Austin Houston Dallas Fort Worth San Antonio Marcos El Paso Lockhart Buda Kyle TX World Conference Council Service Services Unity Tradition Traditions Seventh Six Seven Ten Eleven Twelve Step Steps Hall Church Center Room Zoom Hybrid In-Person Online Open Closed Format Newcomer Newcomers First What Expect Happening Next Need Help Now Hotline Website Ideas Struggles Feedback Flyers Flyer News Updates August Monday Tuesday Wednesday Thursday Friday Saturday Sunday Weekly Recovery Aftercare Family Families Loved Ones Book Study Speaker Discussion Home Upholds Supported Every Displays Connects Highlights Public Information Committee Literature Business Reserve Block Calendar Day Workshop Workshops Campout Campouts Call Text Email Contact Ask Please Thanks Hi Hello Microsoft Word Adobe Acrobat Photoshop Illustrator Canva Google Docs Apple Preview Quartz PDFContext Distiller Print Save Image Untitled Document Final Draft Copy New Year Spring Summer Fall Winter Annual Regional Picnic Potluck Dance Retreat Speakers Panel Night").split(/\s+/);
  function namePairs(t) {
    var re = /\b([A-Z][a-z]{1,}(?:-[A-Z][a-z]+)?)\s+([A-Z][a-z]{1,}(?:-[A-Z][a-z]+)?)\b/g, m, out = [];
    t = String(t || "");
    while ((m = re.exec(t))) { if (NON_NAME.indexOf(m[1]) < 0 && NON_NAME.indexOf(m[2]) < 0) out.push(m[0]); re.lastIndex = m.index + m[1].length + 1; }
    return out;
  }
  function anonIssues(t) {
    var i = []; t = String(t || "");
    if (PHONE.test(t)) i.push("a phone number");
    if (EMAIL.test(t)) i.push("an email address");
    var n = namePairs(t); if (n.length) i.push("what looks like a full name (" + n.join(", ") + ")");
    return i;
  }
  function latin1(bytes, start, end) {
    var s = "", e = Math.min(end, bytes.length);
    for (var i = start; i < e; i += 8192) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, Math.min(i + 8192, e)));
    return s;
  }
  function decodePdfString(s) {
    if (/^\xFE\xFF/.test(s)) { var o = ""; for (var i = 2; i + 1 < s.length; i += 2) o += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1)); return o; }
    return s.replace(/\\([nrtbf()\\])/g, "$1");
  }
  // Extract human-readable metadata strings from common flyer formats.
  function extractMetadata(bytes, type, name) {
    var md = {};
    var head = latin1(bytes, 0, 2 * 1024 * 1024), tail = bytes.length > 2 * 1024 * 1024 ? latin1(bytes, bytes.length - 256 * 1024, bytes.length) : "";
    var text = head + tail, m;
    var isPdf = /pdf$/i.test(type) || /^%PDF/.test(head);
    if (isPdf) {
      ["Author", "Creator", "Producer", "Title", "Subject", "Keywords"].forEach(function (k) {
        var re = new RegExp("/" + k + "\\s*\\(((?:\\\\.|[^\\\\)])*)\\)", "g"), vals = [];
        while ((m = re.exec(text))) vals.push(decodePdfString(m[1]));
        if (vals.length) md["pdf:" + k] = vals.join(" | ");
      });
    }
    // XMP packets (PDF, JPEG, PNG, SVG)
    var xmp = /<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/.exec(text);
    if (xmp) {
      [["dc:creator", "xmp:creator"], ["dc:rights", "xmp:rights"], ["photoshop:AuthorsPosition", "xmp:authorsPosition"], ["Iptc4xmpCore:CiEmailWork", "xmp:email"], ["Iptc4xmpCore:CiTelWork", "xmp:phone"]].forEach(function (p) {
        var re = new RegExp("<" + p[0] + "[^>]*>([\\s\\S]*?)</" + p[0] + ">"), r = re.exec(xmp[0]);
        if (r) md[p[1]] = r[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      });
      var attr = /(?:dc:creator|pdf:Author|xmp:Author)="([^"]+)"/.exec(xmp[0]); if (attr) md["xmp:author"] = attr[1];
    }
    // JPEG EXIF / APP segments: collect printable strings (Artist, Copyright, XPAuthor ASCII parts)
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      var strings = [], i = 2;
      while (i + 4 < bytes.length && bytes[i] === 0xff) {
        var marker = bytes[i + 1], len = (bytes[i + 2] << 8) | bytes[i + 3];
        if (marker === 0xda) break;
        if (marker >= 0xe1 && marker <= 0xef) {
          var seg = latin1(bytes, i + 4, i + 2 + len), sm, sre = /[\x20-\x7e]{5,}/g;
          while ((sm = sre.exec(seg))) if (!/^(Exif|http|MM\x00|II\*|Adobe|ICC_PROFILE|xmp)/.test(sm[0])) strings.push(sm[0].trim());
        }
        i += 2 + len;
      }
      if (strings.length) md["jpeg:strings"] = strings.slice(0, 40).join(" | ");
    }
    // PNG tEXt / iTXt chunks
    if (bytes[0] === 0x89 && bytes[1] === 0x50) {
      var p = 8, chunks = [];
      while (p + 8 < bytes.length) {
        var clen = (bytes[p] << 24 >>> 0) + (bytes[p + 1] << 16) + (bytes[p + 2] << 8) + bytes[p + 3];
        var ctype = latin1(bytes, p + 4, p + 8);
        if (ctype === "tEXt" || ctype === "iTXt") chunks.push(latin1(bytes, p + 8, p + 8 + clen).replace(/\x00+/g, ": "));
        if (ctype === "IEND") break;
        p += 12 + clen;
      }
      if (chunks.length) md["png:text"] = chunks.join(" | ");
    }
    // SVG: all text content is visible on the flyer
    if (/svg/i.test(type) || /\.svg$/i.test(name || "")) md["svg:text"] = head.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000);
    return md;
  }
  function scanFlyer(input) {
    var block = [], warn = [];
    var fname = String(input.name || "").replace(/\.[a-z0-9]+$/i, "").replace(/[_\-.]+/g, " ");
    var f = anonIssues(fname);
    if (f.length) (f.some(function (x) { return /phone|email/.test(x); }) ? block : warn).push("File name has " + f.join(" and ") + ". Rename the file before submitting.");
    var t = anonIssues(input.typedText);
    if (t.length) block.push("Typed details include " + t.join(" and ") + ".");
    var md = input.bytes ? extractMetadata(input.bytes, input.type || "", input.name) : {};
    Object.keys(md).forEach(function (k) {
      var issues = anonIssues(md[k]);
      if (!issues.length) return;
      var hard = issues.some(function (x) { return /phone|email/.test(x); }) || /svg:text/.test(k);
      (hard ? block : warn).push("File metadata (" + k + ") contains " + issues.join(" and ") + ".");
    });
    return { block: block, warn: warn, metadata: md };
  }
  return { anonIssues: anonIssues, namePairs: namePairs, extractMetadata: extractMetadata, scanFlyer: scanFlyer };
});
/* Group Struggles & Website Ideas triage (Blueprint Webhook #7). UMD: window.btTriage in the browser,
 * require()-able in Node. Builds an identity-free payload that matches
 * platforms/regional-site/data/schema/struggles-payload.schema.json. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.btTriage = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var ROUTES = {
    "internet-chair": "Regional Internet Chair",
    "unity-area-liaisons": "Regional Unity Chair & Area Liaisons",
    "hotline-hi-pi": "Hotline / H&I / Public Information committee chair",
    "council-service-log": "Regional Council Service Log"
  };
  // Topic keys come from the form (the sample "Conference Card & Group Feedback" form).
  // Routing follows the Webhooks Blueprint. [VERIFY] the attendance and other mappings with the council.
  var TOPIC_ROUTE = {
    attendance: ["unity-area-liaisons"],
    flyers: ["internet-chair"],
    directory: ["internet-chair", "hotline-hi-pi"],
    unity: ["unity-area-liaisons"],
    other: ["council-service-log"]
  };
  var FOLLOW_ROUTE = {
    "internet-chair": "internet-chair",
    "unity": "unity-area-liaisons",
    "hotline-hi-pi-pr": "hotline-hi-pi",
    "no-reply": "council-service-log"
  };
  var URGENCY = ["routine", "soon", "urgent"];
  function triage(input) {
    var topics = (input.topics || []).filter(function (t) { return TOPIC_ROUTE[t]; });
    var routes = [];
    var push = function (r) { if (routes.indexOf(r) < 0) routes.push(r); };
    var follow = FOLLOW_ROUTE[input.followUp] || "council-service-log";
    if (follow !== "council-service-log") push(follow);
    topics.forEach(function (t) { TOPIC_ROUTE[t].forEach(push); });
    if (!routes.length) push("council-service-log");
    var urgency = URGENCY.indexOf(input.urgency) >= 0 ? input.urgency : "routine";
    var payload = {
      schemaVersion: "1.0.0",
      kind: "group-struggles",
      scope: input.scope || "region",
      groupOrArea: input.groupOrArea ? String(input.groupOrArea).slice(0, 120) : null,
      topics: topics,
      details: String(input.details || "").slice(0, 2000),
      urgency: urgency,
      followUp: Object.prototype.hasOwnProperty.call(FOLLOW_ROUTE, input.followUp) ? input.followUp : "no-reply",
      routing: { primary: routes[0], all: routes, replyRequested: follow !== "council-service-log" },
      submittedMonth: input.month || new Date().toISOString().slice(0, 7)
    };
    return payload;
  }
  return { ROUTES: ROUTES, TOPIC_ROUTE: TOPIC_ROUTE, FOLLOW_ROUTE: FOLLOW_ROUTE, URGENCY: URGENCY, triage: triage };
});
/* BoulderTree regional-site runtime: shared by the regional site and every group fork.
 * Reads the #site-data JSON block. No network calls. Every feature is optional
 * and only wires up when its markup is present. */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var DATA = {};
  try { DATA = JSON.parse(($("#site-data") || {}).textContent || "{}"); } catch (e) { DATA = {}; }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };

  /* ---------- Zero-surveillance segmented metrics (Blueprint Automation #10) ----------
   * Segments: "People Seeking Recovery" (seekers) and "People Active in the Fellowship" (sphere).
   * Only allowlisted event names are counted, in monthly buckets. No timestamps, IDs, IPs, cookies, or text. */
  var METRICS_KEY = "bt.metrics.v1", SCOPE = DATA.page === "group" ? "group:" + (DATA.slug || "") : "region";
  var SEGMENT_LABEL = { seekers: "People Seeking Recovery", sphere: "People Active in the Fellowship" };
  var ALLOWED = {
    seekers: ["hotline_click", "happening_next_view", "area_link_click", "area_view", "group_link_click", "first_meeting_view", "aftercare_click", "family_click", "meeting_calendar_add"],
    sphere: ["flyer_lightbox_open", "flyer_download", "flyer_print", "flyer_upload_started", "flyer_upload_blocked", "flyer_upload_previewed", "struggles_form_submitted", "struggles_attendance", "struggles_flyers", "struggles_directory", "struggles_unity", "struggles_other", "struggles_urgent", "conf_booking_click", "conf_status_booked", "conf_status_planning", "conf_status_not-yet", "conf_calendar_add", "bootstrapper_download"]
  };
  var metrics = {
    track: function (segment, event) {
      if (!ALLOWED[segment] || ALLOWED[segment].indexOf(event) < 0) return;   // unknown events are dropped
      if (store.get("bt.metrics.off", false)) return;                          // visitor turned counting off (privacy page)
      var month = new Date().toISOString().slice(0, 7);
      var all = store.get(METRICS_KEY, {});
      all[month] = all[month] || {};
      all[month][SCOPE] = all[month][SCOPE] || { seekers: {}, sphere: {} };
      var seg = all[month][SCOPE][segment];
      seg[event] = (seg[event] || 0) + 1;
      store.set(METRICS_KEY, all);
      if (window.console) console.debug("[metrics stub]", SCOPE, SEGMENT_LABEL[segment], event);
      renderMetrics();
    },
    snapshot: function () {
      var all = store.get(METRICS_KEY, {}), out = { schemaVersion: "1.0.0", kind: "ca-service-metrics", months: {} };
      Object.keys(all).forEach(function (month) {
        out.months[month] = {};
        Object.keys(all[month]).forEach(function (scope) {
          var o = {}; o[SEGMENT_LABEL.seekers] = all[month][scope].seekers || {}; o[SEGMENT_LABEL.sphere] = all[month][scope].sphere || {};
          out.months[month][scope] = o;
        });
      });
      return out;
    }
  };
  window.caMetrics = metrics;
  function renderMetrics() { var o = $("#metrics-out"); if (o) o.textContent = JSON.stringify(metrics.snapshot().months, null, 2); }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-metric]");
    if (t) { var p = t.getAttribute("data-metric").split(":"); metrics.track(p[0], p[1]); }
  });
  if ($("#metrics-reset")) $("#metrics-reset").addEventListener("click", function () { store.set(METRICS_KEY, {}); renderMetrics(); });

  /* ---------- Two-section tabs + hub-and-spoke area routing (hash based; all visible without JS) ---------- */
  function route() {
    var id = decodeURIComponent(location.hash.slice(1)), target = id ? document.getElementById(id) : null;
    var inB = !!(target && $("#groups") && $("#groups").contains(target));
    if ($("#seekers") && $("#groups")) {
      $("#seekers").hidden = inB; $("#groups").hidden = !inB;
      if ($("#tab-a")) $("#tab-a").setAttribute("aria-current", String(!inB));
      if ($("#tab-b")) $("#tab-b").setAttribute("aria-current", String(inB));
    }
    $$(".area-panel").forEach(function (p) { p.classList.toggle("active", p === target); });
    if (target && /^area-/.test(id)) metrics.track("seekers", "area_view");
    if (target) target.scrollIntoView();
  }
  window.addEventListener("hashchange", route); route();
  if ($("#first-meeting-details")) $("#first-meeting-details").addEventListener("toggle", function () { if (this.open) metrics.track("seekers", "first_meeting_view"); });

  /* ---------- Happening Next (viewer's clock; meeting timezone may still be [VERIFY]) ---------- */
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function nextOccurrence(day, hhmm) {
    var di = DAYS.indexOf(day), m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
    if (di < 0 || !m) return null;
    var now = new Date(), d = new Date(now), add = (di - now.getDay() + 7) % 7;
    d.setHours(+m[1], +m[2], 0, 0); d.setDate(now.getDate() + add);
    if (d <= now) d.setDate(d.getDate() + 7);
    return d;
  }
  var upcoming = (DATA.meetings || []).map(function (mt) { return { m: mt, at: nextOccurrence(mt.day, mt.time24) }; })
    .filter(function (x) { return x.at; }).sort(function (a, b) { return a.at - b.at; });
  if (upcoming.length && $("#happening-next")) {
    var u = upcoming[0];
    $("#happening-next").textContent = "Happening Next: " + u.at.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + ", " + u.m.timeLabel + " · " + u.m.label;
  }

  /* ---------- Download + calendar helpers ---------- */
  function download(name, mime, text) {
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  function icsEscape(s) { return String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); }
  function ymd(s) { return s.replace(/-/g, ""); }
  function ics(events) {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BoulderTree//Regional Site//EN", "CALSCALE:GREGORIAN"];
    events.forEach(function (e, i) {
      lines.push("BEGIN:VEVENT", "UID:" + stamp + "-" + i + "@bouldertree.local", "DTSTAMP:" + stamp);
      e.forEach(function (l) { lines.push(l); });
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR"); return lines.join("\r\n") + "\r\n";
  }
  var meetingIcs = $("#ics-meeting");
  if (meetingIcs && DATA.meetings && DATA.meetings[0]) {
    meetingIcs.addEventListener("click", function (e) {
      e.preventDefault();
      var mt = DATA.meetings[0], at = nextOccurrence(mt.day, mt.time24); if (!at) return;
      var p = function (n) { return (n < 10 ? "0" : "") + n; };
      var dt = at.getFullYear() + p(at.getMonth() + 1) + p(at.getDate()) + "T" + p(at.getHours()) + p(at.getMinutes()) + "00";
      // Floating local time (no TZID) while the meeting timezone is [VERIFY].
      download((DATA.slug || "meeting") + ".ics", "text/calendar", ics([[
        "DTSTART:" + dt, "DURATION:PT" + (mt.durationMinutes || 60) + "M", "RRULE:FREQ=WEEKLY;BYDAY=" + mt.day.slice(0, 2).toUpperCase(),
        "SUMMARY:" + icsEscape(mt.label), "DESCRIPTION:" + icsEscape((mt.format === "closed" ? "Closed meeting, for people who want to stop using." : mt.format === "open" ? "Open meeting: anyone may attend." : "") + " No dues or fees. Time zone, address, and online link: see the group page.")
      ]]));
    });
  }

  /* ---------- Flyers: full-page lightbox, download, print-ready sheet ---------- */
  var lb = $("#lightbox"), stage = $("#lb-stage"), cur = 0;
  function flyerButtons() { return $$("#gallery button[data-src]"); }
  function openFlyer(i) {
    var btns = flyerButtons(); if (!btns.length || !lb) return;
    cur = (i + btns.length) % btns.length; var b = btns[cur], title = b.getAttribute("data-title"), src = b.getAttribute("data-src");
    $("#lb-title").textContent = title;
    stage.className = "lb-stage";
    stage.innerHTML = b.getAttribute("data-pdf") ? '<object type="application/pdf" data="' + esc(src) + '" aria-label="' + esc(title) + '"><p class="pdf-note">PDF preview unavailable. Use Download.</p></object>' : '<img alt="Flyer: ' + esc(title) + '" src="' + esc(src) + '">';
    var dl = $("#lb-download"); dl.href = src; dl.setAttribute("download", b.getAttribute("data-name") || "flyer");
    if (!lb.open) { if (lb.showModal) lb.showModal(); else lb.setAttribute("open", ""); }
    metrics.track("sphere", "flyer_lightbox_open");
  }
  if (lb && $("#gallery")) {
    $("#gallery").addEventListener("click", function (e) { var b = e.target.closest("button[data-src]"); if (b) openFlyer(flyerButtons().indexOf(b)); });
    $("#lb-close").addEventListener("click", function () { lb.close(); });
    $("#lb-prev").addEventListener("click", function () { openFlyer(cur - 1); });
    $("#lb-next").addEventListener("click", function () { openFlyer(cur + 1); });
    $("#lb-zoom").addEventListener("click", function () { var a = stage.classList.toggle("actual"); this.textContent = a ? "Fit to screen" : "Actual size"; });
    $("#lb-download").addEventListener("click", function () { metrics.track("sphere", "flyer_download"); });
    lb.addEventListener("keydown", function (e) { if (e.key === "ArrowRight") openFlyer(cur + 1); if (e.key === "ArrowLeft") openFlyer(cur - 1); });
    $("#lb-print").addEventListener("click", function () {
      var b = flyerButtons()[cur];
      if (b.getAttribute("data-pdf")) { window.open(b.getAttribute("data-src"), "_blank", "noopener"); return; }
      $("#print-sheet").innerHTML = '<img alt="" src="' + esc(b.getAttribute("data-src")) + '"><p>' + esc(b.getAttribute("data-title")) + "</p>";
      document.body.classList.add("print-flyer"); metrics.track("sphere", "flyer_print");
      var img = $("#print-sheet img"), go = function () { window.print(); };
      if (img.complete) go(); else img.onload = go;
    });
    window.addEventListener("afterprint", function () { document.body.classList.remove("print-flyer"); });
  }

  /* ---------- Anonymity heuristics: shared scanner (templates/shared/anon-scan.js) ---------- */
  var scan = window.btAnonScan;
  var anonIssues = scan.anonIssues;
  window.btAnon = scan;

  /* ---------- Chair flyer upload: anonymity check BEFORE preview (Blueprint Automation #5) ---------- */
  if ($("#upload-form")) {
    var upFile = null, upScan = null;
    var showScan = function (r) {
      var box = $("#up-scan"), html = "";
      if (r.block.length) html += '<p class="msg err">Blocked until fixed:</p><ul>' + r.block.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
      if (r.warn.length) html += '<p class="msg">Please double-check:</p><ul>' + r.warn.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
      if (!r.block.length && !r.warn.length) html = '<p class="msg ok">No names, phone numbers, or emails found in the file name, details, or file metadata.</p>';
      box.innerHTML = html;
    };
    var typed = function () { return [$("#up-title").value, $("#up-area").value].join(" "); };
    var stripMetadata = function (dataUrl, cb) {
      // Re-encode raster images through a canvas: drops EXIF/XMP/IPTC (camera, author, GPS).
      var img = new Image();
      img.onload = function () {
        try { var c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); cb(c.toDataURL("image/png"), true); }
        catch (e) { cb(dataUrl, false); }
      };
      img.onerror = function () { cb(dataUrl, false); };
      img.src = dataUrl;
    };
    $("#up-file").addEventListener("change", function () {
      var f = this.files && this.files[0]; upFile = null; upScan = null; $("#up-preview").innerHTML = ""; $("#up-scan").innerHTML = ""; $("#up-msg").textContent = "";
      if (!f) return;
      if (!/^image\/(png|jpeg|gif|webp|svg\+xml)$|^application\/pdf$/.test(f.type)) { $("#up-msg").className = "msg err"; $("#up-msg").textContent = "Please choose a PNG, JPG, GIF, WebP, SVG, or PDF."; return; }
      if (f.size > 15 * 1024 * 1024) { $("#up-msg").className = "msg err"; $("#up-msg").textContent = "File is over 15 MB."; return; }
      metrics.track("sphere", "flyer_upload_started");
      var rb = new FileReader();
      rb.onload = function () {
        var bytes = new Uint8Array(rb.result);
        upScan = scan.scanFlyer({ name: f.name, type: f.type, bytes: bytes, typedText: typed() });
        showScan(upScan);
        if (upScan.block.length) { metrics.track("sphere", "flyer_upload_blocked"); return; }   // no preview until fixed
        var rd = new FileReader();
        rd.onload = function () {
          var raster = /^image\/(png|jpeg|webp)$/.test(f.type);
          var done = function (src, stripped) {
            upFile = { src: src, pdf: f.type === "application/pdf", name: f.name.replace(/\.[a-z0-9]+$/i, "") + (stripped ? ".png" : f.name.match(/\.[a-z0-9]+$/i)[0]), stripped: stripped };
            $("#up-preview").innerHTML = upFile.pdf ? '<p class="hint">PDF ready: ' + esc(f.name) + "</p>" : '<img alt="Preview of your flyer" src="' + src + '" class="up-thumb">' + (stripped ? '<p class="hint">Photo metadata removed.</p>' : "");
          };
          if (raster) stripMetadata(rd.result, done); else done(rd.result, false);
        };
        rd.readAsDataURL(f);
      };
      rb.readAsArrayBuffer(f);
    });
    $("#upload-form").addEventListener("submit", function (e) {
      e.preventDefault(); var m = $("#up-msg"), title = $("#up-title").value.trim(), probs = [];
      var t = anonIssues(typed());
      if (t.length) probs.push("remove " + t.join(" and ") + " from the details");
      if (upScan && upScan.block.length) probs.push("fix the file issues listed above");
      if (!upFile && !(upScan && upScan.block.length)) probs.push("choose a file");
      if (!title) probs.push("add an event title");
      if (!$("#up-end").value) probs.push("add the event end date (used for automatic archiving)");
      if (!$("#up-anon").checked) probs.push("confirm the anonymity checklist");
      if (probs.length) { m.className = "msg err"; m.textContent = "Before submitting, please " + probs.join("; ") + "."; if (t.length) metrics.track("sphere", "flyer_upload_blocked"); return; }
      var li = document.createElement("li");
      li.innerHTML = '<button type="button" data-title="' + esc(title + " (your preview)") + '" data-name="' + esc(upFile.name) + '" data-src="' + esc(upFile.src) + '" data-pdf="' + (upFile.pdf ? "1" : "") + '" aria-label="Open flyer full page: ' + esc(title) + '">' + (upFile.pdf ? '<span class="pdf-tile">PDF</span>' : '<img alt="" src="' + esc(upFile.src) + '">') + "<span>" + esc(title) + " (your preview)</span></button>";
      $("#gallery").appendChild(li); metrics.track("sphere", "flyer_upload_previewed");
      m.className = "msg ok"; m.textContent = "Preview added to the flyer gallery (this browser only). Category: " + $("#up-cat").value + ". It would be archived after " + $("#up-end").value + ". Nothing was uploaded. Endpoint [VERIFY].";
    });
  }

  /* ---------- Group Struggles & Website Ideas: triage router (Blueprint Webhook #7), local preview only ---------- */
  if ($("#struggles-form")) {
    $("#struggles-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var checked = $$('input[name="sf-topic[]"]:checked'), urg = document.querySelector('input[name="sf-urgency"]:checked');
      var payload = window.btTriage.triage({
        scope: SCOPE, groupOrArea: $("#sf-group").value.trim() || null,
        topics: checked.map(function (c) { return c.getAttribute("data-key"); }),
        details: $("#sf-support").value.trim(), urgency: urg ? urg.value : "routine", followUp: $("#sf-follow").value
      });
      var issues = anonIssues((payload.groupOrArea || "") + " " + payload.details), m = $("#sf-msg");
      if (!payload.topics.length && !payload.details) { m.className = "msg err"; m.textContent = "Pick at least one topic or write a note."; return; }
      if (issues.length) { m.className = "msg err"; m.textContent = "To protect anonymity, please remove " + issues.join(" and ") + "."; return; }
      payload.topics.forEach(function (k) { metrics.track("sphere", "struggles_" + k); });
      if (payload.urgency === "urgent") metrics.track("sphere", "struggles_urgent");
      metrics.track("sphere", "struggles_form_submitted");
      var R = window.btTriage.ROUTES;
      m.className = "msg ok"; m.textContent = "Preview only. This would be routed to " + payload.routing.all.map(function (r) { return R[r]; }).join(", ") + " (" + payload.urgency + "). Endpoint [VERIFY]. Payload:";
      var o = $("#sf-out"); o.hidden = false; o.textContent = JSON.stringify(payload, null, 2);
    });
  }

  /* ---------- Aug 2027 conference card: anonymous status + .ics ---------- */
  if ($("#conference")) {
    var CONF_KEY = "bt.conf2027.v1", conf = store.get(CONF_KEY, {});
    var confMsg = function () {
      var lbl = { booked: "You marked: booked a room.", planning: "You marked: planning to book.", "not-yet": "You marked: not yet." }[conf.status];
      $("#conf-msg").className = "msg ok"; $("#conf-msg").textContent = lbl ? lbl + " Saved on this device only, with no name attached." : "";
    };
    if (conf.status) { var r0 = document.querySelector('input[name="conf-status"][value="' + conf.status + '"]'); if (r0) r0.checked = true; }
    ["group", "in", "out"].forEach(function (k) { if (conf[k]) $("#conf-" + k).value = conf[k]; });
    confMsg();
    $$('input[name="conf-status"]').forEach(function (r) {
      r.addEventListener("change", function () { conf.status = r.value; store.set(CONF_KEY, conf); metrics.track("sphere", "conf_status_" + r.value); confMsg(); });
    });
    ["group", "in", "out"].forEach(function (k) {
      $("#conf-" + k).addEventListener("change", function () {
        var v = this.value.trim();
        if (k === "group" && anonIssues(v).length) { $("#conf-msg").className = "msg err"; $("#conf-msg").textContent = "Please use a group or area name only, no personal names or numbers."; return; }
        conf[k] = v; store.set(CONF_KEY, conf);
      });
    });
    if ($("#conf-book")) $("#conf-book").addEventListener("click", function (e) { e.preventDefault(); $("#conf-msg").className = "msg err"; $("#conf-msg").textContent = "The official booking link is not confirmed yet [VERIFY]."; });
    var rd = new Date(); rd.setDate(rd.getDate() + 7); $("#conf-remind").value = rd.toISOString().slice(0, 10);
    $("#conf-ics").addEventListener("click", function () {
      var rem = $("#conf-remind").value; if (!rem) { $("#conf-msg").className = "msg err"; $("#conf-msg").textContent = "Pick a reminder date."; return; }
      var evs = [["DTSTART;VALUE=DATE:" + ymd(rem), "SUMMARY:" + icsEscape("Reserve my August 2027 World Conference room (room block)"), "DESCRIPTION:" + icsEscape("Booking link, hotel, and $0-upfront terms: see the regional site."), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reserve conference room", "TRIGGER:PT9H", "END:VALARM"]];
      var ci = $("#conf-in").value, co = $("#conf-out").value;
      if (ci && co && co > ci) evs.push(["DTSTART;VALUE=DATE:" + ymd(ci), "DTEND;VALUE=DATE:" + ymd(co), "SUMMARY:" + icsEscape("August 2027 World Conference stay"), "DESCRIPTION:" + icsEscape("Official dates and hotel: see the regional site.")]);
      download("world-conference-2027-reminder.ics", "text/calendar", ics(evs)); metrics.track("sphere", "conf_calendar_add");
    });
  }

  if ($("#metrics-export")) $("#metrics-export").addEventListener("click", function () { download("ca-service-metrics.json", "application/json", JSON.stringify(metrics.snapshot(), null, 2)); });
  renderMetrics();
})();
/* BoulderTree regional beta V2 runtime (loaded after the shared site.js).
 * Meeting finder filters, per-meeting .ics, and offline support. No network calls except the
 * same-origin service worker; no cookies; filters live in the URL only. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var DATA = {};
  try { DATA = JSON.parse(($("#site-data") || {}).textContent || "{}"); } catch (e) { DATA = {}; }
  var MEETINGS = DATA.meetings || [];
  var metrics = window.caMetrics || { track: function () {} };
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function nextOccurrence(day, hhmm, now) {
    var di = DAYS.indexOf(day), m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
    if (di < 0 || !m) return null;
    now = now || new Date();
    var d = new Date(now.getTime()), add = (di - now.getDay() + 7) % 7;
    d.setHours(+m[1], +m[2], 0, 0); d.setDate(now.getDate() + add);
    if (d <= now) d.setDate(d.getDate() + 7);
    return d;
  }
  function untilLabel(at, now) {
    var mins = Math.round((at - now) / 60000);
    if (mins < 60) return "Starts in " + mins + " min";
    if (mins < 24 * 60) return "Starts in about " + Math.round(mins / 60) + " h";
    return "";
  }

  /* ---------- .ics (floating local time unless the meeting's timezone is confirmed) ---------- */
  function download(name, mime, text) {
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  var icsEsc = function (s) { return String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); };
  var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
  function meetingVevent(mt, i, stamp) {
    var at = nextOccurrence(mt.day, mt.time24); if (!at) return [];
    var dt = at.getFullYear() + p2(at.getMonth() + 1) + p2(at.getDate()) + "T" + p2(at.getHours()) + p2(at.getMinutes()) + "00";
    var start = mt.timezone ? "DTSTART;TZID=" + mt.timezone + ":" + dt : "DTSTART:" + dt;
    return ["BEGIN:VEVENT", "UID:" + (mt.id || "meeting-" + i) + "@bouldertree.invalid", "DTSTAMP:" + stamp, start,
      "DURATION:PT" + (mt.durationMinutes || 60) + "M", "RRULE:FREQ=WEEKLY;BYDAY=" + mt.day.slice(0, 2).toUpperCase(),
      "SUMMARY:" + icsEsc(mt.label),
      "DESCRIPTION:" + icsEsc((mt.format === "closed" ? "Closed meeting, for people who want to stop using." : mt.format === "open" ? "Open meeting: anyone may attend." : "") + " No dues or fees. Address and online link: see the group page." + (mt.timezone ? "" : " Time is the venue's local time.")),
      "END:VEVENT"];
  }
  function icsFor(list) {
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BoulderTree//Regional Beta V2//EN", "CALSCALE:GREGORIAN"];
    list.forEach(function (mt, i) { lines = lines.concat(meetingVevent(mt, i, stamp)); });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n") + "\r\n";
  }
  window.btBetaIcs = { icsFor: icsFor, nextOccurrence: nextOccurrence };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ics]");
    if (!b) return;
    e.preventDefault();
    var key = b.getAttribute("data-ics"), list;
    if (key === "visible") list = $$(".meeting:not([hidden])").map(function (li) { return MEETINGS[+li.getAttribute("data-i")]; });
    else list = [MEETINGS[+key]];
    list = list.filter(Boolean);
    if (!list.length) return;
    download(list.length === 1 ? (list[0].id || "meeting") + ".ics" : "meetings.ics", "text/calendar", icsFor(list));
    metrics.track("seekers", "meeting_calendar_add");
  });

  /* ---------- Meeting finder: progressive enhancement over the static list ---------- */
  var form = $("#finder"), list = $("#meeting-list");
  if (form && list) {
    var fields = ["area", "day", "attend", "format", "q"];
    var params = new URLSearchParams(location.search);
    fields.forEach(function (f) { var el = form.elements[f]; if (el && params.get(f)) el.value = params.get(f); });
    if (form.elements.soon && params.get("soon") === "1") form.elements.soon.checked = true;
    var apply = function (push) {
      var now = new Date(), v = {};
      fields.forEach(function (f) { v[f] = form.elements[f] ? String(form.elements[f].value || "").trim() : ""; });
      var soon = form.elements.soon && form.elements.soon.checked;
      var today = DAYS[now.getDay()], shown = 0;
      var items = $$(".meeting", list).map(function (li) {
        var mt = MEETINGS[+li.getAttribute("data-i")] || {}, at = nextOccurrence(mt.day, mt.time24, now);
        var ok = (!v.area || mt.areaSlug === v.area) &&
          (!v.day || (v.day === "today" ? mt.day === today : mt.day === v.day)) &&
          (!v.attend || (v.attend === "in-person" ? /^(in-person|hybrid)$/.test(mt.attendance) : /^(online|hybrid)$/.test(mt.attendance))) &&
          (!v.format || mt.format === v.format) &&
          (!v.q || (mt.label + " " + mt.areaName + " " + (mt.city || "")).toLowerCase().indexOf(v.q.toLowerCase()) >= 0) &&
          (!soon || (at && at - now <= 24 * 3600 * 1000));
        li.hidden = !ok; if (ok) shown++;
        var s = $(".soon", li); if (s) s.textContent = at ? untilLabel(at, now) : "";
        return { li: li, at: at ? at.getTime() : Infinity };
      });
      items.sort(function (a, b) { return a.at - b.at; }).forEach(function (x) { list.appendChild(x.li); });
      $("#results-note").textContent = shown === 1 ? "1 meeting matches." : shown + " meetings match.";
      $("#finder-empty").hidden = shown !== 0;
      if (push && history.replaceState) {
        var q = new URLSearchParams();
        fields.forEach(function (f) { if (v[f]) q.set(f, v[f]); });
        if (soon) q.set("soon", "1");
        history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : ""));
      }
    };
    form.addEventListener("input", function () { apply(true); });
    form.addEventListener("change", function () { apply(true); });
    form.addEventListener("submit", function (e) { e.preventDefault(); apply(true); });
    if ($("#finder-reset")) $("#finder-reset").addEventListener("click", function () { form.reset(); apply(true); });
    apply(false);
    metrics.track("seekers", "happening_next_view");
  }

  /* ---------- Home: next three meetings ---------- */
  var nextBox = $("#next-three");
  if (nextBox && MEETINGS.length) {
    var now = new Date();
    var up = MEETINGS.map(function (m, i) { return { m: m, i: i, at: nextOccurrence(m.day, m.time24, now) }; })
      .filter(function (x) { return x.at; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 3);
    nextBox.innerHTML = up.map(function (x) {
      var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
      return '<li><span class="when">' + esc(x.at.toLocaleDateString("en-US", { weekday: "long" })) + ", " + esc(x.m.timeLabel) + "</span> · " +
        '<a href="' + esc(nextBox.getAttribute("data-base") + x.m.href) + '">' + esc(x.m.groupName) + "</a> · " + esc(x.m.venueLabel) + " · " + esc(x.m.modeLabel) + "</li>";
    }).join("");
  }

  /* ---------- Privacy page: turn counting off, or delete everything saved on this device ---------- */
  var say = function (t) { var m = $("#privacy-msg"); if (m) { m.className = "msg ok"; m.textContent = t; } };
  var optout = $("#metrics-optout");
  if (optout) {
    var isOff = function () { try { return JSON.parse(localStorage.getItem("bt.metrics.off") || "false"); } catch (e) { return false; } };
    var label = function () { optout.textContent = isOff() ? "Turn counting back on" : "Turn off counting on this device"; };
    label();
    optout.addEventListener("click", function () {
      try { localStorage.setItem("bt.metrics.off", JSON.stringify(!isOff())); } catch (e) {}
      label(); say(isOff() ? "Counting is off on this device." : "Counting is on again.");
    });
  }
  var clearAll = $("#device-clear");
  if (clearAll) clearAll.addEventListener("click", function () {
    try { Object.keys(localStorage).filter(function (k) { return k.indexOf("bt.") === 0; }).forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    if (window.caches) caches.keys().then(function (ks) { ks.forEach(function (k) { if (k.indexOf("bt-") === 0) caches.delete(k); }); });
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); });
    if (optout) optout.textContent = "Turn off counting on this device";
    say("Done. Everything this site saved on this device has been deleted.");
  });

  /* ---------- Offline support (same-origin service worker; http(s) only) ---------- */
  var swUrl = document.documentElement.getAttribute("data-sw");
  if (swUrl && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () { navigator.serviceWorker.register(swUrl).catch(function () {}); });
  }
})();
