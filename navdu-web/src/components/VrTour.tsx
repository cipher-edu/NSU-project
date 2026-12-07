"use client";

// Kampus sayohatining VR rejimi (WebXR `immersive-vr`): Meta Quest 2/3/Pro brauzeri va boshqa WebXR shlemlar.
// Renderlar tekis (360° emas), shuning uchun ular foydalanuvchi oldidagi katta egilgan ekranda ko'rsatiladi.
// Boshqaruv (Quest 2 uchun sozlangan):
//  - shlem ichidagi panel: "‹ Oldingi · ✕ Chiqish · Keyingi ›" — nur bilan ishora qilib trigger / qo'l chimdish;
//  - panelga qaratilmagan trigger: o'ng — keyingi, chap — oldingi;
//  - stik chapga/o'ngga — sahna almashtirish; B yoki Y tugmasi — chiqish; Meta tugmasi ham ishlaydi.
// WebXR faqat xavfsiz kontekstda ishlaydi (HTTPS yoki localhost): http://IP:port orqali tugma ko'rinmaydi.
import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import { scenes } from "@/data";
import type { UiKey } from "@/lib/i18n";
import { useI18n } from "./I18n";

type XRSessionLike = {
  end: () => Promise<void>;
  addEventListener: (type: "end", cb: () => void) => void;
};
type XRSystemLike = {
  isSessionSupported: (mode: string) => Promise<boolean>;
  requestSession: (mode: string, init?: { optionalFeatures?: string[] }) => Promise<XRSessionLike>;
};

const getXR = () => (typeof navigator === "undefined" ? undefined : (navigator as Navigator & { xr?: XRSystemLike }).xr);

// Journey.tsx dagi SHOTS bilan bir xil tartib (scenes[i] ↔ IMAGES[i]).
const IMAGES = ["alley", "aerial", "stela", "admin", "blockd", "dorm", "sport", "night"];
const TITLES: UiKey[] = [
  "journey.intro.title",
  "journey.plan.title",
  "journey.alley.title",
  "journey.admin.title",
  "journey.study.title",
  "journey.dorm.title",
  "journey.sport.title",
  "journey.outro.title",
];

const RADIUS = 4.5; // ekrangacha masofa, m
const ARC = 1.75; // ekran kengligi, radian (~100°)
const EYE = 1.6; // ko'z balandligi, m (local-floor)

const plain = (s: string) => s.replace(/<[^>]+>/g, "");

/** `compact` — slayder paneli (HUD) uchun: telefonda qisqa "VR" yozuvi. */
export default function VrTour({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"" | "failed" | "unsupported">("");
  const threeRef = useRef<Promise<typeof THREE_NS> | null>(null);
  const sessionRef = useRef<XRSessionLike | null>(null);

  useEffect(() => {
    const xr = getXR();
    if (!xr || !window.isSecureContext) return;
    let alive = true;
    xr.isSessionSupported("immersive-vr")
      .then((ok) => {
        if (!alive || !ok) return;
        setSupported(true);
        threeRef.current ??= import("three"); // oldindan yuklanadi: bosilganda kutish bo'lmaydi
      })
      .catch(() => {});
    return () => {
      alive = false;
      void sessionRef.current?.end().catch(() => {});
    };
  }, []);

  const enter = async () => {
    const xr = getXR();
    if (busy) return;
    // VR qo'llanmaydigan qurilma (kompyuter, telefon, http): tugma ko'rinadi, bosilganda izoh chiqadi.
    if (!xr || !supported) {
      setError((e) => (e === "unsupported" ? "" : "unsupported"));
      return;
    }
    setBusy(true);
    setError("");
    let session: XRSessionLike;
    try {
      // requestSession foydalanuvchi bosishi ichida birinchi bo'lib chaqiriladi (transient activation talabi).
      session = await xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
      });
    } catch {
      setBusy(false);
      setError("failed");
      return;
    }
    sessionRef.current = session;
    session.addEventListener("end", () => {
      sessionRef.current = null;
      setBusy(false);
    });
    try {
      const THREE = await (threeRef.current ??= import("three"));
      await run(THREE, session, t as Record<string, string>);
    } catch {
      setError("failed");
      void session.end().catch(() => {});
    }
  };

  // Izoh 6 soniyadan keyin o'zi yopiladi.
  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(""), 6000);
    return () => window.clearTimeout(id);
  }, [error]);

  return (
    <>
      <button
        type="button"
        className={`btn btn--glass vr-btn${compact ? " hud__vr" : ""}`}
        onClick={enter}
        disabled={busy}
        aria-label={t["journey.vr.enter"]}
      >
        <span aria-hidden="true">◎</span>{" "}
        {compact ? (
          <>
            <span className="hud__long">{t["journey.vr.enter"]}</span>
            <span className="hud__short">VR</span>
          </>
        ) : (
          t["journey.vr.enter"]
        )}
      </button>
      {error && (
        <span role="status" className="vr-error">
          {error === "unsupported" ? t["journey.vr.unsupported"] : t["journey.vr.error"]}
        </span>
      )}
    </>
  );
}

