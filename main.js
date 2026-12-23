const horizontalCanvas = document.querySelector(".wrap");
const wheelSpeed = 0.4;
const mobileQuery = window.matchMedia("(max-width: 768px)");
const isMobile = () => mobileQuery.matches;

horizontalCanvas.addEventListener(
  "wheel",
  (event) => {
    if (isMobile()) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    horizontalCanvas.scrollLeft += event.deltaY * unit * wheelSpeed;
  },
  { passive: false },
);

const homeLink = document.querySelector(".home-link");

const hero = document.querySelector(".hero");
const intro = document.querySelector(".intro");
const nav = document.querySelector(".section-index");
const identity = document.querySelector(".identity");
const logo = identity.querySelector("h1");
const floaters = [logo, ...nav.querySelectorAll("a")];
const mobileBar = 52;
const mobileInline = 20;
const barGap = 20;
const logoEndSize = 1.25;
const menuEndSize = 1;
const floatDuration = 0.45;
let floatFrom = [];
let floatTo = [];
let floatEnd = 1;
let workTop = 0;

const progressBar = document.querySelector(".read-progress");
const toggleButton = document.querySelector(".theme-toggle");
const work = document.getElementById("work");
const snapAt = 0.6;
const releaseAt = 0.45;
const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let barSnapped = false;
let barAnimation = null;

const clamp01 = (value) => Math.min(Math.max(value, 0), 1);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function resetFloat() {
  const body = document.body;
  body.classList.remove("is-floating", "is-stuck");
  floaters.forEach((element) => {
    element.style.transform = "";
    element.style.clipPath = "";
  });
}

function measureHero() {
  const root = document.documentElement.style;
  root.setProperty("--intro-height", `${intro.scrollHeight}px`);
  resetFloat();

  if (!isMobile()) {
    root.removeProperty("--hero-height");
    return;
  }

  document.body.classList.add("is-measuring");
  const heroHeight = hero.offsetHeight;
  floatFrom = floaters.map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left,
      y: rect.top + window.scrollY,
      width: rect.width,
      height: rect.height,
    };
  });
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const logoScale =
    (logoEndSize * rem) / Number.parseFloat(getComputedStyle(homeLink).fontSize);
  const menuScale =
    (menuEndSize * rem) / Number.parseFloat(getComputedStyle(floaters[1]).fontSize);

  let x = mobileInline;
  floatTo = floatFrom.map((from, index) => {
    const scale = index === 0 ? logoScale : menuScale;
    let glyphShift = 0;
    if (index === 0) {
      const style = getComputedStyle(logo);
      const trimTop = -Number.parseFloat(style.marginTop) || 0;
      const trimBottom = -Number.parseFloat(style.marginBottom) || 0;
      glyphShift = ((trimTop - trimBottom) / 2) * scale;
    }
    const to = {
      x,
      y: (mobileBar - from.height * scale) / 2 - glyphShift,
      scale,
    };
    x += from.width * scale + barGap;
    if (index === 0) root.setProperty("--bar-left", `${x}px`);
    return to;
  });

  workTop = work.getBoundingClientRect().top + window.scrollY;
  root.setProperty("--hero-height", `${heroHeight}px`);
  root.setProperty("--identity-height", `${identity.offsetHeight}px`);
  floatEnd = Math.max(heroHeight - mobileBar, 1);
  document.body.classList.remove("is-measuring");
  document.body.classList.add("is-floating");
}

function updateFloat() {
  const root = document.documentElement.style;
  const scrollY = window.scrollY;
  const total = clamp01(scrollY / floatEnd);
  const stuck = total >= 1;
  const lastIndex = floaters.length - 1;

  let barX = floatTo[0]?.x ?? mobileInline;
  floatTo.forEach((to, index) => {
    to.x = barX;
    barX += floaters[index].offsetWidth * to.scale + barGap;
  });

  floaters.forEach((element, index) => {
    if (stuck && index > 0) {
      element.style.transform = "";
      element.style.clipPath = "";
      return;
    }
    const start = (index * (1 - floatDuration)) / lastIndex;
    const eased = easeInOut(clamp01((total - start) / floatDuration));
    const from = floatFrom[index];
    const to = floatTo[index];
    const fromY = from.y - scrollY;
    const x = from.x + (to.x - from.x) * eased;
    const y = fromY + (to.y - fromY) * eased;
    const scale = 1 + (to.scale - 1) * eased;
    element.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    if (index > 0) {
      const limit = window.innerWidth - toggleButton.offsetWidth;
      const visible = (limit - x) / scale;
      const hidden = Math.max(element.offsetWidth - visible, 0);
      element.style.clipPath = hidden > 0 ? `inset(0 ${hidden}px 0 0)` : "";
    }
    if (index === 0) root.setProperty("--bar-opacity", eased);
  });

  document.body.classList.toggle("is-stuck", stuck);
  updateProgressBar(total, scrollY);
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  root.setProperty(
    "--read-progress",
    clamp01((scrollY - floatEnd) / Math.max(maxScroll - floatEnd, 1)),
  );
  root.setProperty("--intro-opacity", 1 - clamp01(total * 1.6));
}

