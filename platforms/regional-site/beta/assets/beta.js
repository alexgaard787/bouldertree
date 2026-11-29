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
