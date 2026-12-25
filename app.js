"use strict";
/* SunPath — solar almanac. NOAA solar approximation, all local.
   Pure maths functions are exported for Node unit tests. */
var RAD = Math.PI / 180, DEG = 180 / Math.PI;
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function dayOfYear(y, m, d) {
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
}
function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

/* Equation of time (min) + solar declination (rad) for a date/hour. */
function solarParams(y, m, d, hour) {
  var doy = dayOfYear(y, m, d);
  var gamma = 2 * Math.PI / (isLeap(y) ? 366 : 365) * (doy - 1 + (hour - 12) / 24);
  var eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  var decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  return { eqtime: eqtime, decl: decl, doy: doy };
}

/* Minutes-from-midnight (local) when sun crosses altitude altDeg.
   Returns null when it never crosses (polar day/night). morning=true rising. */
function crossingMinutes(lat, lon, y, m, d, tzOffsetMin, altDeg, morning) {
  var p = solarParams(y, m, d, 12);
  var latR = lat * RAD, zen = (90 - altDeg) * RAD;
  var cosHA = (Math.cos(zen) / (Math.cos(latR) * Math.cos(p.decl))) - Math.tan(latR) * Math.tan(p.decl);
  if (cosHA < -1 || cosHA > 1) return null;
  var ha = Math.acos(cosHA) * DEG; /* degrees */
  var noon = 720 - 4 * lon - p.eqtime + tzOffsetMin;
  return morning ? noon - ha * 4 : noon + ha * 4;
}
function solarNoonMinutes(lon, y, m, d, tzOffsetMin) {
  var p = solarParams(y, m, d, 12);
  return 720 - 4 * lon - p.eqtime + tzOffsetMin;
}
/* Altitude + azimuth (deg, azimuth clockwise from north) at local minutes. */
function sunPosition(lat, lon, y, m, d, tzOffsetMin, minutes) {
  var p = solarParams(y, m, d, minutes / 60);
  var tst = minutes + p.eqtime + 4 * lon - tzOffsetMin; /* true solar time */
  var haDeg = tst / 4 - 180;
  if (haDeg < -180) haDeg += 360;
  var ha = haDeg * RAD, latR = lat * RAD;
  var cosZen = clamp(Math.sin(latR) * Math.sin(p.decl) + Math.cos(latR) * Math.cos(p.decl) * Math.cos(ha), -1, 1);
  var zen = Math.acos(cosZen);
  var alt = 90 - zen * DEG;
  var azDen = Math.cos(latR) * Math.sin(zen);
  var az;
  if (Math.abs(azDen) < 1e-9) az = haDeg < 0 ? 90 : 270;
  else {
    var cosAz = clamp((Math.sin(p.decl) - Math.sin(latR) * cosZen) / azDen, -1, 1);
    az = Math.acos(cosAz) * DEG;
    if (haDeg > 0) az = 360 - az;
    az = ((az % 360) + 360) % 360; /* clockwise from north: sunrise ESE in Dec, noon S (N hemisphere) */
  }
  return { altitude: alt, azimuth: az, declination: p.decl * DEG, eqtime: p.eqtime };
}
function compassPoint(az) {
  var pts = ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"];
  return pts[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
}
function fmtTime(mins) {
  if (mins === null || mins === undefined || isNaN(mins)) return "—";
  var t = ((Math.round(mins) % 1440) + 1440) % 1440;
  var h = Math.floor(t / 60), mm = t % 60;
  var ap = h >= 12 ? "PM" : "AM", h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ":" + String(mm).padStart(2, "0") + " " + ap;
}
function fmtDur(mins) {
  if (mins === null || isNaN(mins)) return "—";
  var h = Math.floor(mins / 60), mm = Math.round(mins % 60);
  if (mm === 60) { h++; mm = 0; }
  return h + "h " + String(mm).padStart(2, "0") + "m";
}
function dayEvents(lat, lon, y, m, d, tz) {
  var ev = {
    blueAM: crossingMinutes(lat, lon, y, m, d, tz, -6, true),
    dawn: crossingMinutes(lat, lon, y, m, d, tz, -6, true),
    sunrise: crossingMinutes(lat, lon, y, m, d, tz, -0.833, true),
    goldenAMend: crossingMinutes(lat, lon, y, m, d, tz, 6, true),
    noon: solarNoonMinutes(lon, y, m, d, tz),
    goldenPMstart: crossingMinutes(lat, lon, y, m, d, tz, 6, false),
    sunset: crossingMinutes(lat, lon, y, m, d, tz, -0.833, false),
    dusk: crossingMinutes(lat, lon, y, m, d, tz, -6, false)
  };
  ev.dayLength = (ev.sunrise !== null && ev.sunset !== null) ? ev.sunset - ev.sunrise : null;
  ev.polar = ev.sunrise === null
    ? (sunPosition(lat, lon, y, m, d, tz, ev.noon).altitude > 0 ? "day" : "night") : null;
  return ev;
}
function phaseFor(alt, minutes, noon) {
  if (alt < -12) return "Deep night";
  if (alt < -6) return minutes < noon ? "Astronomical dawn" : "Astronomical dusk";
  if (alt < -0.833) return minutes < noon ? "Blue hour · dawn" : "Blue hour · dusk";
  if (alt < 6) return minutes < noon ? "Golden hour · morning" : "Golden hour · evening";
  if (alt < 25) return minutes < noon ? "Soft morning light" : "Soft afternoon light";
  if (alt < 50) return "Bright daylight";
  return "High sun";
}
function photoScore(alt) {
  if (alt < -6) return { score: 2, title: "Too dark for portraits", text: "Sun is well below the horizon. Long exposures, city lights and star shots only." };
  if (alt < -0.833) return { score: 8, title: "Blue hour — city glow time", text: "Deep blue sky, warm windows. Best for skylines, streets and moody frames." };
  if (alt <= 6) return { score: 10, title: "Golden hour — shoot now", text: "Low, warm, directional light. Skin glows, shadows stretch, everything looks expensive." };
  if (alt <= 20) return { score: 8, title: "Soft angled light", text: "Still flattering for portraits and texture. Turn subjects side-on to the sun." };
  if (alt <= 40) return { score: 5, title: "Workable, watch the shadows", text: "Light is getting hard. Find open shade for people; landscapes still fine." };
  return { score: 3, title: "Harsh overhead sun", text: "Short shadows, squinting subjects, blown highlights. Wait for evening or shoot indoors." };
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { solarParams, crossingMinutes, solarNoonMinutes, sunPosition, compassPoint, fmtTime, fmtDur, dayEvents, phaseFor, photoScore, dayOfYear };
}

/* ---------------- UI ---------------- */
if (typeof document !== "undefined") {
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PRESETS = [
    { name: "Panvel", lat: 18.9894, lon: 73.1175 },
    { name: "Mumbai", lat: 19.076, lon: 72.8777 },
    { name: "Pune", lat: 18.5204, lon: 73.8567 },
    { name: "Delhi", lat: 28.6139, lon: 77.209 },
    { name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
    { name: "Chennai", lat: 13.0827, lon: 80.2707 },
    { name: "Kolkata", lat: 22.5726, lon: 88.3639 },
    { name: "Jaipur", lat: 26.9124, lon: 75.7873 }
  ];
  var state = {
    lat: 18.9894, lon: 73.1175, place: "Panvel",
    minutes: 720, live: true, objH: 2,
    saved: []
  };
  try { state.saved = JSON.parse(localStorage.getItem("sunpath-spots") || "[]"); } catch (e) { state.saved = []; }
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function tz() { return -new Date().getTimezoneOffset(); }
  function dateParts() {
    var v = $("dateIn").value;
    if (!v) { var n = new Date(); return [n.getFullYear(), n.getMonth() + 1, n.getDate()]; }
    var p = v.split("-"); return [+p[0], +p[1], +p[2]];
  }
  function isToday() {
    var p = dateParts(), n = new Date();
    return p[0] === n.getFullYear() && p[1] === n.getMonth() + 1 && p[2] === n.getDate();
  }

  /* preset chips */
  var chips = $("presetChips");
  PRESETS.forEach(function (p) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = p.name;
    b.setAttribute("aria-pressed", p.name === state.place ? "true" : "false");
    b.addEventListener("click", function () {
      state.lat = p.lat; state.lon = p.lon; state.place = p.name;
      $("latIn").value = p.lat; $("lonIn").value = p.lon;
      syncChips(); render();
    });
    b.dataset.name = p.name;
    chips.appendChild(b);
  });
  function syncChips() {
    Array.prototype.forEach.call(chips.children, function (c) {
      c.setAttribute("aria-pressed", c.dataset.name === state.place ? "true" : "false");
    });
    $("locBadge").textContent = state.place + " · " + state.lat.toFixed(3) + "°, " + state.lon.toFixed(3) + "°";
  }

  /* arc geometry: semicircle centre (360,330) r=300, altitude mapped to radius lift */
  var CX = 360, CY = 330, R = 300;
  function arcPoint(minutes, ev) {
    /* x by time fraction sunrise->sunset (extended), y by altitude */
    var p = dateParts();
    var pos = sunPosition(state.lat, state.lon, p[0], p[1], p[2], tz(), minutes);
    var frac;
    if (ev.sunrise !== null && ev.sunset !== null && ev.sunset > ev.sunrise) {
      frac = (minutes - ev.sunrise) / (ev.sunset - ev.sunrise);
    } else frac = minutes / 1440;
    var ang = Math.PI * (1 - clamp(frac, -0.12, 1.12));
    var lift = clamp(pos.altitude, -18, 90) / 90; /* higher sun rides inner track */
    var r = R - lift * 46;
    return { x: CX + r * Math.cos(ang), y: CY - r * Math.sin(ang) * 0.92, pos: pos, frac: frac };
  }
  function buildArcDecor(ev) {
    var ticks = "", i, a, x1, y1, x2, y2;
    for (i = 0; i <= 24; i++) {
      a = Math.PI * (1 - i / 24);
      var long = i % 6 === 0;
      x1 = CX + (R + 8) * Math.cos(a); y1 = CY - (R + 8) * Math.sin(a) * 0.92;
      x2 = CX + (R + (long ? 26 : 16)) * Math.cos(a); y2 = CY - (R + (long ? 26 : 16)) * Math.sin(a) * 0.92;
      ticks += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" class="arc-tick' + (long ? " long" : "") + '"/>';
    }
    $("arcTicks").innerHTML = ticks;
    var marks = "";
    for (i = 0; i <= 12; i++) {
      var x = 60 + i * 50;
      marks += '<line x1="' + x + '" y1="330" x2="' + x + '" y2="' + (i % 3 === 0 ? 344 : 338) + '" class="horizon-tick"/>';
    }
    $("horizonMarks").innerHTML = marks;
    /* full-day path sampled every 10 min */
    var d = "", done = "";
    for (var mins = 0; mins <= 1440; mins += 10) {
      var pt = arcPoint(mins, ev);
      d += (mins === 0 ? "M" : "L") + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + " ";
      if (mins <= state.minutes) done += (done === "" ? "M" : "L") + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + " ";
    }
    $("arcPath").setAttribute("d", d);
    $("arcDone").setAttribute("d", done);
    /* event beads */
    var beads = [
      [ev.sunrise, "sunrise", "☀"], [ev.goldenAMend, "golden ends", ""],
      [ev.noon, "solar noon", ""], [ev.goldenPMstart, "golden starts", ""],
      [ev.sunset, "sunset", ""]
    ], html = "";
    beads.forEach(function (b) {
      if (b[0] === null) return;
      var pt = arcPoint(b[0], ev);
      html += '<g class="bead"><circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="5"/><title>' + b[1] + " " + fmtTime(b[0]) + "</title></g>";
    });
    $("arcEvents").innerHTML = html;
    /* rays */
    var rays = "";
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4;
      rays += '<line x1="' + (22 * Math.cos(a)).toFixed(1) + '" y1="' + (22 * Math.sin(a)).toFixed(1) + '" x2="' + (29 * Math.cos(a)).toFixed(1) + '" y2="' + (29 * Math.sin(a)).toFixed(1) + '" class="sun-ray"/>';
    }
    $("sunRays").innerHTML = rays;
  }

  function buildCompassDecor() {
    var t = "", i, a;
    for (i = 0; i < 72; i++) {
      a = i * 5 * RAD;
      var long = i % 18 === 0, mid = i % 6 === 0;
      var r1 = long ? 80 : mid ? 86 : 90;
      t += '<line x1="' + (110 + r1 * Math.sin(a)).toFixed(1) + '" y1="' + (110 - r1 * Math.cos(a)).toFixed(1) +
           '" x2="' + (110 + 96 * Math.sin(a)).toFixed(1) + '" y2="' + (110 - 96 * Math.cos(a)).toFixed(1) +
           '" class="comp-tick' + (long ? " long" : "") + '"/>';
    }
    $("compTicks").innerHTML = t;
    var cards = [["N", 0], ["E", 90], ["S", 180], ["W", 270]], html = "";
    cards.forEach(function (c) {
      var a2 = c[1] * RAD;
      html += '<text x="' + (110 + 64 * Math.sin(a2)).toFixed(1) + '" y="' + (114 - 64 * Math.cos(a2)).toFixed(1) + '" class="comp-card">' + c[0] + "</text>";
    });
    $("compCardinals").innerHTML = html;
  }

  function ledgerRows(ev) {
    return [
      ["Blue hour begins", ev.blueAM, "sky turns deep blue"],
      ["Civil dawn", ev.dawn, "first usable light"],
      ["Sunrise", ev.sunrise, "upper limb crosses horizon"],
      ["Golden hour ends", ev.goldenAMend, "sun passes +6°"],
      ["Solar noon", ev.noon, "sun highest, shadows shortest"],
      ["Golden hour begins", ev.goldenPMstart, "sun drops to +6°"],
      ["Sunset", ev.sunset, "last direct light"],
      ["Civil dusk", ev.dusk, "blue hour ends"]
    ];
  }

  function render() {
    var p = dateParts(), y = p[0], m = p[1], d = p[2];
    var ev = dayEvents(state.lat, state.lon, y, m, d, tz());
    var pos = sunPosition(state.lat, state.lon, y, m, d, tz(), state.minutes);

    buildArcDecor(ev);
    var pt = arcPoint(state.minutes, ev);
    var sun = $("sunGroup");
    sun.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
    sun.setAttribute("aria-valuenow", Math.round(state.minutes));
    sun.setAttribute("aria-valuetext", fmtTime(state.minutes));
    var below = pos.altitude < -0.833;
    $("sunDisc").setAttribute("class", below ? "below" : pos.altitude <= 6 ? "golden" : "");
    $("sunHalo").style.opacity = below ? "0.25" : "1";

    $("readTime").textContent = fmtTime(state.minutes);
    $("readPhase").textContent = phaseFor(pos.altitude, state.minutes, ev.noon) + (state.live && isToday() ? " · live" : "");
    $("readAlt").textContent = pos.altitude.toFixed(1) + "°";
    $("readAz").textContent = Math.round(pos.azimuth) + "°";
    $("readDir").textContent = compassPoint(pos.azimuth);
    if (document.activeElement !== $("timeScrub")) $("timeScrub").value = Math.round(state.minutes);
    $("liveBtn").setAttribute("aria-pressed", state.live ? "true" : "false");
    $("liveBtn").textContent = state.live ? "● LIVE" : "○ Go live";

    /* ledger */
    var rows = ledgerRows(ev), html = "";
    if (ev.polar) {
      html = '<li class="ledger-row polar"><span>' + (ev.polar === "day" ? "Polar day" : "Polar night") +
        '</span><b>' + (ev.polar === "day" ? "sun never sets" : "sun never rises") + '</b><small>at this latitude on this date</small></li>';
    }
    rows.forEach(function (r) {
      var active = r[1] !== null && Math.abs(state.minutes - r[1]) <= 20;
      html += '<li class="ledger-row' + (active ? " active" : "") + '"><span>' + r[0] + '</span><b>' +
        fmtTime(r[1]) + '</b><small>' + r[2] + "</small></li>";
    });
    if (ev.dayLength !== null) {
      html += '<li class="ledger-row total"><span>Day length</span><b>' + fmtDur(ev.dayLength) +
        '</b><small>night ' + fmtDur(1440 - ev.dayLength) + "</small></li>";
    }
    $("ledger").innerHTML = html;

    /* day bar: night / blue / golden / day segments */
    var bar = $("dayBar");
    if (ev.sunrise !== null) {
      var segs = [
        [0, ev.blueAM, "night"], [ev.blueAM, ev.sunrise, "blue"],
        [ev.sunrise, ev.goldenAMend, "golden"], [ev.goldenAMend, ev.goldenPMstart, "day"],
        [ev.goldenPMstart, ev.sunset, "golden"], [ev.sunset, ev.dusk, "blue"], [ev.dusk, 1440, "night"]
      ], bh = "";
      segs.forEach(function (s) {
        if (s[0] === null || s[1] === null || s[1] <= s[0]) return;
        bh += '<i class="seg-' + s[2] + '" style="left:' + (s[0] / 14.4) + "%;width:" + ((s[1] - s[0]) / 14.4) + '%"></i>';
      });
      bh += '<i class="seg-now" style="left:' + (state.minutes / 14.4) + '%"></i>';
      bar.innerHTML = bh;
      $("dayBarText").textContent = "Midnight → midnight: night, blue hour, golden hour, full day. Marker = " + fmtTime(state.minutes) + ".";
    } else {
      bar.innerHTML = '<i class="seg-' + (ev.polar === "day" ? "day" : "night") + '" style="left:0;width:100%"></i>';
      $("dayBarText").textContent = ev.polar === "day" ? "24 hours of daylight today." : "24 hours of darkness today.";
    }

    /* shadow compass */
    var az = pos.azimuth, shAz = (az + 180) % 360;
    var aR = az * RAD, sR = shAz * RAD;
    var sunEl = $("compSun");
    sunEl.setAttribute("cx", (110 + 82 * Math.sin(aR)).toFixed(1));
    sunEl.setAttribute("cy", (110 - 82 * Math.cos(aR)).toFixed(1));
    sunEl.setAttribute("class", below ? "below" : "");
    var sl = $("sunLine");
    sl.setAttribute("x2", (110 + 70 * Math.sin(aR)).toFixed(1));
    sl.setAttribute("y2", (110 - 70 * Math.cos(aR)).toFixed(1));
    var hl = $("shadowLine");
    var shadowReach = below ? 0 : clamp(28 / Math.max(Math.tan(pos.altitude * RAD), 0.08), 12, 88);
    hl.setAttribute("x2", (110 + shadowReach * Math.sin(sR)).toFixed(1));
    hl.setAttribute("y2", (110 - shadowReach * Math.cos(sR)).toFixed(1));
    hl.style.opacity = below ? "0.15" : "1";
    $("shadowText").innerHTML = below
      ? "Sun is below the horizon — no direct shadow right now. It rises toward <b>" +
        (ev.sunrise !== null ? compassPoint(sunPosition(state.lat, state.lon, y, m, d, tz(), ev.sunrise).azimuth) : "—") + "</b>."
      : "Sun sits toward <b>" + compassPoint(az) + "</b> (" + Math.round(az) + "°), so every shadow points <b>" +
        compassPoint(shAz) + "</b> (" + Math.round(shAz) + "°).";
    $("objHeightVal").textContent = state.objH + " m";
    $("shadowLen").innerHTML = below ? "Shadow length: <b>—</b> (no direct sun)"
      : "A " + state.objH + " m object casts a <b>" +
        (state.objH / Math.tan(Math.max(pos.altitude, 0.5) * RAD)).toFixed(1) + " m</b> shadow toward " + compassPoint(shAz) + ".";

    /* photo verdict */
    var v = photoScore(pos.altitude);
    $("verdictScore").textContent = v.score + "/10";
    $("verdictScore").dataset.level = v.score >= 8 ? "great" : v.score >= 5 ? "ok" : "poor";
    $("verdictTitle").textContent = v.title;
    $("verdictText").textContent = v.text;
    var tips = [];
    if (ev.goldenAMend !== null) tips.push("Morning golden window: " + fmtTime(ev.sunrise) + " – " + fmtTime(ev.goldenAMend) + ".");
    if (ev.goldenPMstart !== null) tips.push("Evening golden window: " + fmtTime(ev.goldenPMstart) + " – " + fmtTime(ev.sunset) + ", blue hour till " + fmtTime(ev.dusk) + ".");
    tips.push("At solar noon (" + fmtTime(ev.noon) + ") the sun peaks at " +
      sunPosition(state.lat, state.lon, y, m, d, tz(), ev.noon).altitude.toFixed(0) + "° — " +
      (sunPosition(state.lat, state.lon, y, m, d, tz(), ev.noon).altitude > 60 ? "nearly overhead, plan shade." : "a kind angle for most of the day."));
    $("photoTips").innerHTML = tips.map(function (t) { return "<li>" + t + "</li>"; }).join("");

    renderYear(y);
    renderSaved();
    syncChips();
  }

  function renderYear(y) {
    var months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    var vals = months.map(function (_, i) {
      var ev = dayEvents(state.lat, state.lon, y, i + 1, 15, tz());
      return ev.dayLength === null ? (ev.polar === "day" ? 1440 : 0) : ev.dayLength;
    });
    var max = Math.max.apply(null, vals.concat([1]));
    var cur = dateParts()[1] - 1;
    $("yearChart").innerHTML = vals.map(function (v, i) {
      return '<div class="yr-col' + (i === cur ? " now" : "") + '" title="' + months[i] + " 15: " + fmtDur(v) + ' daylight">' +
        '<i style="height:' + Math.round(v / max * 100) + '%"></i><span>' + months[i][0] + "</span></div>";
    }).join("");
    var longest = vals.indexOf(Math.max.apply(null, vals)), shortest = vals.indexOf(Math.min.apply(null, vals));
    $("yearText").textContent = "Mid-month day length at " + state.place + ": longest around " + months[longest] +
      " (" + fmtDur(vals[longest]) + "), shortest around " + months[shortest] + " (" + fmtDur(vals[shortest]) + ").";
    var jun = dayEvents(state.lat, state.lon, y, 6, 21, tz());
    var dec = dayEvents(state.lat, state.lon, y, 12, 21, tz());
    $("solstice").innerHTML =
      '<div><span>21 Jun solstice</span><b>' + fmtDur(jun.dayLength) + '</b><small>' + fmtTime(jun.sunrise) + " → " + fmtTime(jun.sunset) + "</small></div>" +
      '<div><span>21 Dec solstice</span><b>' + fmtDur(dec.dayLength) + '</b><small>' + fmtTime(dec.sunrise) + " → " + fmtTime(dec.sunset) + "</small></div>";
  }

  function renderSaved() {
    var g = $("savedGrid");
    $("savedEmpty").style.display = state.saved.length ? "none" : "";
    var p = dateParts();
    g.innerHTML = state.saved.map(function (s, i) {
      var ev = dayEvents(s.lat, s.lon, p[0], p[1], p[2], tz());
      return '<article class="saved-card"><div><b>' + escapeHtml(s.name) + '</b><small>' +
        s.lat.toFixed(3) + "°, " + s.lon.toFixed(3) + '°</small></div>' +
        '<p>☀ ' + fmtTime(ev.sunrise) + " → " + fmtTime(ev.sunset) + " · " + fmtDur(ev.dayLength) + "</p>" +
        '<div class="saved-actions"><button type="button" data-open="' + i + '">Open</button>' +
        '<button type="button" data-del="' + i + '" aria-label="Delete ' + escapeHtml(s.name) + '">Delete</button></div></article>';
    }).join("");
    Array.prototype.forEach.call(g.querySelectorAll("[data-open]"), function (b) {
      b.addEventListener("click", function () {
        var s = state.saved[+b.dataset.open];
        state.lat = s.lat; state.lon = s.lon; state.place = s.name;
        $("latIn").value = s.lat; $("lonIn").value = s.lon;
        render(); window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    Array.prototype.forEach.call(g.querySelectorAll("[data-del]"), function (b) {
      b.addEventListener("click", function () {
        state.saved.splice(+b.dataset.del, 1);
        localStorage.setItem("sunpath-spots", JSON.stringify(state.saved));
        renderSaved(); toast("Spot deleted.");
      });
    });
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* interactions */
  function setMinutes(mins, fromUser) {
    state.minutes = clamp(mins, 0, 1439);
    if (fromUser) state.live = false;
    render();
  }
  $("timeScrub").addEventListener("input", function (e) { setMinutes(+e.target.value, true); });
  $("liveBtn").addEventListener("click", function () {
    state.live = true;
    var n = new Date();
    $("dateIn").value = isoDate(n);
    state.minutes = n.getHours() * 60 + n.getMinutes();
    render(); toast("Live — sun follows your clock.");
  });
  document.querySelectorAll("[data-jump]").forEach(function (b) {
    b.addEventListener("click", function () {
      var p = dateParts();
      var ev = dayEvents(state.lat, state.lon, p[0], p[1], p[2], tz());
      var target = b.dataset.jump === "goldenAM"
        ? (ev.sunrise !== null && ev.goldenAMend !== null ? (ev.sunrise + ev.goldenAMend) / 2 : null)
        : b.dataset.jump === "goldenPM"
        ? (ev.goldenPMstart !== null && ev.sunset !== null ? (ev.goldenPMstart + ev.sunset) / 2 : null)
        : ev.noon;
      if (target === null) { toast("That window does not happen on this date here."); return; }
      setMinutes(target, true);
      toast("Jumped to " + fmtTime(target) + ".");
    });
  });

  /* drag the sun along the arc */
  var dragging = false;
  function pointerToMinutes(e) {
    var svg = $("arcSvg"), r = svg.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * 720;
    var y = (e.clientY - r.top) / r.height * 380;
    var ang = Math.atan2((CY - y) / 0.92, x - CX); /* 0..PI across the arc */
    var frac = clamp(1 - ang / Math.PI, 0, 1);
    var p = dateParts();
    var ev = dayEvents(state.lat, state.lon, p[0], p[1], p[2], tz());
    if (ev.sunrise !== null && ev.sunset !== null) return ev.sunrise + frac * (ev.sunset - ev.sunrise);
    return frac * 1440;
  }
  var stage = $("arcStage");
  stage.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return;
    dragging = true; stage.setPointerCapture(e.pointerId);
    setMinutes(pointerToMinutes(e), true);
  });
  stage.addEventListener("pointermove", function (e) { if (dragging) setMinutes(pointerToMinutes(e), true); });
  stage.addEventListener("pointerup", function () { dragging = false; });
  stage.addEventListener("pointercancel", function () { dragging = false; });
  $("sunGroup").addEventListener("keydown", function (e) {
    var step = e.shiftKey ? 30 : 5;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { setMinutes(state.minutes + step, true); e.preventDefault(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setMinutes(state.minutes - step, true); e.preventDefault(); }
  });

  function manualPlace() {
    var lat = parseFloat($("latIn").value), lon = parseFloat($("lonIn").value);
    if (isNaN(lat) || isNaN(lon)) return;
    state.lat = clamp(lat, -89, 89); state.lon = clamp(lon, -180, 180);
    state.place = "Custom spot";
    render();
  }
  $("latIn").addEventListener("change", manualPlace);
  $("lonIn").addEventListener("change", manualPlace);
  $("dateIn").addEventListener("change", function () { state.live = false; render(); });
  $("todayBtn").addEventListener("click", function () {
    $("dateIn").value = isoDate(new Date()); state.live = true;
    var n = new Date(); state.minutes = n.getHours() * 60 + n.getMinutes();
    render();
  });
  $("objHeight").addEventListener("input", function (e) { state.objH = +e.target.value; render(); });

  $("geoBtn").addEventListener("click", function () {
    if (!navigator.geolocation) { toast("Geolocation is not available in this browser."); return; }
    $("geoBtn").textContent = "Locating…";
    navigator.geolocation.getCurrentPosition(function (pos) {
      state.lat = +pos.coords.latitude.toFixed(4);
      state.lon = +pos.coords.longitude.toFixed(4);
      state.place = "My location";
      $("latIn").value = state.lat; $("lonIn").value = state.lon;
      $("geoBtn").textContent = "◎ Use my location";
      $("geoNote").textContent = "Location received (±" + Math.round(pos.coords.accuracy) + " m) and used only in this tab — nothing was uploaded.";
      render(); toast("Observatory set to your location.");
    }, function () {
      $("geoBtn").textContent = "◎ Use my location";
      toast("Location permission denied — presets and manual coordinates still work.");
    }, { timeout: 10000 });
  });

  $("saveSpotBtn").addEventListener("click", function () {
    var name = state.place === "Custom spot" || state.place === "My location"
      ? "Spot " + state.lat.toFixed(2) + "°, " + state.lon.toFixed(2) + "°" : state.place;
    var dup = state.saved.some(function (s) { return Math.abs(s.lat - state.lat) < 0.001 && Math.abs(s.lon - state.lon) < 0.001; });
    if (dup) { toast("That spot is already saved."); return; }
    if (state.saved.length >= 12) { toast("Saved list is full (12). Delete one first."); return; }
    state.saved.push({ name: name, lat: state.lat, lon: state.lon });
    localStorage.setItem("sunpath-spots", JSON.stringify(state.saved));
    renderSaved(); toast("Saved " + name + " to your observatories.");
  });
  $("copyBtn").addEventListener("click", function () {
    var p = dateParts();
    var ev = dayEvents(state.lat, state.lon, p[0], p[1], p[2], tz());
    var text = "SunPath almanac — " + state.place + " (" + state.lat.toFixed(3) + "°, " + state.lon.toFixed(3) + "°) · " +
      p[2] + "/" + p[1] + "/" + p[0] + "\nSunrise " + fmtTime(ev.sunrise) + " · Golden till " + fmtTime(ev.goldenAMend) +
      " · Solar noon " + fmtTime(ev.noon) + " · Golden from " + fmtTime(ev.goldenPMstart) +
      " · Sunset " + fmtTime(ev.sunset) + " · Day length " + fmtDur(ev.dayLength);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Almanac copied."); },
        function () { toast("Copy blocked by the browser."); });
    } else toast("Clipboard is not available here.");
  });

  function isoDate(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function tickClock() {
    var n = new Date();
    $("clockTime").textContent = fmtTime(n.getHours() * 60 + n.getMinutes());
    $("clockDate").textContent = n.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    if (state.live && isToday()) {
      state.minutes = n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60;
      render();
    }
  }

  buildCompassDecor();
  $("dateIn").value = isoDate(new Date());
  var now = new Date();
  state.minutes = now.getHours() * 60 + now.getMinutes();
  render();
  tickClock();
  setInterval(tickClock, 30000);
})();
}
