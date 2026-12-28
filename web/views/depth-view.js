import * as THREE from '../vendor/three.module.js';

const COLORS = {
  paper: 0xF7F4EE,
  ink: 0x1B1B1B,
  accent: 0xB23A2E,
  grey: 0x5C554B,
  line: 0x8C8377
};
let HEX = { paper: '#F7F4EE', ink: '#1B1B1B', grey: '#5C554B' };
let SIDE = '#FBF8F2';

function hexToNumber(value) {
  return parseInt(value.replace('#', ''), 16);
}

export function setDepthTheme(theme) {
  COLORS.paper = hexToNumber(theme.paper);
  COLORS.ink = hexToNumber(theme.ink);
  COLORS.accent = hexToNumber(theme.accent);
  COLORS.grey = hexToNumber(theme.grey);
  COLORS.line = hexToNumber(theme.line);
  HEX = { paper: theme.paper, ink: theme.ink, grey: theme.grey };
  SIDE = theme.side;
}

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Helvetica Neue", Arial, sans-serif';
const LEVEL_X = [0, 660, 1320];
const LEVEL_Z = [0, -160, -320];
const GAP = 112;
const BOX_DEPTH = 26;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createDepthView(container, data) {
  const root = el('div', 'depth-root');
  const canvasHost = el('div', 'depth-canvas');
  root.append(canvasHost);

  const titleBlock = el('div', 'depth-title');
  titleBlock.append(el('h1', null, data.title), el('p', null, data.subtitle));
  root.append(titleBlock);

  const caption = el('div', 'depth-caption');
  const breadcrumb = el('p', 'depth-breadcrumb', 'Vista general');
  const hint = el('p', 'depth-hint', 'Haz clic en un recuadro para entrar en su rama.');
  caption.append(breadcrumb, hint);
  root.append(caption);

  const detailButton = el('button', 'depth-detail', 'Detalle');
  detailButton.type = 'button';
  detailButton.hidden = true;
  root.append(detailButton);

  container.replaceChildren(root);

  // ---- modal ----
  const modal = document.createElement('dialog');
  modal.className = 'depth-modal';
  modal.setAttribute('aria-labelledby', 'depth-modal-title');
  modal.setAttribute('closedby', 'any');
  const closeForm = document.createElement('form');
  closeForm.method = 'dialog';
  const closeButton = el('button', 'depth-modal-close', '×');
  closeButton.type = 'submit';
  closeButton.setAttribute('aria-label', 'Cerrar');
  closeButton.setAttribute('autofocus', '');
  closeForm.append(closeButton);
  const kicker = el('p', 'depth-modal-kicker', 'Definición');
  const modalTitle = el('h2');
  modalTitle.id = 'depth-modal-title';
  const modalDef = el('p', 'depth-modal-def');
  const modalQuote = el('blockquote', 'depth-modal-quote');
  modalQuote.hidden = true;
  const modalCite = el('p', 'depth-modal-cite');
  modal.append(closeForm, kicker, modalTitle, modalDef, modalQuote, modalCite);
  document.body.append(modal);

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  canvasHost.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.paper);
  scene.add(new THREE.AmbientLight(0xffffff, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(900, 1200, 1600);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35);
  fill.position.set(-800, -400, 600);
  scene.add(fill);

  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const parents = new Map();
  for (const edge of data.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (from && to && to.level === 1 && from.level === 0) parents.set(to.id, from.id);
    if (from && to && to.level >= 2 && from.level === 1) parents.set(to.id, from.id);
  }
  const childrenOf = (id) => data.nodes.filter((node) => parents.get(node.id) === id);

  const measureCanvas = document.createElement('canvas');
  const measureContext = measureCanvas.getContext('2d');

  function wrapLines(text, maxWidth, font) {
    measureContext.font = font;
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureContext.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function textTexture(lines, width, height, level) {
    const scale = 3;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    context.scale(scale, scale);

    const isRoot = level === 0;
    context.fillStyle = isRoot ? HEX.ink : HEX.paper;
    context.fillRect(0, 0, width, height);

    const size = level === 0 ? 34 : level === 1 ? 30 : 26;
    const weight = level === 2 ? 500 : 700;
    const family = level === 0 ? SERIF : SANS;
    context.fillStyle = isRoot ? HEX.paper : HEX.ink;
    context.font = `${weight} ${size}px ${family}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    const lineHeight = size * 1.2;
    const startY = height / 2 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      context.fillText(line, width / 2, startY + index * lineHeight);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 64;
  {
    const context = shadowCanvas.getContext('2d');
    const gradient = context.createRadialGradient(64, 32, 4, 64, 32, 62);
    gradient.addColorStop(0, 'rgba(27, 27, 27, 0.45)');
    gradient.addColorStop(1, 'rgba(27, 27, 27, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 64);
  }
  const SHADOW_TEXTURE = new THREE.CanvasTexture(shadowCanvas);

  const resources = [];

  function makeBox(node, width, height, lines) {
    const geometry = new THREE.BoxGeometry(width, height, BOX_DEPTH);
    const frontTexture = textTexture(lines, width, height, node.level);
    const front = new THREE.MeshBasicMaterial({
      map: frontTexture,
      transparent: true,
      opacity: 1
    });
    const sideColor = node.level === 0 ? COLORS.ink : hexToNumber(SIDE);
    const sides = new THREE.MeshStandardMaterial({
      color: sideColor,
      roughness: 0.92,
      metalness: 0,
      transparent: true,
      opacity: 1
    });
    const materials = [sides, sides, sides, sides, front, sides];
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.userData.nodeId = node.id;

    const edgeGeometry = new THREE.EdgesGeometry(geometry, 25);
    const edgeMaterial = new THREE.LineBasicMaterial({
      color: node.level === 0 ? COLORS.paper : COLORS.ink,
      transparent: true,
      opacity: 0.95
    });
    const edgeLines = new THREE.LineSegments(edgeGeometry, edgeMaterial);
    mesh.add(edgeLines);

    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: SHADOW_TEXTURE,
      transparent: true,
      opacity: 0.35,
      depthWrite: false
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.2, 52), shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, -height / 2 - 8, 4);
    shadow.userData.shadow = true;
    shadow.renderOrder = -1;
    mesh.add(shadow);

    resources.push(geometry, edgeGeometry, frontTexture, front, sides, edgeMaterial, shadowMaterial, shadow.geometry);
    return { mesh, materials: [front, sides], edgeMaterial };
  }

  // ---- layout ----
  const level1 = data.nodes.filter((node) => node.level === 1);
  const leafSlots = [];
  for (const parent of level1) {
    for (const child of childrenOf(parent.id)) leafSlots.push(child);
  }
  const leafY = new Map();
  leafSlots.forEach((node, index) => {
    leafY.set(node.id, (index - (leafSlots.length - 1) / 2) * GAP);
  });
  const parentY = new Map();
  for (const parent of level1) {
    const kids = childrenOf(parent.id);
    const values = kids.map((child) => leafY.get(child.id));
    parentY.set(parent.id, values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1));
  }
  const rootY = level1.reduce((sum, node) => sum + parentY.get(node.id), 0) / Math.max(level1.length, 1);

  const positions = new Map();
  const sizes = new Map();
  positions.set('colonialidad', new THREE.Vector3(LEVEL_X[0], rootY, LEVEL_Z[0]));
  for (const node of level1) {
    positions.set(node.id, new THREE.Vector3(LEVEL_X[1], parentY.get(node.id), LEVEL_Z[1]));
  }
  for (const node of leafSlots) {
    positions.set(node.id, new THREE.Vector3(LEVEL_X[2], leafY.get(node.id), LEVEL_Z[2]));
  }
  for (const node of data.nodes) {
    const width = node.level === 0 ? 330 : node.level === 1 ? 310 : 300;
    const size = node.level === 0 ? 34 : node.level === 1 ? 30 : 26;
    const font = `${node.level === 2 ? 500 : 700} ${size}px ${node.level === 0 ? SERIF : SANS}`;
    const lines = wrapLines(node.label, width - 44, font);
    const height = Math.max(76, lines.length * size * 1.2 + 34);
    sizes.set(node.id, { width, height, lines });
  }

  const boxes = new Map();
  const boxMeshes = [];
  const edgeMaterials = [];
  const edgeLabels = [];
  const edges = [];
  const graph = new THREE.Group();
  scene.add(graph);

  for (const node of data.nodes) {
    const size = sizes.get(node.id);
    const box = makeBox(node, size.width, size.height, size.lines);
    box.mesh.position.copy(positions.get(node.id));
    graph.add(box.mesh);
    boxes.set(node.id, box);
    boxMeshes.push(box.mesh);
  }

  function edgeSprite(text) {
    const scale = 3;
    const size = 22;
    measureContext.font = `600 ${size}px ${SANS}`;
    const width = Math.ceil(measureContext.measureText(text).width + 28);
    const height = 36;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.fillStyle = HEX.paper;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = HEX.line;
    context.lineWidth = 1;
    context.strokeRect(0.5, 0.5, width - 1, height - 1);
    context.fillStyle = HEX.ink;
    context.font = `600 ${size}px ${SANS}`;
    context.textBaseline = 'middle';
    context.fillText(text, 14, height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 1, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(width * 1.12, height * 1.12, 1);
    sprite.renderOrder = 30;
    resources.push(texture, material);
    return sprite;
  }

  function makeEdgeMaterial() {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(COLORS.line) },
        uOpacity: { value: 0.95 },
        uActive: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uOpacity;
        uniform float uActive;
        uniform vec3 uColor;
        void main() {
          float p = fract(vUv.x * 7.0 - uTime * 0.45);
          float dash = smoothstep(0.0, 0.05, p) * (1.0 - smoothstep(0.18, 0.26, p));
          float alpha = uOpacity * (0.62 + 0.38 * dash * uActive);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });
    resources.push(material);
    return material;
  }

  for (const edge of data.edges) {
    const fromPos = positions.get(edge.from);
    const toPos = positions.get(edge.to);
    const fromSize = sizes.get(edge.from);
    const toSize = sizes.get(edge.to);
    if (!fromPos || !toPos || !fromSize || !toSize) continue;

    const start = new THREE.Vector3(fromPos.x + fromSize.width / 2, fromPos.y, fromPos.z + 6);
    const end = new THREE.Vector3(toPos.x - toSize.width / 2, toPos.y, toPos.z + 6);
    const dx = end.x - start.x;
    const curve = new THREE.CubicBezierCurve3(
      start,
      new THREE.Vector3(start.x + dx * 0.48, start.y, start.z),
      new THREE.Vector3(end.x - dx * 0.48, end.y, end.z),
      end
    );
    const geometry = new THREE.TubeGeometry(curve, 48, 2.1, 6, false);
    const material = makeEdgeMaterial();
    edgeMaterials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 5;
    graph.add(mesh);
    resources.push(geometry);

    if (edge.label) {
      const labelPosition = curve.getPoint(0.5);
      const sprite = edgeSprite(edge.label);
      sprite.position.set(labelPosition.x, labelPosition.y + 32, labelPosition.z + 14);
      graph.add(sprite);
      edgeLabels.push({ id: edge.id, sprite, from: edge.from, to: edge.to });
    }
    edges.push({ id: edge.id, from: edge.from, to: edge.to, mesh, material });
  }

  // ---- cámara ----
  const camera = new THREE.PerspectiveCamera(36, 1, 10, 12000);
  const VIEW_DIR = new THREE.Vector3(0.16, 0.18, 1).normalize();
  const target = new THREE.Vector3();
  let cameraAnimation = null;

  function boundsOf(ids) {
    const box = new THREE.Box3();
    for (const id of ids) {
      const position = positions.get(id);
      const size = sizes.get(id);
      if (!position || !size) continue;
      box.expandByPoint(new THREE.Vector3(position.x - size.width / 2, position.y - size.height / 2, position.z));
      box.expandByPoint(new THREE.Vector3(position.x + size.width / 2, position.y + size.height / 2, position.z + BOX_DEPTH));
    }
    return box;
  }

  function cameraPose(box, padding = 1.12) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const distance = Math.max(
      size.y / (2 * Math.tan(vFov / 2)),
      size.x / (2 * Math.tan(hFov / 2))
    ) * padding + size.z * 0.5;
    return {
      position: center.clone().add(VIEW_DIR.clone().multiplyScalar(distance)),
      target: center
    };
  }

  function flyTo(pose, duration = 900) {
    cameraAnimation = {
      fromPosition: camera.position.clone(),
      fromTarget: target.clone(),
      toPosition: pose.position,
      toTarget: pose.target,
      start: performance.now(),
      duration
    };
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  // ---- foco ----
  let focusedId = null;
  let focusedIds = null;

  function ancestorsOf(id) {
    const result = new Set();
    let current = id;
    while (current) {
      result.add(current);
      current = parents.get(current);
    }
    return result;
  }

  function descendantsOf(id) {
    const result = new Set([id]);
    const stack = [id];
    while (stack.length) {
      const current = stack.pop();
      for (const child of childrenOf(current)) {
        result.add(child.id);
        stack.push(child.id);
      }
    }
    return result;
  }

  function setOpacity(mesh, value) {
    for (const material of mesh.material) {
      material.transparent = true;
      material.opacity = value;
    }
    for (const child of mesh.children) {
      if (child.material && !child.userData.shadow) {
        child.material.transparent = true;
        child.material.opacity = Math.min(value, 0.9);
      }
    }
  }

  function collapsedOverview() {
    return container.clientWidth < 700 && !focusedId;
  }

  function applySceneVisibility() {
    const collapsed = collapsedOverview();
    for (const node of data.nodes) {
      const box = boxes.get(node.id);
      if (box) box.mesh.visible = !collapsed || node.level < 2;
    }
    for (const edge of edges) {
      const to = byId.get(edge.to);
      edge.mesh.visible = !collapsed || to.level === 1;
    }
    for (const label of edgeLabels) {
      const to = byId.get(label.to);
      label.sprite.visible = !collapsed || to.level === 1;
    }
  }

  function visibleIds() {
    const collapsed = collapsedOverview();
    return data.nodes.filter((node) => !collapsed || node.level < 2).map((node) => node.id);
  }

  function openDetail(id) {
    const node = byId.get(id);
    const detail = node?.details;
    if (!detail) return;
    modalTitle.textContent = node.label;
    modalDef.textContent = detail.definition;
    modalCite.textContent = detail.citation;
    if (detail.quote) {
      modalQuote.textContent = `“${detail.quote}”`;
      modalQuote.hidden = false;
    } else {
      modalQuote.hidden = true;
    }
    if (!modal.open) modal.showModal();
  }

  function focus(id) {
    focusedId = id;
    applySceneVisibility();
    const node = byId.get(id);
    if (!node) return;

    const path = ancestorsOf(id);
    const subtree = descendantsOf(id);
    const relevant = new Set([...path, ...subtree]);

    for (const [nodeId, box] of boxes) {
      const active = relevant.has(nodeId);
      setOpacity(box.mesh, active ? 1 : 0.12);
      const isPath = path.has(nodeId);
      box.edgeMaterial.color.setHex(isPath ? COLORS.accent : COLORS.ink);
      box.edgeMaterial.opacity = active ? 1 : 0.12;
      box.mesh.position.z = positions.get(nodeId).z + (nodeId === id ? 42 : 0);
    }
    for (const edge of edges) {
      const inPath = path.has(edge.to) && path.has(edge.from);
      const inSubtree = subtree.has(edge.from) && subtree.has(edge.to);
      const active = inPath || inSubtree;
      edge.material.uniforms.uActive.value = active ? 1 : 0;
      edge.material.uniforms.uOpacity.value = active ? 0.95 : 0.08;
      edge.material.uniforms.uColor.value.setHex(inPath ? COLORS.accent : COLORS.ink);
    }
    for (const label of edgeLabels) {
      const active = (path.has(label.to) && path.has(label.from))
        || (subtree.has(label.from) && subtree.has(label.to));
      label.sprite.material.opacity = active ? 0.95 : 0.06;
    }

    focusedIds = subtree;
    flyTo(cameraPose(boundsOf([...subtree]), container.clientWidth < 700 ? 1.08 : 1.18));
    breadcrumb.textContent = id === 'colonialidad' ? 'Vista general' : `Todo / ${node.label}`;
    detailButton.hidden = id === 'colonialidad';
  }

  function reset() {
    focusedId = null;
    focusedIds = null;
    applySceneVisibility();
    for (const [nodeId, box] of boxes) {
      setOpacity(box.mesh, 1);
      box.edgeMaterial.color.setHex(nodeId === 'colonialidad' ? COLORS.paper : COLORS.ink);
      box.edgeMaterial.opacity = 0.95;
      box.mesh.position.z = positions.get(nodeId).z;
    }
    for (const edge of edges) {
      edge.material.uniforms.uActive.value = 0;
      edge.material.uniforms.uOpacity.value = 0.95;
      edge.material.uniforms.uColor.value.setHex(COLORS.line);
    }
    for (const label of edgeLabels) label.sprite.material.opacity = 0.95;
    flyTo(cameraPose(boundsOf(visibleIds()), container.clientWidth < 700 ? 1.06 : 1.1));
    breadcrumb.textContent = 'Vista general';
    detailButton.hidden = true;
  }

  // ---- interacción ----
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null;
  let downPoint = null;

  function pointerToNdc(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function pick(event) {
    pointerToNdc(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(boxMeshes, false);
    return hits[0]?.object?.userData?.nodeId || null;
  }

  function onPointerMove(event) {
    if (focusedId) return;
    const id = pick(event);
    if (id !== hovered) {
      hovered = id;
      renderer.domElement.style.cursor = id ? 'pointer' : 'default';
      for (const [nodeId, box] of boxes) {
        box.edgeMaterial.color.setHex(
          nodeId === id ? COLORS.accent : nodeId === 'colonialidad' ? COLORS.paper : COLORS.ink
        );
      }
    }
  }

  function onPointerDown(event) {
    downPoint = { x: event.clientX, y: event.clientY, t: performance.now() };
  }

  function onPointerUp(event) {
    if (!downPoint) return;
    const distance = Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y);
    const elapsed = performance.now() - downPoint.t;
    downPoint = null;
    if (distance > 10 || elapsed > 700) return;
    const id = pick(event);
    if (id) {
      if (id === focusedId) reset();
      else focus(id);
    } else if (focusedId) {
      reset();
    }
  }

  function onDoubleClick(event) {
    const id = pick(event);
    if (id) openDetail(id);
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('dblclick', onDoubleClick);

  function onDetailClick() {
    if (focusedId) openDetail(focusedId);
  }
  detailButton.addEventListener('click', onDetailClick);

  function onModalClick(event) {
    if (event.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right
      && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (!inside) modal.close();
  }
  modal.addEventListener('click', onModalClick);

  // ---- render y tamaño ----
  function fit() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const padding = container.clientWidth < 700 ? 1.06 : 1.1;
    if (focusedIds) {
      flyTo(cameraPose(boundsOf([...focusedIds]), padding), 300);
    } else {
      const pose = cameraPose(boundsOf(visibleIds()), padding);
      camera.position.copy(pose.position);
      target.copy(pose.target);
      camera.lookAt(target);
    }
  }

  const resizeObserver = new ResizeObserver(fit);
  resizeObserver.observe(container);

  applySceneVisibility();
  fit();
  const initialPose = cameraPose(boundsOf(visibleIds()), container.clientWidth < 700 ? 1.06 : 1.1);
  camera.position.copy(initialPose.position);
  target.copy(initialPose.target);
  camera.lookAt(target);

  const focusParam = new URLSearchParams(location.search).get('focus');
  if (focusParam && byId.has(focusParam)) focus(focusParam);

  let frameId = 0;
  let disposed = false;

  function animate(now) {
    if (disposed) return;
    const time = now / 1000;
    if (cameraAnimation) {
      const raw = Math.min((now - cameraAnimation.start) / cameraAnimation.duration, 1);
      const k = easeInOut(raw);
      camera.position.lerpVectors(cameraAnimation.fromPosition, cameraAnimation.toPosition, k);
      target.lerpVectors(cameraAnimation.fromTarget, cameraAnimation.toTarget, k);
      camera.lookAt(target);
      if (raw >= 1) cameraAnimation = null;
    } else {
      camera.lookAt(target);
    }
    for (const material of edgeMaterials) material.uniforms.uTime.value = time;
    renderer.render(scene, camera);
    frameId = requestAnimationFrame(animate);
  }

  frameId = requestAnimationFrame(animate);

  return {
    canvas: renderer.domElement,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      detailButton.removeEventListener('click', onDetailClick);
      modal.removeEventListener('click', onModalClick);
      if (modal.open) modal.close();
      modal.remove();
      for (const resource of resources) resource.dispose?.();
      SHADOW_TEXTURE.dispose();
      renderer.dispose();
      root.remove();
    }
  };
}
