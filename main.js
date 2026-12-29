const horizontalCanvas = document.querySelector(".wrap");
const wheelSpeed = 0.3;
const mobileQuery = window.matchMedia("(max-width: 768px)");
const isMobile = () => mobileQuery.matches;

const flowScrollers = [
  ...document.querySelectorAll("#work > .folder-experience, #work > .project, .section-body"),
];

const edgeFade = 40;

function updateEdgeFade(el) {
  el.style.setProperty("--fade-top", `${el.scrollTop > 1 ? edgeFade : 0}px`);
}

flowScrollers.forEach((el) => {
  el.addEventListener("scroll", () => updateEdgeFade(el), { passive: true });
});
window.addEventListener("resize", () => flowScrollers.forEach(updateEdgeFade));
if (document.readyState === "complete") flowScrollers.forEach(updateEdgeFade);
else
  window.addEventListener("load", () => flowScrollers.forEach(updateEdgeFade), {
    once: true,
  });

function gnbDistance() {
  const gnbEdge = parseFloat(
    getComputedStyle(horizontalCanvas).scrollPaddingLeft,
  );
  return Math.max(hero.offsetWidth - gnbEdge, 1);
}

function flowAnchor() {
  const gnbEdge =
    parseFloat(getComputedStyle(horizontalCanvas).scrollPaddingLeft) + 1;
  const inline =
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--section-inline",
      ),
    ) || 0;
  return horizontalCanvas.getBoundingClientRect().left + gnbEdge + inline;
}

function startOf(el) {
  return (
    el.getBoundingClientRect().left +
    parseFloat(getComputedStyle(el).paddingLeft)
  );
}

function roomBelow(el) {
  return el.scrollHeight - el.clientHeight - el.scrollTop;
}

const cornerSize = 80;
const verticalSpeed = 0.5;
const startPause = 60;
const endPause = 80;
let flowProgress = 0;
let flowApplied = null;

function buildFlow() {
  const now = horizontalCanvas.scrollLeft;
  const maxLeft = horizontalCanvas.scrollWidth - horizontalCanvas.clientWidth;
  const anchor = flowAnchor();
  let floor = 0;
  const stops = flowScrollers.map((el, i) => {
    const raw = i === 0 ? gnbDistance() : now + startOf(el) - anchor;
    const at = Math.min(Math.max(raw, floor), maxLeft);
    floor = at;
    return { el, at, depth: Math.max(el.scrollHeight - el.clientHeight, 0) };
  });
  let total = 0;
  stops.forEach((stop, i) => {
    const nextAt = i + 1 < stops.length ? stops[i + 1].at : maxLeft;
    stop.corner = Math.max(
      Math.min(cornerSize, stop.depth, nextAt - stop.at),
      0,
    );
    stop.from = i === 0 ? 0 : stops[i - 1].at + stops[i - 1].corner;
    total +=
      stop.at -
      stop.from +
      pauseOf(stop) +
      (stop.depth - stop.corner) / verticalSpeed +
      landLength(stop) +
      endPauseOf(stop) +
      liftLength(stop);
  });
  const lastEnd = stops.length ? stops.at(-1).at + stops.at(-1).corner : 0;
  total += Math.max(maxLeft - lastEnd, 0);
  return { stops, maxLeft, lastEnd, total };
}

function pauseOf(stop) {
  return stop.depth > 0 ? startPause : 0;
}

function endPauseOf(stop) {
  return stop.depth > 0 ? endPause : 0;
}

function landLength(stop) {
  return (stop.corner * Math.PI) / 2 / verticalSpeed;
}

function liftLength(stop) {
  return (stop.corner * Math.PI) / 2;
}

