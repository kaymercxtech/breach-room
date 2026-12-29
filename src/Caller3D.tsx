import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, type VRM } from "@pixiv/three-vrm";
import { voiceLevel } from "./phone";

// The caller: an original character made in VRoid Studio. Loaded once, then reused from screen to screen.
let loading: Promise<VRM> | undefined;
const load = () => (loading ??= (async () => {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const vrm = (await loader.loadAsync("/hacker.vrm")).userData.vrm as VRM;
  vrm.scene.traverse((o) => {
    o.frustumCulled = false;
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // The coat's top, and the skin under it, are coloured dark to make a high black collar.
    for (const m of [mesh.material].flat() as (THREE.Material & { color?: THREE.Color; shadeColorFactor?: THREE.Color })[]) {
      if (!/005_01_Tops|002_04_Tops|Body_00_SKIN/.test(m.name)) continue;
      m.color?.set("#171a21");
      m.shadeColorFactor?.set("#07080b");
    }
  });
  const arm = (side: "left" | "right", z: number) => { const b = vrm.humanoid.getNormalizedBoneNode(`${side}UpperArm`); if (b) b.rotation.z = z; };
  arm("left", -1.25); arm("right", 1.25);
  return vrm;
})().catch((e) => { loading = undefined; throw e; }));

export default function Caller3D({ tense, onReady }: { tense?: boolean; onReady: (ready: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mood = useRef(false);
  mood.current = !!tense;
  useEffect(() => {
    let renderer: THREE.WebGLRenderer, frame = 0, stopped = false;
    const canvas = ref.current!;
    const start = async () => {
      // A new canvas context each time; a browser with no WebGL throws here and keeps the drawing.
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      const vrm = await load();
      if (stopped) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      const scene = new THREE.Scene();
      const key = new THREE.DirectionalLight("#fff0dc", 1.9); key.position.set(0.8, 1.6, 1.2);
      const rim = new THREE.DirectionalLight("#25e08a", 0.45); rim.position.set(-1.5, 1.2, -0.6);
      scene.add(new THREE.HemisphereLight("#ffffff", "#2a2230", 0.75), key, rim, vrm.scene);
      vrm.scene.updateMatrixWorld(true);
      const head = vrm.humanoid.getRawBoneNode("head")!.getWorldPosition(new THREE.Vector3());
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
      camera.position.set(0.02, head.y + 0.02, 0.92);
      camera.lookAt(0, head.y, 0);
      if (vrm.lookAt) vrm.lookAt.target = camera;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const clock = new THREE.Clock();
      let t = 0, mouth = 0, anger = 0, shown = false;
      const draw = () => {
        frame = requestAnimationFrame(draw);
        const dt = Math.min(clock.getDelta(), 0.05);
        t += dt;
        const { clientWidth: w, clientHeight: h } = canvas.parentElement!;
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        const loud = Math.min(1, voiceLevel() * 9);
        mouth += ((loud < 0.07 ? 0 : loud) - mouth) * 0.5;
        anger += ((mood.current ? 1 : 0) - anger) * dt * 0.6;
        const face = vrm.expressionManager!;
        face.setValue("aa", mouth * 0.8 * (0.65 + 0.35 * Math.abs(Math.sin(t * 11))));
        face.setValue("ih", mouth * 0.3 * Math.abs(Math.sin(t * 7 + 1)));
        face.setValue("ou", mouth * 0.25 * Math.abs(Math.sin(t * 5 + 2)));
        face.setValue("blink", t % 3.4 < 0.13 ? 1 : 0);
        face.setValue("relaxed", 0.35 * (1 - anger));
        face.setValue("angry", 0.55 * anger);
        if (!still) {
          vrm.humanoid.getNormalizedBoneNode("head")?.rotation.set(0.05 * anger + Math.sin(t * 2.1) * 0.025 + mouth * 0.02, Math.sin(t * 1.1) * 0.09, Math.sin(t * 1.6) * 0.035);
          const spine = vrm.humanoid.getNormalizedBoneNode("spine");
          if (spine) spine.rotation.x = Math.sin(t * 1.8) * 0.012;
        }
        vrm.update(dt);
        renderer.render(scene, camera);
        if (!shown) { shown = true; onReady(true); }
      };
      draw();
    };
    start().catch((e) => console.warn("3D caller not shown", e));
    return () => { stopped = true; cancelAnimationFrame(frame); renderer?.dispose(); onReady(false); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
