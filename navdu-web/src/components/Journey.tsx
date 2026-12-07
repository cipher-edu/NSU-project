"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import { legend, scenes, type GroupId } from "@/data";
import type { UiKey } from "@/lib/i18n";
import { useI18n } from "./I18n";
import { rich } from "./rich";
import VrTour from "./VrTour";

const N = scenes.length - 1;
const GROUP_IDS: GroupId[] = ["admin", "faculty", "dorm", "sport"];

/**
 * Har bir sahna — loyihaning haqiqiy renderi.
 * fx, fy  — kadr markazi (rasm ulushida), hz — ufq chizig'i (chuqurlik effekti uchun),
 * contain — rasm to'liq sig'dirilsin (bosh reja), shift — ekrandagi siljish.
 */
type Shot = {
  img: string;
  fx: number;
  fy: number;
  hz: number;
  contain?: boolean;
  zoom?: number;
  zoomNarrow?: number;
  shift?: [number, number];
  shiftNarrow?: [number, number];
};

const SHOTS: Shot[] = [
  { img: "alley", fx: 0.5, fy: 0.5, hz: 0.52 },
  {
    img: "aerial",
    fx: 0.5,
    fy: 0.5,
    hz: 2,
    contain: true,
    zoom: 0.8,
    zoomNarrow: 1.5,
    shift: [0.16, 0.0],
    shiftNarrow: [0, -0.17],
  },
  { img: "stela", fx: 0.6, fy: 0.5, hz: 0.6 },
  { img: "admin", fx: 0.5, fy: 0.5, hz: 0.62 },
  { img: "blockd", fx: 0.52, fy: 0.5, hz: 0.66 },
  { img: "dorm", fx: 0.36, fy: 0.5, hz: 0.7 },
  { img: "sport", fx: 0.5, fy: 0.5, hz: 0.68 },
  { img: "night", fx: 0.62, fy: 0.5, hz: 0.72 },
];

// Bosh rejadagi yorliqlar: rasm ulushidagi koordinatalar.
const PINS: { id: string; group: GroupId; text: UiKey; x: number; y: number }[] = [
  { id: "admin", group: "admin", text: "journey.pin.admin", x: 0.405, y: 0.2 },
  { id: "faculty", group: "faculty", text: "journey.pin.faculty", x: 0.57, y: 0.5 },
  { id: "dorm", group: "dorm", text: "journey.pin.dorm", x: 0.86, y: 0.5 },
  { id: "sport", group: "sport", text: "journey.pin.sport", x: 0.17, y: 0.47 },
  { id: "stadium", group: "sport", text: "journey.pin.stadium", x: 0.31, y: 0.75 },
];

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uA;
uniform sampler2D uB;
uniform vec4 uFa;   // rasm = uFa.xy * ekran + uFa.zw
uniform vec4 uFb;
uniform vec3 uPa;   // xy — parallax siljishi, z — ufq
uniform vec3 uPb;
uniform float uMix;

vec3 shot(sampler2D t, vec4 f, vec3 p, vec2 st) {
  vec2 q = f.xy * st + f.zw;
  // Soxta chuqurlik: ufqdan pastdagi (yaqin) qism ko'proq siljiydi.
  float depth = smoothstep(p.z, 1.0, q.y);
  q += p.xy * depth;
  vec3 c = texture2D(t, vec2(q.x, 1.0 - q.y)).rgb; // chekkada ClampToEdge
  if (p.z > 1.5) {
    // Sig'dirilgan rasm (bosh reja): chekkadan tashqari — oq fon
    vec2 e = smoothstep(vec2(0.0), vec2(0.12), q) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - q);
    c = mix(vec3(1.0), c, e.x * e.y);
  }
  return c;
}