function updateProgressBar(total, scrollY) {
  const height = progressBar.offsetHeight || 3;
  const bottom = window.innerHeight - height;
  const snappedTransform = `translateY(${bottom}px) scaleY(1)`;

  const pull = Math.min(total / snapAt, 1) ** 3;
  const lineY = workTop - scrollY;
  const freeY = lineY + (bottom - lineY) * pull;
  const freeScale = (1 + (height - 1) * pull) / height;
  const freeTransform = `translateY(${freeY}px) scaleY(${freeScale})`;

  const smooth = !reduceMotionQuery.matches;

  if (!barSnapped && total >= snapAt) {
    barSnapped = true;
    barAnimation?.cancel();
    if (smooth) {
      barAnimation = progressBar.animate(
        [
          { transform: freeTransform, easing: "cubic-bezier(0.6, 0, 1, 1)" },
          { transform: snappedTransform, offset: 0.5, easing: "ease-out" },
          { transform: `translateY(${bottom - 6}px) scaleY(1)`, offset: 0.75, easing: "ease-in" },
          { transform: snappedTransform },
        ],
        { duration: 420 },
      );
    }
  } else if (barSnapped && total < releaseAt) {
    barSnapped = false;
    barAnimation?.cancel();
    if (smooth) {
      barAnimation = progressBar.animate(
        [{ transform: snappedTransform }, { transform: freeTransform }],
        { duration: 280, easing: "ease-out" },
      );
    }
  }

  progressBar.style.transform = barSnapped ? snappedTransform : freeTransform;
}

document.querySelectorAll(".section-index a").forEach((link) => {
  const section = document.querySelector(link.hash);
  const count = section?.querySelectorAll(
    ":scope > .project, :scope > .skillrow, :scope > .experience-row",
  ).length;
  if (!count) return;
  const label = document.createElement("span");
  label.className = "nav-label";
  label.append(...link.childNodes);
  const chip = document.createElement("span");
  chip.className = "nav-count";
  chip.setAttribute("aria-hidden", "true");
  chip.textContent = count;
  label.append(chip);
  link.append(label);
});
let countsReady = false;

function updateNavCounts() {
  if (!countsReady) return;
  const atTop = isMobile()
    ? window.scrollY <= 8
    : horizontalCanvas.scrollLeft <= 8;
  document.body.classList.toggle("at-top", atTop);
}

function updateGnb() {
  updateNavCounts();
  if (isMobile()) {
    document.documentElement.style.setProperty("--gnb-progress", 0);
    document.body.classList.remove("is-away");
    updateFloat();
    return;
  }
  const gnbEdge = Number.parseFloat(
    getComputedStyle(horizontalCanvas).scrollPaddingLeft,
  );
  const distance = Math.max(hero.offsetWidth - gnbEdge, 1);
  const progress = Math.min(Math.max(horizontalCanvas.scrollLeft / distance, 0), 1);

  document.documentElement.style.setProperty("--gnb-progress", progress);
  document.body.classList.toggle("is-away", horizontalCanvas.scrollLeft > 8);
  updateNextHeading();
}

const nextSection = document.getElementById("next");

function updateNextHeading() {
  const maxScroll = horizontalCanvas.scrollWidth - horizontalCanvas.clientWidth;
  const appear = nextSection.offsetLeft - horizontalCanvas.clientWidth;
  const range = Math.max(maxScroll - appear, 1);
  const progress = Math.min(
    Math.max((horizontalCanvas.scrollLeft - appear) / range, 0),
    1,
  );

  document.documentElement.style.setProperty("--next-progress", progress);
}

