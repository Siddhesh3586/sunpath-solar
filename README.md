# SunPath — Solar Almanac & Shadow Compass

**Live:** https://siddhesh3586.github.io/sunpath-solar/

A solar almanac for your exact spot. Drag the sun along its arc (or slide
the time), and SunPath reads the light: sunrise, golden hour, solar noon,
sunset, blue hour, altitude and azimuth — all computed locally with the
NOAA solar approximation. No API, no login, location never uploaded.

## Features

- **Drag-the-sun arc** — pointer, slider and keyboard (←/→ on the sun) scrub
  the whole day; event beads mark sunrise / golden ends / noon / golden
  starts / sunset. Live mode follows your clock.
- **Location** — 8 Indian city presets, manual latitude/longitude, or
  optional browser geolocation (used only in the tab).
- **Almanac ledger** — blue hour, civil dawn, sunrise, golden windows, solar
  noon, sunset, dusk, day length, plus a midnight-to-midnight light bar.
- **Shadow compass** — sun direction vs shadow direction on a brass compass,
  with shadow length for any object height (height ÷ tan altitude).
- **Photo-light planner** — 0–10 light score for the selected moment,
  golden/blue windows, one-tap jumps to golden morning/evening/noon.
- **Year in daylight** — mid-month day-length chart and both solstices for
  your latitude. Polar day/night handled honestly.
- **Saved observatories** — up to 12 spots in localStorage with today's
  sunrise/sunset; copy a text almanac to share.

## Tech

Vanilla HTML/CSS/JS, mobile-first, GSAP + ScrollTrigger enhancement layer
(no-op without CDN / with reduced motion). Solar maths unit-tested in Node
(Panvel 26 Dec: sunrise 7:08 AM, sunset 6:07 PM IST; London 21 Jun day
length 16h 38m; Tromsø polar day/night correct).

Project #71 of Siddhesh Mahadik's 100 live projects.
