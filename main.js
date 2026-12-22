const horizontalCanvas = document.querySelector(".wrap");
const wheelSpeed = 0.4;
// 모바일(768px 이하)은 가로 넘김 대신 아래로 이어서 보기 (style.css와 같은 기준)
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
const floaters = [logo, ...nav.querySelectorAll("a")]; // 로고 → 메뉴 순서로 하나씩 붙음
const mobileBar = 52; // style.css --mobile-bar
const mobileInline = 20; // style.css --mobile-inline
const barGap = 20;
const logoEndSize = 1.25; // 바에 붙었을 때 로고 글자 크기(rem)
const menuEndSize = 1; // 바에 붙었을 때 메뉴 글자 크기(rem), style.css 가로 바와 같은 값
const floatDuration = 0.45; // 한 요소가 옮겨 가는 데 쓰는 구간 (전체 진행도 0→1 중)
let floatFrom = []; // 세로로 나열됐을 때 위치 (문서 기준)
let floatTo = []; // 가로 바에서의 위치 (화면 기준)
let floatEnd = 1; // 이만큼 스크롤하면 가로 바가 완성됨
let workTop = 0; // 첫 섹션 윗줄의 문서 기준 위치 (진행 막대 출발점)

// 진행 막대 자석: 메뉴가 붙는 진행도를 따라 끌려가다가 snapAt을 넘으면 바닥에 탁 붙음
const progressBar = document.querySelector(".read-progress");
const toggleButton = document.querySelector(".theme-toggle"); // 메뉴가 이 뒤로 가려짐
const work = document.getElementById("work");
const snapAt = 0.6;
const releaseAt = 0.45; // 다시 위로 올릴 때는 조금 더 올라가야 떨어짐 (붙었다 떨어졌다 떨림 방지)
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