measureHero();
document.fonts?.ready.then(() => {
  measureHero();
  updateGnb();
});
window.addEventListener("resize", () => {
  measureHero();
  updateGnb();
});

const navLinks = [...document.querySelectorAll(".section-index a")];
const navSections = navLinks.map((link) => document.querySelector(link.hash));

function updateCurrentMobile() {
  const bar = 52;
  const line = bar + window.innerHeight * 0.3;
  let currentIndex = -1;

  navSections.forEach((section, index) => {
    if (section && section.getBoundingClientRect().top <= line) {
      currentIndex = index;
    }
  });

  const atEnd =
    window.innerHeight + window.scrollY >=
    document.documentElement.scrollHeight - 2;
  if (atEnd) currentIndex = navSections.length - 1;

  return currentIndex;
}

function updateCurrent() {
  if (isMobile()) {
    markCurrent(updateCurrentMobile());
    return;
  }
  const line =
    Number.parseFloat(getComputedStyle(horizontalCanvas).scrollPaddingLeft) +
    horizontalCanvas.clientWidth * 0.3;
  let currentIndex = -1;

  navSections.forEach((section, index) => {
    if (section && section.getBoundingClientRect().left <= line) {
      currentIndex = index;
    }
  });

  const maxScroll = horizontalCanvas.scrollWidth - horizontalCanvas.clientWidth;
  if (horizontalCanvas.scrollLeft >= maxScroll - 2) {
    currentIndex = navSections.length - 1;
  }

  markCurrent(currentIndex);
}

let lastCurrentIndex = -2;

function markCurrent(currentIndex) {
  navLinks.forEach((link, index) => {
    const isCurrent = index === currentIndex;
    link.classList.toggle("is-current", isCurrent);
    if (isCurrent) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });

  if (isMobile() && currentIndex !== lastCurrentIndex && currentIndex >= 0) {
    const link = navLinks[currentIndex];
    const nav = link.parentElement;
    nav.scrollTo({
      left: link.offsetLeft - nav.clientWidth / 2 + link.offsetWidth / 2,
      behavior: "smooth",
    });
  }
  lastCurrentIndex = currentIndex;
}

horizontalCanvas.addEventListener("scroll", updateGnb, { passive: true });
horizontalCanvas.addEventListener("scroll", updateCurrent, { passive: true });
window.addEventListener("scroll", updateGnb, { passive: true });
window.addEventListener("scroll", updateCurrent, { passive: true });
mobileQuery.addEventListener("change", () => {
  measureHero();
  updateGnb();
  updateCurrent();
});
updateGnb();
updateCurrent();
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    countsReady = true;
    updateNavCounts();
  }),
);

homeLink.addEventListener("click", (event) => {
  event.preventDefault();
  if (isMobile()) window.scrollTo({ top: 0, behavior: "smooth" });
  else horizontalCanvas.scrollTo({ left: 0, behavior: "smooth" });
});

document.querySelectorAll(".section-index a").forEach((link) => {
  link.addEventListener("click", (event) => {
    const target = document.querySelector(link.hash);
    if (!target) return;

    event.preventDefault();
    target.scrollIntoView(
      isMobile()
        ? { behavior: "smooth", block: "start" }
        : { behavior: "smooth", block: "nearest", inline: "start" },
    );
  });
});

const themeToggle = document.querySelector(".theme-toggle");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

function currentTheme() {
  return (
    document.documentElement.dataset.theme ??
    (prefersDark.matches ? "dark" : "light")
  );
}

function renderThemeToggle() {
  const isDark = currentTheme() === "dark";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "라이트 모드로 전환" : "다크 모드로 전환",
  );
}

themeToggle.addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("theme", next);
  renderThemeToggle();
});
prefersDark.addEventListener("change", renderThemeToggle);
renderThemeToggle();

function hintThemeToggle() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setTimeout(() => {
    themeToggle.classList.add("is-hinting");
    setTimeout(() => themeToggle.classList.remove("is-hinting"), 600);
  }, 800);
}
if (document.readyState === "complete") hintThemeToggle();
else window.addEventListener("load", hintThemeToggle, { once: true });
