(() => {
  const Matter = window.Matter;

  if (!Matter) {
    console.error("Matter.js를 불러오지 못했습니다.");
    return;
  }

  const { Bodies, Body, Composite, Engine, Runner } = Matter;
  const engine = Engine.create();
  const runner = Runner.create();
  const fallingLabels = [];
  const measurementContext = document.createElement("canvas").getContext("2d");
  let boundaries = [];
  let motionEnabled = false;
  let motionRequested = false;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  engine.gravity.y = 1.15;
  Runner.run(runner, engine);

  function createBoundaries() {
    boundaries.forEach((boundary) => Composite.remove(engine.world, boundary));

    const width = window.innerWidth;
    const height = window.innerHeight;
    const thickness = 48;

    boundaries = [
      Bodies.rectangle(width / 2, -thickness / 2, width, thickness, {
        isStatic: true,
      }),
      Bodies.rectangle(width / 2, height + thickness / 2, width, thickness, {
        isStatic: true,
      }),
      Bodies.rectangle(-thickness / 2, height / 2, thickness, height, {
        isStatic: true,
      }),
      Bodies.rectangle(width + thickness / 2, height / 2, thickness, height, {
        isStatic: true,
      }),
    ];

    Composite.add(engine.world, boundaries);
  }

  function handleOrientation(event) {
    if (!motionEnabled) return;

    const hasBeta = Number.isFinite(event.beta);
    const hasGamma = Number.isFinite(event.gamma);

    if (!hasBeta && !hasGamma) return;

    const beta = clamp((hasBeta ? event.beta : 0) / 45, -1, 1);
    const gamma = clamp((hasGamma ? event.gamma : 0) / 45, -1, 1);
    const screenAngle =
      (screen.orientation?.angle ?? window.orientation ?? 0) * (Math.PI / 180);
    const gravityStrength = 1.25;

    engine.gravity.x =
      (gamma * Math.cos(screenAngle) - beta * Math.sin(screenAngle)) *
      gravityStrength;
    engine.gravity.y =
      (gamma * Math.sin(screenAngle) + beta * Math.cos(screenAngle)) *
      gravityStrength;
  }

  async function enableDeviceMotion() {
    const isTouchDevice = navigator.maxTouchPoints > 0;
    const hasOrientationApi = "DeviceOrientationEvent" in window;

    if (motionRequested || !isTouchDevice || !hasOrientationApi) return;
    motionRequested = true;

    try {
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission !== "granted") return;
      }

      motionEnabled = true;
      window.addEventListener("deviceorientation", handleOrientation, {
        passive: true,
      });
    } catch {
      motionEnabled = false;
    }
  }

  function scrollToSection(hash) {
    const target = document.querySelector(hash);
    if (!target) return;

    target.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "start",
    });
  }

  function dropLabel(link) {
    if (link.dataset.dropped === "true") return;

    const rect = link.getBoundingClientRect();
    const style = getComputedStyle(link);
    const label = document.createElement("a");
    const fontSize = Number.parseFloat(style.fontSize);
    const lineHeight = Number.parseFloat(style.lineHeight);

    measurementContext.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const labelWidth = Math.ceil(
      measurementContext.measureText(link.textContent.trim()).width + 4,
    );
    const labelHeight = Math.ceil(
      Number.isFinite(lineHeight) ? lineHeight : fontSize * 1.25,
    );

    label.className = "physics-label";
    label.textContent = link.textContent;
    label.href = link.href;
    label.setAttribute("aria-label", `${link.textContent} 섹션으로 이동`);
    label.addEventListener("click", (event) => {
      event.preventDefault();
      label.classList.add("is-navigating");

      window.setTimeout(() => {
        scrollToSection(label.hash);

        window.setTimeout(() => {
          label.classList.remove("is-navigating");
        }, 700);
      }, 180);
    });
    label.style.width = `${labelWidth}px`;
    label.style.height = `${labelHeight}px`;
    label.style.fontFamily = style.fontFamily;
    label.style.fontSize = style.fontSize;
    label.style.fontStyle = style.fontStyle;
    label.style.fontWeight = style.fontWeight;
    label.style.letterSpacing = style.letterSpacing;
    label.style.lineHeight = style.lineHeight;
    document.body.append(label);

    const body = Bodies.rectangle(
      rect.left + labelWidth / 2,
      rect.top + rect.height / 2,
      labelWidth,
      labelHeight,
      {
        restitution: 0.42,
        friction: 0.35,
        frictionAir: 0.012,
        chamfer: { radius: 3 },
      },
    );

    Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.08);
    Composite.add(engine.world, body);
    fallingLabels.push({
      body,
      element: label,
      width: labelWidth,
      height: labelHeight,
    });
    link.dataset.dropped = "true";
    link.classList.add("is-dropped");
  }

  function render() {
    fallingLabels.forEach(({ body, element, width, height }) => {
      const x = body.position.x - width / 2;
      const y = body.position.y - height / 2;
      element.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${body.angle}rad)`;
    });

    requestAnimationFrame(render);
  }

  document.querySelectorAll(".section-index a").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      dropLabel(link);
      enableDeviceMotion();
      scrollToSection(link.hash);
    });
  });

  createBoundaries();
  render();
  window.addEventListener("resize", createBoundaries, { passive: true });
})();