/** VR sahnasini quradi va sessiya tugaguncha chizadi. */
async function run(THREE: typeof THREE_NS, session: XRSessionLike, t: Record<string, string>) {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  renderer.xr.setFoveation(0.5);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1622);

  // Pol: oriyentatsiya uchun to'q doira va halqa.
  const floorGeo = new THREE.CircleGeometry(7, 64);
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x11202f });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const ringGeo = new THREE.RingGeometry(0.45, 0.5, 64);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x2f7d5b, transparent: true, opacity: 0.6 });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  scene.add(ring);

  // Egilgan ekran
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide, toneMapped: false });
  let screenGeo = makeScreen(THREE, 3530 / 2160);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.y = EYE;
  scene.add(screen);

  // Yozuv paneli (ekran ostida, foydalanuvchiga qiya)
  const capCanvas = document.createElement("canvas");
  capCanvas.width = 2048;
  capCanvas.height = 420;
  const capTex = new THREE.CanvasTexture(capCanvas);
  capTex.colorSpace = THREE.SRGBColorSpace;
  const capMat = new THREE.MeshBasicMaterial({ map: capTex, transparent: true, toneMapped: false });
  const capGeo = new THREE.PlaneGeometry(2.4, (2.4 * 420) / 2048);
  const caption = new THREE.Mesh(capGeo, capMat);
  caption.position.set(0, 0.86, -2.15);
  caption.rotation.x = -0.4;
  scene.add(caption);

  const drawCaption = (i: number) => {
    const g = capCanvas.getContext("2d")!;
    g.clearRect(0, 0, capCanvas.width, capCanvas.height);
    g.fillStyle = "rgba(9, 20, 31, 0.82)";
    g.beginPath();
    g.roundRect(0, 0, capCanvas.width, capCanvas.height, 48);
    g.fill();
    g.textAlign = "center";
    g.fillStyle = "#7fd1a8";
    g.font = "600 52px system-ui, sans-serif";
    g.fillText(`${String(i + 1).padStart(2, "0")} / ${String(IMAGES.length).padStart(2, "0")} · ${t[scenes[i].label] ?? ""}`, 1024, 96);
    g.fillStyle = "#ffffff";
    g.font = "700 88px system-ui, sans-serif";
    g.fillText(plain(t[TITLES[i]] ?? ""), 1024, 220, 1900);
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.font = "400 44px system-ui, sans-serif";
    g.fillText(t["journey.vr.help"] ?? "", 1024, 340, 1900);
    capTex.needsUpdate = true;
  };

  // Rasmlar: joriy va qo'shni sahnalar keshda, qolganlari bo'shatiladi (Quest xotirasi cheklangan).
  const loader = new THREE.TextureLoader();
  const cache = new Map<number, Promise<THREE_NS.Texture>>();
  const loadTex = (i: number) => {
    let p = cache.get(i);
    if (!p) {
      p = loader.loadAsync(`/img/scene/${IMAGES[i]}.webp`).then((tx) => {
        tx.colorSpace = THREE.SRGBColorSpace;
        tx.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tx;
      });
      cache.set(i, p);
    }
    return p;
  };
  const trim = (keep: number) => {
    for (const [i, p] of cache) {
      if (Math.abs(i - keep) <= 1) continue;
      cache.delete(i);
      void p.then((tx) => tx.dispose()).catch(() => {});
    }
  };

  // O'tish: qorong'ilashish → rasm almashadi → yorishish.
  let index = 0;
  let shown = -1;
  let brightness = 0;
  let target = 1;
  let pending: THREE_NS.Texture | null = null;
  let token = 0;

  const go = (i: number) => {
    index = (i + IMAGES.length) % IMAGES.length;
    const my = ++token;
    target = 0;
    void loadTex(index)
      .then((tx) => {
        if (my !== token) return;
        pending = tx;
        trim(index);
        if (index + 1 < IMAGES.length) void loadTex(index + 1).catch(() => {});
        if (index > 0) void loadTex(index - 1).catch(() => {});
      })
      .catch(() => {
        if (my === token) target = 1;
      });
  };

  let ended = false;
  const exit = () => {
    if (ended) return;
    ended = true;
    void session.end().catch(() => {});
  };

  // Shlem ichidagi boshqaruv paneli: ‹ Oldingi · ✕ Chiqish · Keyingi ›
  type Kind = "prev" | "exit" | "next";
  type Btn = { kind: Kind; label: string; mesh: THREE_NS.Mesh; canvas: HTMLCanvasElement; tex: THREE_NS.CanvasTexture; hover: boolean };
  const BTN_W = 0.56;
  const BTN_H = 0.17;
  const btnGeo = new THREE.PlaneGeometry(BTN_W, BTN_H);
  const drawBtn = (b: Btn) => {
    const g = b.canvas.getContext("2d")!;
    const { width: w, height: h } = b.canvas;
    g.clearRect(0, 0, w, h);
    const exitBtn = b.kind === "exit";
    g.fillStyle = exitBtn ? (b.hover ? "#e5484d" : "rgba(150, 36, 42, 0.92)") : b.hover ? "#2f9d6f" : "rgba(9, 20, 31, 0.9)";
    g.beginPath();
    g.roundRect(6, 6, w - 12, h - 12, 44);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = b.hover ? "#ffffff" : "rgba(255, 255, 255, 0.35)";
    g.stroke();
    g.fillStyle = "#ffffff";
    g.font = "700 64px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(b.label, w / 2, h / 2 + 2, w - 60);
    b.tex.needsUpdate = true;
  };
  const btnDefs: [Kind, string][] = [
    ["prev", `‹  ${t["journey.vr.prev"] ?? ""}`],
    ["exit", `✕  ${t["journey.vr.exit"] ?? ""}`],
    ["next", `${t["journey.vr.next"] ?? ""}  ›`],
  ];
  const buttons: Btn[] = btnDefs.map(([kind, label], i) => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 194;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(btnGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    // Yozuv panelining ostida, qo'l yetadigan balandlikda, foydalanuvchiga qiya.
    mesh.position.set((i - 1) * (BTN_W + 0.06), 0.47, -1.95);
    mesh.rotation.x = -0.55;
    scene.add(mesh);
    const b: Btn = { kind, label, mesh, canvas: c, tex, hover: false };
    drawBtn(b);
    return b;
  });
  const btnMeshes = buttons.map((b) => b.mesh);
  const act = (kind: Kind) => (kind === "exit" ? exit() : go(kind === "prev" ? index - 1 : index + 1));

  // Kontrollerlar va qo'llar: nur chizig'i, panelga ishora va select hodisasi.
  const RAY_LEN = 2.5;
  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const rayMat = new THREE.LineBasicMaterial({ color: 0x7fd1a8, transparent: true, opacity: 0.75 });
  const dotGeo = new THREE.SphereGeometry(0.012, 12, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const controllers = [0, 1].map((n) => {
    const c = renderer.xr.getController(n);
    const ray = new THREE.Line(rayGeo, rayMat);
    ray.scale.z = RAY_LEN;
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.visible = false;
    c.add(ray, dot);
    c.userData.ray = ray;
    c.userData.dot = dot;
    c.addEventListener("connected", (e) => {
      const data = (e as unknown as { data?: { handedness?: string } }).data;
      c.userData.handedness = data?.handedness ?? "none";
      c.userData.active = true;
    });
    c.addEventListener("disconnected", () => {
      c.userData.active = false;
      c.userData.target = null;
    });
    c.addEventListener("select", () => {
      const b = c.userData.target as Btn | null;
      if (b) act(b.kind);
      else go(c.userData.handedness === "left" ? index - 1 : index + 1);
    });
    scene.add(c);
    return c;
  });

  const raycaster = new THREE.Raycaster();
  const rot = new THREE.Matrix4();
  const aim = () => {
    const hovered = new Set<Btn>();
    for (const c of controllers) {
      const ray = c.userData.ray as THREE_NS.Line;
      const dot = c.userData.dot as THREE_NS.Mesh;
      if (!c.userData.active) {
        ray.visible = dot.visible = false;
        continue;
      }
      c.updateMatrixWorld(true);
      rot.identity().extractRotation(c.matrixWorld);
      raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
      raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rot);
      const hit = raycaster.intersectObjects(btnMeshes, false)[0];
      const b = hit ? buttons.find((x) => x.mesh === hit.object) ?? null : null;
      c.userData.target = b;
      ray.visible = true;
      ray.scale.z = hit ? hit.distance : RAY_LEN;
      dot.visible = !!hit;
      if (hit) dot.position.set(0, 0, -hit.distance);
      if (b) hovered.add(b);
    }
    for (const b of buttons) {
      const h = hovered.has(b);
      if (h === b.hover) continue;
      b.hover = h;
      b.mesh.scale.setScalar(h ? 1.08 : 1);
      drawBtn(b);
    }
  };

  // Quest kontroller tugmalari (xr-standard): 5 — B/Y (chiqish), axes[2] — stik (sahna almashtirish).
  let exitHeld = false;
  let stickHeld = false;
  const pollPads = () => {
    const xs = renderer.xr.getSession();
    if (!xs) return;
    let exitNow = false;
    let stick = 0;
    for (const src of xs.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      if (gp.buttons[5]?.pressed) exitNow = true;
      const x = gp.axes[2] ?? 0;
      if (Math.abs(x) > Math.abs(stick)) stick = x;
    }
    if (exitNow && !exitHeld) exit();
    exitHeld = exitNow;
    const stickNow = Math.abs(stick) > 0.7;
    if (stickNow && !stickHeld) go(stick > 0 ? index + 1 : index - 1);
    if (Math.abs(stick) < 0.3) stickHeld = false;
    else if (stickNow) stickHeld = true;
  };

  drawCaption(0);
  go(0);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, clock.getDelta());
    aim();
    pollPads();
    if (pending && brightness <= 0.02) {
      const tx = pending;
      pending = null;
      screenMat.map = tx;
      screenMat.needsUpdate = true;
      const img = tx.image as { width: number; height: number };
      const old = screenGeo;
      screenGeo = makeScreen(THREE, img.width / img.height);
      screen.geometry = screenGeo;
      old.dispose();
      shown = index;
      drawCaption(index);
      target = 1;
    }
    brightness += (target - brightness) * (1 - Math.exp(-dt * 9));
    if (target === 0 && brightness < 0.02) brightness = 0;
    screenMat.color.setScalar(shown < 0 ? 0 : brightness);
    renderer.render(scene, renderer.xr.getCamera());
  });

  session.addEventListener("end", () => {
    ended = true;
    token++;
    renderer.setAnimationLoop(null);
    controllers.forEach((c) => scene.remove(c));
    for (const b of buttons) {
      b.tex.dispose();
      (b.mesh.material as THREE_NS.Material).dispose();
    }
    btnGeo.dispose();
    dotGeo.dispose();
    dotMat.dispose();
    for (const p of cache.values()) void p.then((tx) => tx.dispose()).catch(() => {});
    cache.clear();
    [floorGeo, ringGeo, screenGeo, capGeo, rayGeo].forEach((g) => g.dispose());
    [floorMat, ringMat, screenMat, capMat, rayMat].forEach((m) => m.dispose());
    capTex.dispose();
    renderer.dispose();
  });

  await renderer.xr.setSession(session as unknown as Parameters<typeof renderer.xr.setSession>[0]);
}

/** Ichkaridan ko'riladigan silindr bo'lagi: markazi -Z yo'nalishida, balandligi rasm nisbatiga mos. */
function makeScreen(THREE: typeof THREE_NS, aspect: number) {
  const height = Math.min(4.2, (RADIUS * ARC) / aspect);
  const arc = (height * aspect) / RADIUS;
  const g = new THREE.CylinderGeometry(RADIUS, RADIUS, height, 96, 1, true, Math.PI - arc / 2, arc);
  g.scale(-1, 1, 1); // ichki tomondan to'g'ri (ko'zgusiz) ko'rinishi uchun
  return g;
}
