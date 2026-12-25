/* SunPath GSAP layer — almanac plate personality.
   Plates settle like pages laid on an observatory table (slight rotation
   from alternating corners), the masthead sun rises once, ledger rows
   rule themselves in. No-op if GSAP CDN fails or reduced motion is
   preferred; content is never hidden by CSS waiting for animation. */
(function () {
  "use strict";
  if (!window.gsap) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var gsap = window.gsap;
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);

  gsap.from(".mast-mark", {
    y: 26, rotation: -6, opacity: 0, duration: 0.9, ease: "back.out(1.6)",
    clearProps: "transform,opacity"
  });
  gsap.from(".mast-rule i", {
    scaleX: 0, transformOrigin: "0 50%", duration: 0.7,
    ease: "power3.out", stagger: 0.045, clearProps: "transform"
  });
  gsap.utils.toArray(".plate").forEach(function (el, i) {
    gsap.from(el, {
      y: 34, rotation: i % 2 ? 0.7 : -0.7, opacity: 0, duration: 0.75,
      ease: "power3.out", clearProps: "transform,opacity",
      scrollTrigger: window.ScrollTrigger ? { trigger: el, start: "top 94%" } : undefined
    });
  });
  if (window.ScrollTrigger) {
    gsap.from(".ledger-row", {
      x: -18, opacity: 0, duration: 0.45, ease: "power2.out", stagger: 0.05,
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: ".ledger", start: "top 92%" }
    });
    gsap.from(".yr-col i", {
      scaleY: 0, transformOrigin: "50% 100%", duration: 0.8,
      ease: "back.out(1.4)", stagger: 0.05, clearProps: "transform",
      scrollTrigger: { trigger: ".year-chart", start: "top 94%" }
    });
  }
})();