function flowPosition(flow, progress) {
  let rest = Math.max(progress, 0);
  let left = 0;
  const tops = flow.stops.map(() => 0);
  let done = false;
  flow.stops.forEach((stop, i) => {
    if (done) return;
    const run = stop.at - stop.from;
    if (rest <= run) {
      left = stop.from + rest;
      done = true;
      return;
    }
    rest -= run;
    left = stop.at;
    if (rest <= pauseOf(stop)) {
      done = true;
      return;
    }
    rest -= pauseOf(stop);
    const straight = stop.depth - stop.corner;
    if (rest <= straight / verticalSpeed) {
      tops[i] = rest * verticalSpeed;
      done = true;
      return;
    }
    rest -= straight / verticalSpeed;
    const land = landLength(stop);
    if (rest <= land) {
      tops[i] =
        straight + stop.corner * Math.sin((rest / land) * (Math.PI / 2));
      done = true;
      return;
    }
    rest -= land;
    tops[i] = stop.depth;
    if (rest <= endPauseOf(stop)) {
      done = true;
      return;
    }
    rest -= endPauseOf(stop);
    const lift = liftLength(stop);
    if (rest <= lift) {
      left =
        stop.at + stop.corner * (1 - Math.cos((rest / lift) * (Math.PI / 2)));
      done = true;
      return;
    }
    rest -= lift;
    left = stop.at + stop.corner;
  });
  if (!done) left = Math.min(flow.lastEnd + rest, flow.maxLeft);
  return { left, tops };
}

function flowDistance(a, b) {
  return a.tops.reduce(
    (sum, top, i) => sum + Math.abs(top - b.tops[i]),
    Math.abs(a.left - b.left),
  );
}

function currentFlow() {
  return {
    left: horizontalCanvas.scrollLeft,
    tops: flowScrollers.map((el) => el.scrollTop),
  };
}

function nearestProgress(flow, current) {
  let best = 0;
  let bestGap = Infinity;
  for (let p = 0; p <= flow.total; p += 4) {
    const gap = flowDistance(flowPosition(flow, p), current);
    if (gap < bestGap) {
      bestGap = gap;
      best = p;
    }
  }
  return best;
}

