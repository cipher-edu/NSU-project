"use client";

// Kampus sayohatining VR rejimi (WebXR `immersive-vr`): Meta Quest 2/3/Pro brauzeri va boshqa WebXR shlemlar.
// Renderlar tekis (360° emas), shuning uchun ular foydalanuvchi oldidagi katta egilgan ekranda ko'rsatiladi.
// Boshqaruv: o'ng kontroller / o'ng qo'l chimdish — keyingi sahna, chap — oldingi. Chiqish — shlemning Meta tugmasi.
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

export default function VrTour() {
  const { t } = useI18n();
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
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
    if (!xr || busy) return;
    setBusy(true);
    setError(false);
    let session: XRSessionLike;
    try {
      // requestSession foydalanuvchi bosishi ichida birinchi bo'lib chaqiriladi (transient activation talabi).
      session = await xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
      });
    } catch {
      setBusy(false);
      setError(true);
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
      setError(true);
      void session.end().catch(() => {});
    }
  };

  if (!supported) return null;
  return (
    <>
      <button type="button" className="btn btn--glass" onClick={enter} disabled={busy}>
        <span aria-hidden="true">◎</span> {t["journey.vr.enter"]}
      </button>
      {error && (
        <span role="status" className="vr-error">
          {t["journey.vr.error"]}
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
  caption.position.set(0, 0.85, -2.1);
  caption.rotation.x = -0.45;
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

  // Kontrollerlar va qo'llar: nur chizig'i + select hodisasi.
  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const rayMat = new THREE.LineBasicMaterial({ color: 0x7fd1a8, transparent: true, opacity: 0.7 });
  const controllers = [0, 1].map((n) => {
    const c = renderer.xr.getController(n);
    const ray = new THREE.Line(rayGeo, rayMat);
    ray.scale.z = 1.5;
    c.add(ray);
    c.addEventListener("connected", (e) => {
      const data = (e as unknown as { data?: { handedness?: string; hand?: unknown } }).data;
      c.userData.handedness = data?.handedness ?? "none";
      ray.visible = !data?.hand; // qo'l kuzatuvida nur ko'rsatilmaydi
    });
    c.addEventListener("disconnected", () => {
      c.userData.handedness = undefined;
    });
    c.addEventListener("select", () => go(c.userData.handedness === "left" ? index - 1 : index + 1));
    scene.add(c);
    return c;
  });

  drawCaption(0);
  go(0);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, clock.getDelta());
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
    token++;
    renderer.setAnimationLoop(null);
    controllers.forEach((c) => scene.remove(c));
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
