/* =========================================================
   Kannan Shipping — interactions & scroll motion
   Stack: Lenis (smooth scroll) + GSAP ScrollTrigger
   ========================================================= */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var animate = hasGsap && !reduceMotion;
  var lenis = null;

  // Always start at the top so the hero intro plays (unless linking to an #anchor).
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  if (!location.hash) window.scrollTo(0, 0);

  // If the animation libraries failed to load, show everything immediately.
  if (!animate) root.classList.remove("js");

  /* ---------- Smooth scroll ---------- */
  if (animate) {
    gsap.registerPlugin(ScrollTrigger);
    if (window.Lenis) {
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    }
  }

  function scrollToTop() {
    if (lenis) lenis.scrollTo(0, { duration: 1.4 });
    else window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }
  document.querySelectorAll("[data-top]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); scrollToTop(); });
  });

  /* ---------- Nav: solid after 80px, hide on scroll down ---------- */
  var nav = document.querySelector(".nav");
  var lastY = 0;
  function onScroll(y) {
    if (!nav) return;
    nav.classList.toggle("is-scrolled", y > 80);
    if (!root.classList.contains("menu-open")) {
      nav.classList.toggle("is-hidden", y > lastY && y > 400);
    }
    lastY = y;
  }
  if (lenis) lenis.on("scroll", function (e) { onScroll(e.scroll); });
  else window.addEventListener("scroll", function () { onScroll(window.scrollY); }, { passive: true });
  onScroll(window.scrollY);

  /* ---------- Mobile menu ---------- */
  var toggle = document.querySelector(".nav-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = root.classList.toggle("menu-open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      nav.classList.remove("is-hidden");
      if (lenis) { open ? lenis.stop() : lenis.start(); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.classList.contains("menu-open")) toggle.click();
    });
  }

  /* ---------- Page transitions ---------- */
  var wipe = document.querySelector(".page-wipe");
  var store = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  };

  var arrivedViaWipe = !!store.get("ks-wipe");
  if (animate && wipe) {
    // Reset the CSS translateY(100%) so GSAP only drives yPercent.
    gsap.set(wipe, { y: 0, yPercent: arrivedViaWipe ? 0 : 100 });
    if (arrivedViaWipe) {
      store.del("ks-wipe");
      gsap.to(wipe, { yPercent: -100, duration: 0.8, ease: "power3.inOut", delay: 0.05 });
      // Safety net: never leave the panel covering the page.
      setTimeout(function () { gsap.set(wipe, { yPercent: -100 }); }, 2000);
    }
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) gsap.set(wipe, { y: 0, yPercent: 100 });
    });
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || a.target === "_blank" || a.hasAttribute("download")) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !/\.html$|\/$/.test(url.pathname)) return;
      if (url.pathname === location.pathname && url.hash) return;
      e.preventDefault();
      store.set("ks-wipe", "1");
      gsap.fromTo(wipe, { y: 0, yPercent: 100 }, {
        yPercent: 0, duration: 0.55, ease: "power3.inOut",
        onComplete: function () { location.href = url.href; }
      });
    });
  }

  /* ---------- Contact form → sent straight to admin@ via FormSubmit ---------- */
  var form = document.querySelector("[data-quote-form]");
  if (form) {
    var status = form.querySelector(".form-status");
    var button = form.querySelector("button[type=submit]");
    var setStatus = function (text, kind) {
      if (!status) return;
      status.textContent = text;
      status.className = "form-status" + (kind ? " is-" + kind : "");
    };
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var d = new FormData(form);
      if (d.get("_honey")) return; // spam bot filled the hidden field
      var payload = {
        "Name": d.get("name"),
        "Company": d.get("company"),
        "Phone": d.get("phone"),
        "Email": d.get("email"),
        "Service": d.get("service"),
        "Shipment details": d.get("message") || "-",
        "_subject": "New quote request — " + d.get("company") + " (" + d.get("service") + ")",
        "_replyto": d.get("email"),
        "_template": "table",
        "_captcha": "false"
      };
      button.disabled = true;
      setStatus("Sending your request…", "");
      fetch(form.getAttribute("data-endpoint"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || String(res.j.success) !== "true") throw new Error(res.j.message || "Send failed");
          form.reset();
          setStatus("Thank you! Your quote request has been sent — our team will get back to you shortly.", "ok");
        })
        .catch(function () {
          setStatus("Sorry, it couldn’t be sent right now. Please email admin@kannanshipping.com or call +91 461 4801456.", "error");
        })
        .then(function () { button.disabled = false; });
    });
  }

  /* ---------- Lightbox for magazine pages ---------- */
  var box = document.querySelector(".lightbox");
  if (box && typeof box.showModal === "function") {
    var boxImg = box.querySelector("img");
    document.querySelectorAll("[data-lightbox]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var img = a.querySelector("img");
        boxImg.src = a.getAttribute("href");
        boxImg.alt = img ? img.alt : "";
        box.showModal();
        if (lenis) lenis.stop();
      });
    });
    var closeBox = function () { box.close(); };
    box.querySelector(".lightbox-close").addEventListener("click", closeBox);
    box.addEventListener("click", function (e) { if (e.target === box) closeBox(); });
    box.addEventListener("close", function () { if (lenis) lenis.start(); });
  }

  /* ---------- Background videos ----------
     Load only when near the viewport, pick the mobile file on small screens,
     pause when off-screen. Reduced-motion visitors keep the still poster. */
  if (!reduceMotion && "IntersectionObserver" in window) {
    var small = window.matchMedia("(max-width: 760px)").matches;
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var v = en.target;
        if (en.isIntersecting) {
          if (!v.getAttribute("src")) {
            v.src = (small && v.dataset.srcMobile) ? v.dataset.srcMobile : v.dataset.src;
          }
          var p = v.play();
          if (p && p.catch) p.catch(function () {});
        } else if (v.getAttribute("src")) {
          v.pause();
        }
      });
    }, { rootMargin: "300px 0px" });
    document.querySelectorAll("video[data-src]").forEach(function (v) {
      v.muted = true;
      vio.observe(v);
    });
  }

  /* ---------- Client marquee (works with or without GSAP) ---------- */
  var track = document.querySelector(".marquee-track");

  if (!animate) {
    if (!reduceMotion) {
      document.querySelectorAll(".marquee-track, .text-band-track").forEach(function (t) {
        t.animate([{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }],
          { duration: t.classList.contains("text-band-track") ? 30000 : 45000, iterations: Infinity });
      });
    }
    return;
  }

  /* =========================================================
     Everything below runs only with GSAP + motion allowed
     ========================================================= */

  // Intro loader (first page of a visit only)
  var loaderOn = root.classList.contains("show-loader");
  if (loaderOn) {
    var loader = document.querySelector(".loader");
    var countEl = loader.querySelector(".loader-count span");
    var cnt = { v: 0 };
    if (lenis) lenis.stop();
    gsap.timeline({
      onComplete: function () {
        root.classList.remove("show-loader");
        if (lenis) lenis.start();
        ScrollTrigger.refresh();
      }
    })
      .to(cnt, { v: 100, duration: 1.5, ease: "power2.inOut", onUpdate: function () { countEl.textContent = Math.round(cnt.v); } }, 0)
      .to(loader.querySelector(".loader-bar i"), { scaleX: 1, duration: 1.5, ease: "power2.inOut" }, 0)
      .to(loader.querySelectorAll(".loader-top, .loader-bottom"), { y: -40, opacity: 0, duration: 0.5, ease: "power3.in", stagger: 0.05 }, 1.6)
      .to(loader, { yPercent: -100, duration: 0.9, ease: "power4.inOut" }, 1.85);
  }

  // Split headings into words for the rise-in effect.
  function splitWords(el) {
    var nodes = Array.prototype.slice.call(el.childNodes);
    el.textContent = "";
    nodes.forEach(function (node) {
      if (node.nodeType === 3) {
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(" ")); return; }
          var w = document.createElement("span"); w.className = "split-word";
          var i = document.createElement("span"); i.textContent = part;
          w.appendChild(i); el.appendChild(w);
        });
      } else {
        el.appendChild(node);
      }
    });
    return el.querySelectorAll(".split-word > span");
  }

  // Hero (home) — load-in + scroll-out
  var hero = document.querySelector(".hero, .page-hero");
  if (hero) {
    var media = hero.querySelector(".hero-media");
    var lines = hero.querySelectorAll(".line > span");
    var fades = hero.querySelectorAll("[data-hero-fade]");
    var intro = gsap.timeline({ delay: loaderOn ? 2.25 : arrivedViaWipe ? 0.6 : 0.15 });
    if (media) intro.fromTo(media, { scale: 1.18 }, { scale: 1.08, duration: 2.2, ease: "power3.out" }, 0);
    if (lines.length) intro.from(lines, { yPercent: 110, duration: 1.2, ease: "power4.out", stagger: 0.09 }, 0.15);
    if (fades.length) intro.from(fades, { y: 30, opacity: 0, duration: 1, ease: "power3.out", stagger: 0.1 }, 0.5);

    if (media) {
      gsap.to(media, {
        yPercent: 16, ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
      });
    }
    var content = hero.querySelector(".hero-content, .container");
    if (content) {
      gsap.to(content, {
        y: -90, opacity: 0.15, ease: "none",
        scrollTrigger: { trigger: hero, start: "35% top", end: "bottom top", scrub: true }
      });
    }
    var shade = hero.querySelector(".hero-shade");
    if (shade) {
      gsap.to(shade, {
        opacity: 0.55, ease: "none",
        scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true }
      });
    }
  }

  // Section headings — words rise in
  document.querySelectorAll("[data-split]").forEach(function (el) {
    var words = splitWords(el);
    gsap.from(words, {
      yPercent: 110, duration: 1.1, ease: "power4.out", stagger: 0.035,
      scrollTrigger: { trigger: el, start: "top 86%", once: true }
    });
  });

  // Fade-up reveals, batched so neighbours stagger
  ScrollTrigger.batch("[data-reveal]", {
    start: "top 90%",
    once: true,
    onEnter: function (els) {
      gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: "power3.out", stagger: 0.1, overwrite: true });
    }
  });

  // Image cards — clip reveal
  gsap.utils.toArray("[data-reveal-img]").forEach(function (el) {
    gsap.to(el, {
      clipPath: "inset(0% 0 0 0)", duration: 1.5, ease: "power4.inOut",
      scrollTrigger: { trigger: el, start: "top 88%", once: true }
    });
  });

  // Inner image parallax (image is 115% tall inside its card)
  gsap.utils.toArray("[data-parallax]").forEach(function (img) {
    var amt = parseFloat(img.getAttribute("data-parallax")) || 8;
    gsap.fromTo(img, { yPercent: -amt }, {
      yPercent: amt, ease: "none",
      scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true }
    });
  });

  // Full-bleed section backgrounds move slower than the page
  gsap.utils.toArray("[data-parallax-bg]").forEach(function (bg) {
    gsap.fromTo(bg, { yPercent: -9 }, {
      yPercent: 9, ease: "none",
      scrollTrigger: { trigger: bg.parentElement, start: "top bottom", end: "bottom top", scrub: true }
    });
  });

  // Floating elements move faster than the page
  gsap.utils.toArray("[data-float]").forEach(function (el) {
    var px = parseFloat(el.getAttribute("data-float")) || 80;
    gsap.fromTo(el, { y: px }, {
      y: -px, ease: "none",
      scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true }
    });
  });

  // Count-up numbers
  gsap.utils.toArray("[data-count]").forEach(function (el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var prefix = el.getAttribute("data-prefix") || "";
    var suffix = el.getAttribute("data-suffix") || "";
    var obj = { v: 0 };
    var fmt = function (n) { return prefix + Math.round(n).toLocaleString("en-US") + suffix; };
    el.textContent = fmt(0);
    gsap.to(obj, {
      v: target, duration: 2.2, ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 90%", once: true },
      onUpdate: function () { el.textContent = fmt(obj.v); }
    });
  });

  // Client marquee — speeds up with scroll velocity, pauses on hover
  if (track) {
    var loop = gsap.to(track, { xPercent: -50, duration: 45, ease: "none", repeat: -1 });
    var boost = { v: 1 };
    ScrollTrigger.create({
      trigger: track, start: "top bottom", end: "bottom top",
      onUpdate: function (self) {
        var v = 1 + Math.min(Math.abs(self.getVelocity()) / 400, 5);
        gsap.to(boost, {
          v: v, duration: 0.2, overwrite: true,
          onUpdate: function () { loop.timeScale(boost.v); },
          onComplete: function () {
            gsap.to(boost, { v: 1, duration: 1.2, ease: "power2.out", onUpdate: function () { loop.timeScale(boost.v); } });
          }
        });
      }
    });
    track.addEventListener("mouseenter", function () { gsap.to(loop, { timeScale: 0, duration: 0.6 }); });
    track.addEventListener("mouseleave", function () { gsap.to(loop, { timeScale: 1, duration: 0.6 }); });
  }

  // Magnetic buttons (mouse/trackpad only)
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll(".btn").forEach(function (btn) {
      btn.addEventListener("pointermove", function (e) {
        var r = btn.getBoundingClientRect();
        gsap.to(btn, { x: (e.clientX - r.left - r.width / 2) * 0.22, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: "power3.out" });
      });
      btn.addEventListener("pointerleave", function () {
        gsap.to(btn, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.4)" });
      });
    });
  }

  /* ---------- Showcase: video window grows to full screen while pinned ---------- */
  var showcase = document.querySelector(".showcase");
  if (showcase) {
    var frame = showcase.querySelector(".showcase-frame");
    var copy = showcase.querySelector(".showcase-copy");
    var narrow = window.innerWidth < 760;
    gsap.set(frame, { "--inset-y": narrow ? "14%" : "16%", "--inset-x": narrow ? "6%" : "24%", "--inset-r": "32px" });
    var stl = gsap.timeline({
      scrollTrigger: { trigger: showcase, start: "top top", end: "+=110%", scrub: 0.6, pin: true, anticipatePin: 1 }
    });
    stl.to(frame, { "--inset-y": "0%", "--inset-x": "0%", "--inset-r": "0px", ease: "power2.inOut", duration: 1 }, 0)
       .from(copy.children, { y: 60, opacity: 0, stagger: 0.12, ease: "power3.out", duration: 0.6 }, 0.35);
  }

  /* ---------- Scroll progress bar ---------- */
  var bar = document.createElement("div");
  bar.className = "scroll-progress";
  document.body.appendChild(bar);
  gsap.to(bar, {
    scaleX: 1, ease: "none",
    scrollTrigger: { trigger: document.documentElement, start: "top top", end: "bottom bottom", scrub: 0.3 }
  });

  /* ---------- Big text band: drifts, speeds up and reverses with scroll ---------- */
  gsap.utils.toArray(".text-band-track").forEach(function (t) {
    var band = gsap.to(t, { xPercent: -50, duration: 30, ease: "none", repeat: -1 });
    var dir = 1;
    ScrollTrigger.create({
      trigger: t.parentElement, start: "top bottom", end: "bottom top",
      onUpdate: function (self) {
        dir = self.direction;
        var speed = 1 + Math.min(Math.abs(self.getVelocity()) / 250, 6);
        gsap.to(band, {
          timeScale: speed * dir, duration: 0.2, overwrite: true,
          onComplete: function () { gsap.to(band, { timeScale: dir, duration: 1.2, ease: "power2.out" }); }
        });
      }
    });
  });

  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  if (finePointer) {
    /* ---------- Sliding nav highlight ---------- */
    var links = document.querySelector(".nav-links");
    if (links) {
      var blob = document.createElement("span");
      blob.className = "nav-blob";
      links.appendChild(blob);
      links.classList.add("has-blob");
      var current = links.querySelector('[aria-current="page"]');
      var moveBlob = function (a) {
        if (!a) { blob.style.opacity = "0"; return; }
        blob.style.width = a.offsetWidth + "px";
        blob.style.transform = "translateX(" + a.offsetLeft + "px)";
        blob.style.opacity = "1";
        links.querySelectorAll("a").forEach(function (l) { l.classList.toggle("is-hot", l === a); });
      };
      links.querySelectorAll("a").forEach(function (a) {
        a.addEventListener("mouseenter", function () { moveBlob(a); });
      });
      links.addEventListener("mouseleave", function () { moveBlob(current); });
      document.fonts && document.fonts.ready.then(function () { moveBlob(current); });
      moveBlob(current);
    }

    /* ---------- Hero follows the mouse ---------- */
    var heroEl = document.querySelector(".hero, .page-hero");
    if (heroEl) {
      var hm = heroEl.querySelector(".hero-media");
      var ht = heroEl.querySelector("h1");
      var mx = hm && gsap.quickTo(hm, "x", { duration: 1.2, ease: "power3.out" });
      var my = hm && gsap.quickTo(hm, "y", { duration: 1.2, ease: "power3.out" });
      var tx = ht && gsap.quickTo(ht, "x", { duration: 1.4, ease: "power3.out" });
      var ty = ht && gsap.quickTo(ht, "y", { duration: 1.4, ease: "power3.out" });
      heroEl.addEventListener("pointermove", function (e) {
        var r = heroEl.getBoundingClientRect();
        var nx = (e.clientX - r.left) / r.width - 0.5;
        var ny = (e.clientY - r.top) / r.height - 0.5;
        if (mx) { mx(nx * -36); my(ny * -24); }
        if (tx) { tx(nx * 14); ty(ny * 10); }
      });
      heroEl.addEventListener("pointerleave", function () {
        if (mx) { mx(0); my(0); }
        if (tx) { tx(0); ty(0); }
      });
    }

    /* ---------- 3D tilt + spotlight on cards ---------- */
    document.querySelectorAll(".stat-card, .cap-card, .branch-card, .p-card, .q-card, .product-card, .highlight").forEach(function (card) {
      card.setAttribute("data-tilt", "");
      var rx = gsap.quickTo(card, "rotationX", { duration: 0.6, ease: "power3.out" });
      var ry = gsap.quickTo(card, "rotationY", { duration: 0.6, ease: "power3.out" });
      gsap.set(card, { transformPerspective: 900 });
      card.addEventListener("pointermove", function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width;
        var py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", px * 100 + "%");
        card.style.setProperty("--my", py * 100 + "%");
        rx((0.5 - py) * 4);
        ry((px - 0.5) * 5);
      });
      card.addEventListener("pointerleave", function () { rx(0); ry(0); });
    });

  }

  window.addEventListener("load", function () { ScrollTrigger.refresh(); });
})();