// 첫 섹션이 GNB 오른쪽에 닿는 순간 축소가 끝나도록, 스크롤 위치로 진행도(0→1)를 계산
function measureHero() {
  const root = document.documentElement.style;
  root.setProperty("--intro-height", `${intro.scrollHeight}px`);
  resetFloat();

  if (!isMobile()) {
    root.removeProperty("--hero-height");
    return;
  }

  // 모바일: 세로로 나열된 원래 상태에서 위치를 재고, 가로 바에서의 자리를 계산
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
  // rem → px: 브라우저 기본 글씨 크기를 바꾼 사용자도 CSS와 같은 크기로 맞춰지게
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const logoScale =
    (logoEndSize * rem) / Number.parseFloat(getComputedStyle(homeLink).fontSize);
  const menuScale =
    (menuEndSize * rem) / Number.parseFloat(getComputedStyle(floaters[1]).fontSize);

  let x = mobileInline;
  floatTo = floatFrom.map((from, index) => {
    const scale = index === 0 ? logoScale : menuScale;
    // 로고는 상자 위아래를 CSS 음수 여백으로 깎아 둠(Compagnon 빈 공간). 실제 글자의 가운데가
    // 바 가운데에 오도록, 깎은 양의 차이만큼 위로 올림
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

  // 바에서의 가로 위치는 지금 글자 폭으로 다시 계산 (현재 메뉴가 이탤릭이 되면 폭이 바뀌므로)
  let barX = floatTo[0]?.x ?? mobileInline;
  floatTo.forEach((to, index) => {
    to.x = barX;
    barX += floaters[index].offsetWidth * to.scale + barGap;
  });

  floaters.forEach((element, index) => {
    // 다 붙은 뒤에는 메뉴가 진짜 가로 바 안으로 들어가므로 transform을 비움 (로고만 계속 고정)
    if (stuck && index > 0) {
      element.style.transform = "";
      element.style.clipPath = "";
      return;
    }
    const start = (index * (1 - floatDuration)) / lastIndex;
    const eased = easeInOut(clamp01((total - start) / floatDuration));
    const from = floatFrom[index];
    const to = floatTo[index];
    const fromY = from.y - scrollY; // 그냥 두면 스크롤 따라 올라가는 위치
    const x = from.x + (to.x - from.x) * eased;
    const y = fromY + (to.y - fromY) * eased;
    const scale = 1 + (to.scale - 1) * eased;
    element.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    // 점 버튼 자리에 들어간 부분은 잘라서 버튼 뒤로 가려진 것처럼 (완성된 바와 같은 모양)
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
  // 진행 막대: 바가 완성된 지점(0)부터 페이지 끝(1)까지 읽은 정도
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

  // 자유 상태: 첫 섹션 윗줄 자리에서 바닥 쪽으로 끌려감. 바닥에 가까울수록 세게 끌림(세제곱)
  const pull = Math.min(total / snapAt, 1) ** 3;
  const lineY = workTop - scrollY;
  const freeY = lineY + (bottom - lineY) * pull;
  const freeScale = (1 + (height - 1) * pull) / height; // 1px 줄 → 막대 두께
  const freeTransform = `translateY(${freeY}px) scaleY(${freeScale})`;

  const smooth = !reduceMotionQuery.matches;

  if (!barSnapped && total >= snapAt) {
    // 탁 붙기: 빨라지며 바닥에 닿고, 살짝 튀었다가 자리 잡음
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
    // 떨어지기: 바닥에서 원래 끌려가던 자리로 부드럽게 돌아감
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

// 메뉴 개수 칩: 첫 화면 맨 위에 있을 때만 메뉴 오른쪽 위에 섹션 항목 수를 작게 보여줌
// (프로젝트·스킬 행·경력 행 개수를 HTML에서 세서 넣으므로 항목을 추가하면 숫자도 따라감)
document.querySelectorAll(".section-index a").forEach((link) => {
  const section = document.querySelector(link.hash);
  const count = section?.querySelectorAll(
    ":scope > .project, :scope > .skillrow, :scope > .experience-row",
  ).length;
  if (!count) return;
  // 칩을 글씨 끝에 붙이려고 메뉴 글씨를 span으로 감쌈 (PC 메뉴는 링크 폭이 360px로 넓어서)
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
let countsReady = false; // 첫 화면에서 칩이 부드럽게 떠오르도록 한 박자 늦게 켬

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

// 마지막 섹션: What's Next가 화면 오른쪽에 나타날 때부터 스크롤 끝까지
// 제목이 프로젝트 이름 크기(0)에서 h1 처음 크기(1)로 커짐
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
// 웹폰트가 늦게 들어오면 소개 높이가 바뀌므로 한 번 더 잼
document.fonts?.ready.then(() => {
  measureHero();
  updateGnb();
});
window.addEventListener("resize", () => {
  measureHero();
  updateGnb();
});

// GNB 현재 위치: GNB 오른쪽 가까이에 시작점이 지나간 마지막 섹션
const navLinks = [...document.querySelectorAll(".section-index a")];
const navSections = navLinks.map((link) => document.querySelector(link.hash));

function updateCurrentMobile() {
  const bar = 52; // 위에 붙은 메뉴 바 높이 (style.css --mobile-bar)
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

  // 스크롤 끝에서는 마지막 섹션이 왼쪽까지 못 오므로, 끝에 닿으면 마지막 메뉴를 현재로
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

  // 모바일 가로 메뉴: 현재 메뉴가 바뀌면 그 메뉴가 보이도록 메뉴 줄을 옆으로 밀어줌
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

// 자석 스냅: 스크롤이 멈추면 가까운 섹션 시작점(GNB 오른쪽)으로 당김
const snapTargets = document.querySelectorAll(".wrap > :not(.hero)");
const magnetRange = 0.3; // 화면 너비의 30% 안이면 끌어당김
const snapDelay = 140;
const magnetEnabled = false; // 자석 스냅 잠시 꺼둠. 켜려면 true
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let snapTimer;

function snapToNearest() {
  const current = horizontalCanvas.scrollLeft;
  const maxScroll = horizontalCanvas.scrollWidth - horizontalCanvas.clientWidth;
  const offset =
    Number.parseFloat(getComputedStyle(horizontalCanvas).scrollPaddingLeft) ||
    0;
  const points = [0];

  snapTargets.forEach((element) => {
    const left = current + element.getBoundingClientRect().left - offset;
    points.push(Math.min(Math.max(left, 0), maxScroll));
  });

  const nearest = points.reduce((best, point) =>
    Math.abs(point - current) < Math.abs(best - current) ? point : best,
  );
  const distance = Math.abs(nearest - current);

  if (distance < 1 || distance > horizontalCanvas.clientWidth * magnetRange)
    return;

  horizontalCanvas.scrollTo({
    left: nearest,
    behavior: reduceMotion.matches ? "auto" : "smooth",
  });
}

horizontalCanvas.addEventListener(
  "scroll",
  () => {
    clearTimeout(snapTimer);
    if (!magnetEnabled) return;
    snapTimer = setTimeout(snapToNearest, snapDelay);
  },
  { passive: true },
);

// 다크/라이트 전환: 선택은 저장하고, 선택 전에는 OS 설정을 따름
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
prefersDark.addEventListener("change", renderThemeToggle); // OS 설정이 바뀌면 버튼 상태도 갱신
renderThemeToggle();

// 버튼이라는 걸 알 수 있게: 페이지 로딩이 끝나면 hover 때처럼 한 번 살짝 돌았다가 돌아옴
// (움직임 줄이기 설정을 켠 사람에게는 하지 않음)
function hintThemeToggle() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setTimeout(() => {
    themeToggle.classList.add("is-hinting"); // 0.4초 동안 돌아감 (style.css transition)
    setTimeout(() => themeToggle.classList.remove("is-hinting"), 600); // 잠깐 멈췄다 제자리로
  }, 800); // 로딩 직후 다른 움직임과 겹치지 않게 조금 기다림
}
if (document.readyState === "complete") hintThemeToggle();
else window.addEventListener("load", hintThemeToggle, { once: true });