void main() {
  vec2 st = vec2(vUv.x, 1.0 - vUv.y);
  vec3 a = shot(uA, uFa, uPa, st);
  vec3 b = shot(uB, uFb, uPb, st);
  gl_FragColor = vec4(mix(a, b, uMix), 1.0);
  #include <colorspace_fragment>
}`;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (x: number, a: number, b: number) => (a > b ? 0.5 : Math.min(b, Math.max(a, x)));

/** Rasmni ekranga joylash: rasm = a * ekran + b (har bir o'q bo'yicha). */
function fit(s: Shot, d: number, screen: number, image: number, wide: number) {
  const exit = d > 0 ? smooth(0.2, 1, d) : 0;
  let rx: number, ry: number, zoom: number;
  if (s.contain) {
    if (screen > image) [rx, ry] = [screen / image, 1];
    else [rx, ry] = [1, image / screen];
    const base = (s.zoom ?? 1) * wide + (s.zoomNarrow ?? s.zoom ?? 1) * (1 - wide);
    zoom = base * (1 + 0.035 * d + 0.3 * exit);
  } else {
    if (screen > image) [rx, ry] = [1, image / screen];
    else [rx, ry] = [screen / image, 1];
    zoom = 1.15 + 0.09 * d + 0.24 * exit; // sekin "yaqinlashish" + sahnadan chiqishda uchib o'tish
  }
  const ax = rx / zoom;
  const ay = ry / zoom;
  const cx = s.contain ? s.fx : clamp(s.fx, ax / 2, 1 - ax / 2);
  const cy = s.contain ? s.fy : clamp(s.fy, ay / 2, 1 - ay / 2);
  const sh = s.shift ?? [0, 0];
  const sn = s.shiftNarrow ?? sh;
  const sx = sh[0] * wide + sn[0] * (1 - wide);
  const sy = sh[1] * wide + sn[1] * (1 - wide);
  return [ax, ay, cx - (0.5 + sx) * ax, cy - (0.5 + sy) * ay] as const;
}

type LenisHandle = {
  scrollTo: (y: number, opts?: { immediate?: boolean }) => void;
  resize?: () => void;
};

function getLenis() {
  return (window as unknown as { __lenis?: LenisHandle }).__lenis;
}

function scrollToY(y: number, immediate = false) {
  const lenis = getLenis();
  if (lenis) lenis.scrollTo(y, immediate ? { immediate: true } : undefined);
  else window.scrollTo({ top: y, behavior: immediate ? "auto" : "smooth" });
}

export default function Journey() {
  const { t } = useI18n();
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState(false);
  const pendingStartRef = useRef(false);

  const startTour = () => {
    pendingStartRef.current = true;
    setActive(true);
  };

  const skip = () => {
    pendingStartRef.current = false;
    setActive(false);
    requestAnimationFrame(() => {
      getLenis()?.resize?.();
      const portal = document.getElementById("portal");
      if (portal) scrollToY(portal.getBoundingClientRect().top + window.scrollY, true);
    });
  };

  const goScene = (i: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const total = el.offsetHeight - window.innerHeight;
    scrollToY(el.offsetTop + (total * i) / N);
  };

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    const canvas = canvasRef.current;
    if (!section || !sticky || !canvas) return;

    if (!active) {
      canvas.classList.remove("is-ready");
      sticky.querySelectorAll<HTMLElement>("[data-panel]").forEach((el) => {
        el.style.opacity = "";
        el.style.transform = "";
        el.style.visibility = "";
      });
      sticky.querySelectorAll<HTMLElement>("[data-pin]").forEach((el) => {
        el.style.opacity = "";
        el.style.transform = "";
      });
      const veilEl = sticky.querySelector<HTMLElement>("[data-veil]");
      if (veilEl) veilEl.style.opacity = "";
      return;
    }

    const startRaf = requestAnimationFrame(() => {
      getLenis()?.resize?.();
      if (pendingStartRef.current) {
        pendingStartRef.current = false;
        const total = section.offsetHeight - window.innerHeight;
        if (total > 4) scrollToY(section.offsetTop + total / N);
      }
    });

    const small = window.matchMedia("(max-width: 760px)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let alive = true;
    let cleanup: (() => void) | undefined;

    void import("three").then((THREE: typeof THREE_NS) => {
      if (!alive) return;
      let renderer: THREE_NS.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
      } catch {
        return; // WebGL yo'q — CSS fonidagi render qoladi
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));

      // Rasmlar navbat bilan yuklanadi; yuklanmaguncha 1×1 to'ldirgich turadi.
      const blank = new THREE.DataTexture(new Uint8Array([223, 231, 240, 255]), 1, 1);
      blank.colorSpace = THREE.SRGBColorSpace;
      blank.needsUpdate = true;
      const tex: THREE_NS.Texture[] = SHOTS.map(() => blank);
      const aspect: number[] = SHOTS.map(() => 3530 / 2160);
      const loader = new THREE.TextureLoader();
      let idle = 0; // o'zgarishsiz kadrlar soni: 2 dan oshsa render o'tkazib yuboriladi
      const loadOne = (i: number, next?: () => void) => {
        if (!alive || i >= SHOTS.length) return;
        loader.load(
          `/img/scene/${SHOTS[i].img}${small ? "-m" : ""}.webp`,
          (tx) => {
            if (!alive) return tx.dispose();
            tx.colorSpace = THREE.SRGBColorSpace;
            tx.generateMipmaps = false;
            tx.minFilter = tx.magFilter = THREE.LinearFilter;
            tex[i] = tx;
            aspect[i] = tx.image.width / tx.image.height;
            idle = 0; // yangi rasm yuklandi: keyingi kadrlar qayta chiziladi
            if (i === 0) canvas.classList.add("is-ready");
            next?.();
          },
          undefined,
          () => next?.(),
        );
      };
      const loadChain = (i: number) => {
        if (!alive || i >= SHOTS.length) return;
        loadOne(i, () => loadChain(i + 1));
      };
      // Kirish va birinchi sahna (Bosh reja) darhol parallel yuklanadi.
      loadOne(0);
      loadChain(1);

      const uniforms = {
        uA: { value: blank as THREE_NS.Texture },
        uB: { value: blank as THREE_NS.Texture },
        uFa: { value: new THREE.Vector4(1, 1, 0, 0) },
        uFb: { value: new THREE.Vector4(1, 1, 0, 0) },
        uPa: { value: new THREE.Vector3() },
        uPb: { value: new THREE.Vector3() },
        uMix: { value: 0 },
      };
      const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms });
      const geometry = new THREE.PlaneGeometry(2, 2);
      const scene = new THREE.Scene();
      scene.add(new THREE.Mesh(geometry, material));
      const camera = new THREE.Camera();

      let W = 1;
      let H = 1;
      const resize = () => {
        idle = 0;
        W = sticky.clientWidth;
        H = sticky.clientHeight;
        renderer.setSize(W, H, false);
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(sticky);

      // Sichqoncha bo'yicha yengil parallax
      const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
        mouse.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      if (!reduced) window.addEventListener("pointermove", onMove, { passive: true });

      const panels = Array.from(sticky.querySelectorAll<HTMLElement>("[data-panel]"));
      const pinEls = Array.from(sticky.querySelectorAll<HTMLElement>("[data-pin]"));
      const legendEls = Array.from(sticky.querySelectorAll<HTMLElement>("[data-legend]"));
      const dots = Array.from(sticky.querySelectorAll<HTMLElement>("[data-dot]"));
      const bar = sticky.querySelector<HTMLElement>("[data-bar]")!;
      const sceneName = sticky.querySelector<HTMLElement>("[data-scene-name]")!;
      const hint = sticky.querySelector<HTMLElement>("[data-hint]")!;
      const veil = sticky.querySelector<HTMLElement>("[data-veil]")!;

      let u = 0;
      let raf = 0;
      let lastScene = -1;
      let lastActive = "";
      const clock = new THREE.Clock();

      const setShot = (i: number, d: number, wide: number, f: THREE_NS.Vector4, p: THREE_NS.Vector3) => {
        const s = SHOTS[i];
        const [ax, ay, bx, by] = fit(s, d, W / H, aspect[i], wide);
        f.set(ax, ay, bx, by);
        const k = s.contain ? 0 : 1;
        p.set(-mouse.x * 0.011 * k, (-d * 0.03 - mouse.y * 0.006) * k, s.hz);
      };

      const frame = () => {
        raf = requestAnimationFrame(frame);
        const rect = section.getBoundingClientRect();
        if (rect.bottom < 0) return;
        const total = section.offsetHeight - window.innerHeight;
        const progress = total > 4 ? Math.min(1, Math.max(0, -rect.top / total)) : 0;
        const target = progress * N;
        const dt = Math.min(1, clock.getDelta());
        const k = 1 - Math.exp(-dt * 7.5);
        u += (target - u) * k;
        if (Math.abs(target - u) < 0.0005) u = target;
        mouse.x += (mouse.tx - mouse.x) * k * 0.5;
        mouse.y += (mouse.ty - mouse.y) * k * 0.5;
        if (Math.abs(mouse.tx - mouse.x) < 0.0005) mouse.x = mouse.tx;
        if (Math.abs(mouse.ty - mouse.y) < 0.0005) mouse.y = mouse.ty;
        const moving = u !== target || mouse.x !== mouse.tx || mouse.y !== mouse.ty;
        idle = moving ? 0 : idle + 1;
        if (idle > 2) return;
        const wide = Math.min(1, Math.max(0, (W - 700) / 200));

        // Renderlar: joriy va keyingi sahna orasida "uchib o'tish"
        const i0 = Math.min(N - 1, Math.floor(u));
        const fr = u - i0;
        uniforms.uA.value = tex[i0];
        uniforms.uB.value = tex[i0 + 1];
        setShot(i0, fr, wide, uniforms.uFa.value, uniforms.uPa.value);
        setShot(i0 + 1, fr - 1, wide, uniforms.uFb.value, uniforms.uPb.value);
        uniforms.uMix.value = smooth(0.42, 0.64, fr);

        // Matn panellari
        panels.forEach((el, i) => {
          const d = u - i;
          const w = 1 - smooth(0.18, 0.42, Math.abs(d));
          el.style.opacity = w.toFixed(3);
          el.style.transform = `translate3d(0, ${(-d * 46).toFixed(1)}px, 0)`;
          el.style.visibility = w < 0.01 ? "hidden" : "visible";
        });
        veil.style.opacity = (1 - smooth(0.15, 0.5, u)).toFixed(3);

        // Bosh reja: guruhlar navbat bilan ajratib ko'rsatiladi
        const w1 = 1 - smooth(0.22, 0.42, Math.abs(u - 1));
        const step = Math.min(3, Math.max(0, Math.floor(((u - 1 + 0.3) / 0.6) * 4)));
        const activeGroup = w1 > 0.5 ? GROUP_IDS[step] : "";
        if (activeGroup !== lastActive) {
          lastActive = activeGroup;
          legendEls.forEach((el) => el.classList.toggle("is-active", el.dataset.legend === activeGroup));
          pinEls.forEach((el) => el.classList.toggle("is-active", el.dataset.group === activeGroup));
        }
        if (w1 < 0.01) {
          pinEls.forEach((el) => (el.style.opacity = "0"));
        } else {
          const [ax, ay, bx, by] = fit(SHOTS[1], u - 1, W / H, aspect[1], wide);
          pinEls.forEach((el, i) => {
            const x = ((PINS[i].x - bx) / ax) * W;
            const y = ((PINS[i].y - by) / ay) * H;
            el.style.opacity = w1.toFixed(3);
            el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          });
        }

        // HUD
        bar.style.transform = `scaleX(${(u / N).toFixed(4)})`;
        hint.style.opacity = (1 - smooth(0.02, 0.2, u)).toFixed(3);
        const si = Math.round(u);
        if (si !== lastScene) {
          lastScene = si;
          sceneName.textContent = `${String(si + 1).padStart(2, "0")} — ${t[scenes[si].label]}`;
          dots.forEach((d, i) => d.classList.toggle("is-active", i === si));
        }

        renderer.render(scene, camera);
      };
      frame();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener("pointermove", onMove);
        tex.forEach((tx) => {
          if (tx !== blank) tx.dispose();
        });
        blank.dispose();
        geometry.dispose();
        material.dispose();
        renderer.dispose();
      };
    });

    return () => {
      cancelAnimationFrame(startRaf);
      alive = false;
      cleanup?.();
    };
  }, [active, t]);

  return (
    <section
      id="sayohat"
      ref={sectionRef}
      className={`journey${active ? "" : " is-short"}`}
      aria-label={t["journey.label"]}
    >
      <div className="journey__sticky" ref={stickyRef}>
        <canvas ref={canvasRef} className="journey__canvas" aria-hidden="true" />
        <div className="journey__veil" data-veil aria-hidden="true" />

        <div className="journey__labels" aria-hidden="true">
          {PINS.map((l) => (
            <span key={l.id} className="pin" data-pin data-group={l.group}>
              {t[l.text]}
            </span>
          ))}
        </div>

        {/* 0 — Kirish */}
        <div className="panel panel--intro" data-panel>
          <p className="eyebrow">{t["journey.intro.eyebrow"]}</p>
          <h1>{rich(t["journey.intro.title"])}</h1>
          <p className="lead">{active ? t["journey.intro.lead"] : t["journey.intro.leadShort"]}</p>
          {!active && (
            <div className="panel__actions">
              <a className="btn btn--solid" href="#portal">
                {t["journey.intro.toNews"]}
              </a>
              <button type="button" className="btn btn--glass" onClick={startTour}>
                {t["journey.intro.start"]}
              </button>
              <VrTour />
            </div>
          )}
        </div>

        {/* 1 — Bosh reja */}
        <div className="panel panel--side" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.plan.eyebrow"]}</p>
            <h2>{t["journey.plan.title"]}</h2>
            <ul className="legend">
              {legend.map((l) => (
                <li key={l.id} data-legend={l.id}>
                  <i />
                  <div>
                    <b>{t[l.name]}</b>
                    <span>{t[l.note]}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 2 — Xiyobon */}
        <div className="panel panel--card" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.alley.eyebrow"]}</p>
            <h2>{t["journey.alley.title"]}</h2>
            <p>{t["journey.alley.text"]}</p>
            <dl className="mini">
              <div>
                <dt>{t["journey.alley.greenValue"]}</dt>
                <dd>{t["journey.alley.green"]}</dd>
              </div>
              <div>
                <dt>{t["journey.alley.pathsValue"]}</dt>
                <dd>{t["journey.alley.paths"]}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 3 — Ma'muriyat */}
        <div className="panel panel--card" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.admin.eyebrow"]}</p>
            <h2>{t["journey.admin.title"]}</h2>
            <p>{t["journey.admin.text"]}</p>
            <dl className="mini">
              <div>
                <dt>{t["journey.admin.areaValue"]}</dt>
                <dd>{t["journey.admin.area"]}</dd>
              </div>
              <div>
                <dt>{t["journey.admin.libraryValue"]}</dt>
                <dd>{t["journey.admin.library"]}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 4 — O'quv bloklari */}
        <div className="panel panel--card" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.study.eyebrow"]}</p>
            <h2>{t["journey.study.title"]}</h2>
            <p>{t["journey.study.text"]}</p>
            <dl className="mini">
              <div>
                <dt>{t["journey.study.blockValue"]}</dt>
                <dd>{t["journey.study.block"]}</dd>
              </div>
              <div>
                <dt>{t["journey.study.totalValue"]}</dt>
                <dd>{t["journey.study.total"]}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 5 — Yotoqxonalar */}
        <div className="panel panel--card panel--right" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.dorm.eyebrow"]}</p>
            <h2>{t["journey.dorm.title"]}</h2>
            <p>{t["journey.dorm.text"]}</p>
            <dl className="mini">
              <div>
                <dt>820</dt>
                <dd>{t["journey.dorm.places"]}</dd>
              </div>
              <div>
                <dt>{t["journey.dorm.areaValue"]}</dt>
                <dd>{t["journey.dorm.area"]}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 6 — Sport */}
        <div className="panel panel--card" data-panel>
          <div className="card">
            <p className="eyebrow">{t["journey.sport.eyebrow"]}</p>
            <h2>{t["journey.sport.title"]}</h2>
            <p>{t["journey.sport.text"]}</p>
            <dl className="mini">
              <div>
                <dt>{t["journey.sport.areaValue"]}</dt>
                <dd>{t["journey.sport.area"]}</dd>
              </div>
              <div>
                <dt>{t["journey.sport.stadiumValue"]}</dt>
                <dd>{t["journey.sport.stadium"]}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* 7 — Yakun */}
        <div className="panel panel--outro" data-panel>
          <p className="eyebrow">{t["journey.outro.eyebrow"]}</p>
          <h2>{t["journey.outro.title"]}</h2>
          <p className="lead">{t["journey.outro.lead"]}</p>
        </div>

        <div className="hud">
          <div className="hud__scene">
            <span data-scene-name>01 — {t[scenes[0].label]}</span>
            <div className="hud__bar">
              <i data-bar />
            </div>
          </div>
          <div className="hud__hint" data-hint aria-hidden="true">
            <span />
            {t["journey.hint"]}
          </div>
          <div className="hud__actions">
            <VrTour compact />
            <button type="button" className="btn btn--glass hud__skip" onClick={skip}>
              <span className="hud__long">{t["journey.skip"]}</span>
              <span className="hud__short">{t["journey.skipShort"]}</span> <span aria-hidden="true">↓</span>
            </button>
          </div>
        </div>

        <nav className="rail" aria-label={t["journey.rail"]}>
          {scenes.map((s, i) => (
            <button type="button" key={s.key} data-dot onClick={() => goScene(i)} aria-label={t[s.label]}>
              <span>{t[s.label]}</span>
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
