import {
  CanvasTexture,
  SRGBColorSpace,
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Group,
  Mesh,
  MeshStandardMaterial,
  DirectionalLight,
  HemisphereLight,
  SphereGeometry,
  CylinderGeometry,
  PlaneGeometry,
  TorusGeometry,
  InstancedMesh,
  Object3D,
  Color,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

function texture(width, height, paint) {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  paint(sheet.getContext("2d"));
  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function leather(ctx) {
  ctx.fillStyle = "#bd1027";
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 42000; i++) {
    ctx.fillStyle = i % 2 ? "#ffb08524" : "#380a1830";
    ctx.fillRect(Math.random() * 1024, Math.random() * 512, 2, 1);
  }
  ctx.fillStyle = "#520819";
  ctx.fillRect(0, 254, 1024, 4);
  ctx.setLineDash([8, 4.8]);
  for (const row of [-3, -2, -1, 1, 2, 3]) {
    const y = 256 + row * 7;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#5f0916";
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#fff2cb";
    ctx.stroke();
  }
}

function willow(ctx) {
  ctx.fillStyle = "#fbd59a";
  ctx.fillRect(0, 0, 256, 1024);
  for (let x = 6; x < 256; x += 12) {
    ctx.fillStyle = "#99531645";
    ctx.fillRect(x, 0, 1 + Math.random(), 1024);
  }
  ctx.fillStyle = "#072a32";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(256, 0);
  ctx.lineTo(256, 440);
  ctx.lineTo(0, 560);
  ctx.fill();
  ctx.fillStyle = "#bcff43";
  ctx.font = "italic 900 128px sans-serif";
  ctx.translate(174, 410);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("CP", 0, 0);
  for (const x of [-173, -210]) {
    ctx.save();
    ctx.transform(1, 0, 0.45, 1, 0, 0);
    ctx.fillRect(x, -174, 21, 256);
    ctx.restore();
  }
}

export function createEquipment(canvas, context) {
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-3, 3, 2, -2, 0.1, 20);
  camera.position.z = 7;
  const bat = new Group();
  scene.add(bat);
  const blade = texture(256, 1024, willow);
  const cover = texture(1024, 512, leather);
  function add(parent, geometry, options) {
    const mesh = new Mesh(geometry, new MeshStandardMaterial(options));
    parent.add(mesh);
    return mesh;
  }
  add(bat, new RoundedBoxGeometry(0.9, 3.26, 0.32, 4, 0.105), { color: 0xe2a568 }).position.y =
    -0.6;
  add(bat, new PlaneGeometry(0.82, 3.07), { map: blade }).position.set(0, -0.6, 0.162);
  add(bat, new CylinderGeometry(0.14, 0.17, 1.66, 32), { color: 0x102831 }).position.y = 1.78;
  const grip = new InstancedMesh(
    new TorusGeometry(0.158, 0.018, 6, 26),
    new MeshStandardMaterial(),
    24,
  );
  const ring = new Object3D();
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < grip.count; i++) {
    ring.position.y = 1.06 + i * 0.065;
    ring.scale.setScalar(1 - i * 0.006);
    ring.updateMatrix();
    grip.setMatrixAt(i, ring.matrix);
    grip.setColorAt(i, new Color(i % 10 < 2 ? 0xbfff42 : 0x246058));
  }
  bat.add(grip);
  const ball = add(scene, new SphereGeometry(1.02, 64, 48), {
    map: cover,
    bumpMap: cover,
    bumpScale: 0.012,
    roughness: 0.38,
  });
  scene.add(new HemisphereLight(0xfffaff, 0x664345, 1.55));
  const key = new DirectionalLight(0xffedcb, 2.6);
  key.position.set(-3, 5, 3);
  scene.add(key);
  const rim = new DirectionalLight(0xcbffcb, 4);
  rim.position.set(3, 3, -2);
  scene.add(rim);
  return {
    draw(t, pointer) {
      bat.rotation.set(-0.14, 0.34 + pointer * 0.6, -0.88 + Math.sin(t * 0.7) * 0.045, "ZXY");
      bat.position.set(-0.62, 0.04, -0.6);
      ball.position.set(0.81 + pointer * 0.28, -0.38 + 0.11 * Math.sin(t * 1.5), 0.85);
      ball.rotation.set(
        0.35 * Math.cos(t * 0.9),
        t * 0.34,
        0.78 + pointer + Math.sin(t * 0.67) * 0.2,
        "ZXY",
      );
      const width = Math.min(960, Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
      if (width && width !== canvas.width)
        renderer.setSize(width, Math.round((width * 2) / 3), false);
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse((item) => {
        if (item.isMesh) {
          item.geometry.dispose();
          item.material.dispose();
        }
      });
      grip.dispose();
      blade.dispose();
      cover.dispose();
      renderer.dispose();
    },
  };
}