horizontalCanvas.addEventListener(
  "wheel",
  (event) => {
    if (isMobile()) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const flow = buildFlow();
    const current = currentFlow();
    if (!flowApplied || flowDistance(flowApplied, current) > 2) {
      flowProgress = nearestProgress(flow, current);
    }
    flowProgress = Math.min(
      Math.max(flowProgress + event.deltaY * unit * wheelSpeed, 0),
      flow.total,
    );
    const next = flowPosition(flow, flowProgress);
    horizontalCanvas.scrollLeft = next.left;
    flowScrollers.forEach((el, i) => {
      el.scrollTop = next.tops[i];
    });
    flowApplied = currentFlow();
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
  const rem = Number.parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  const logoScale =
    (logoEndSize * rem) /
    Number.parseFloat(getComputedStyle(homeLink).fontSize);
  const menuScale =
    (menuEndSize * rem) /
    Number.parseFloat(getComputedStyle(floaters[1]).fontSize);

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
          {
            transform: `translateY(${bottom - 6}px) scaleY(1)`,
            offset: 0.75,
            easing: "ease-in",
          },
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
    ":scope > .project, :scope > .section-body > .skillrow, :scope > .section-body > .experience-row",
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
  const progress = Math.min(
    Math.max(horizontalCanvas.scrollLeft / distance, 0),
    1,
  );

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

const folderSheet = document.querySelector(".folder-sheet");
const sheetBody = folderSheet?.querySelector(".folder-sheet-body");
const sheetFoot = folderSheet?.querySelector(".folder-sheet-foot");
let sheetReturn = null;

function openSheet(id) {
  const article = document.getElementById(id);
  if (!article || !folderSheet) return false;
  const copy = article.cloneNode(true);
  copy.removeAttribute("id");
  copy.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  // In the modal, the period line sits in a footer pinned below the scrolling content.
  copy.querySelectorAll("details").forEach((details) => (details.open = false));
  const note = copy.querySelector(".project-note");
  sheetFoot.replaceChildren(...(note ? [note] : []));
  sheetFoot.hidden = !note;
  sheetBody.replaceChildren(copy);
  sheetReturn = document.activeElement;
  folderSheet.hidden = false;
  // Only a visible box can scroll, so reset the scroll after showing it.
  sheetBody.scrollTop = 0;
  document.documentElement.classList.add("is-sheet-open");
  requestAnimationFrame(() => folderSheet.classList.add("is-open"));
  // Focus the dialog itself: focusing the close button would draw its focus ring even after a mouse click.
  folderSheet.querySelector(".folder-sheet-panel").focus({ preventScroll: true });
  return true;
}

function closeSheet() {
  if (!folderSheet || folderSheet.hidden) return;
  folderSheet.classList.remove("is-open");
  document.documentElement.classList.remove("is-sheet-open");
  window.resinFolders?.close();
  // The modal has no exit animation, so it goes away at once.
  folderSheet.hidden = true;
  sheetBody.replaceChildren();
  sheetFoot.replaceChildren();
  sheetReturn?.focus?.({ preventScroll: true });
}

// Clicking a folder brings it to the middle of the screen, beside the side menu on desktop and
// under the top bar on mobile. A scripted scroll of a fixed length, so it ends before the modal
// opens: the modal locks the page's scroll, which would cut a longer browser scroll short.
const centerMs = 600;
let centerFrame = 0;
function centerOn(element) {
  cancelAnimationFrame(centerFrame);
  const rect = element.getBoundingClientRect();
  let from, to, max, set;
  if (isMobile()) {
    from = window.scrollY;
    const view = window.innerHeight - mobileBar;
    to = from + rect.top + rect.height / 2 - (mobileBar + view / 2);
    // Never stop while the name and menu are still moving into the top bar.
    to = Math.max(to, floatEnd);
    max = document.documentElement.scrollHeight - window.innerHeight;
    set = (value) => window.scrollTo({ top: value, behavior: "instant" });
  } else {
    from = horizontalCanvas.scrollLeft;
    const menu =
      Number.parseFloat(getComputedStyle(horizontalCanvas).scrollPaddingLeft) || 0;
    to =
      from + rect.left + rect.width / 2 - (menu + (window.innerWidth - menu) / 2);
    max = horizontalCanvas.scrollWidth - horizontalCanvas.clientWidth;
    set = (value) => {
      horizontalCanvas.scrollLeft = value;
    };
  }
  to = Math.min(Math.max(to, 0), max);
  if (Math.abs(to - from) < 1) return;
  if (reduceMotionQuery.matches) {
    set(to);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min((now - start) / centerMs, 1);
    set(from + (to - from) * easeInOut(t));
    if (t < 1) centerFrame = requestAnimationFrame(step);
  };
  centerFrame = requestAnimationFrame(step);
}
window.addEventListener("resinfolders:center", (event) => {
  event.preventDefault();
  centerOn(event.detail.element);
});
window.addEventListener("resinfolders:open", (event) => {
  if (openSheet(event.detail.id)) event.preventDefault();
});
folderSheet?.addEventListener("click", (event) => {
  if (event.target.closest("[data-sheet-close]")) closeSheet();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeSheet();
});

// View mode: stacked like records ("dig") or laid out side by side ("grid").
const folderViewButtons = document.querySelectorAll(".folder-view");
folderViewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (!window.resinFolders) return;
    window.resinFolders.setView(button.dataset.view);
    folderViewButtons.forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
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

// Hover fills sweep in from the side the mouse came from, and back out the side it leaves by.
function setFillSideOf(element, clientX) {
  const rect = element.getBoundingClientRect();
  const side = clientX < rect.left + rect.width / 2 ? "left" : "right";
  element.style.setProperty("--fill-from", side);
}
function setFillSide(event) {
  setFillSideOf(event.currentTarget, event.clientX);
}
document.querySelectorAll(".stack-list .chip").forEach((chip) => {
  chip.addEventListener("mouseenter", setFillSide);
  chip.addEventListener("mouseleave", setFillSide);
});
// The modal's link buttons are copied in fresh each time it opens, so one listener on the body handles them.
for (const type of ["mouseover", "mouseout"]) {
  sheetBody?.addEventListener(type, (event) => {
    const link = event.target.closest(".project-link");
    if (link && !link.contains(event.relatedTarget)) setFillSideOf(link, event.clientX);
  });
}
