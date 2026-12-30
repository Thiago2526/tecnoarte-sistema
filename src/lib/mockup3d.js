import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// ---------------------------------------------------------------- produtos (medidas em mm)
const rectShape = (w, h, r = 0) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2)
  if (!r) { s.moveTo(x, y); s.lineTo(-x, y); s.lineTo(-x, -y); s.lineTo(x, -y); s.closePath(); return s }
  s.moveTo(x + r, y); s.lineTo(-x - r, y); s.absarc(-x - r, y + r, r, -Math.PI / 2, 0); s.lineTo(-x, -y - r); s.absarc(-x - r, -y - r, r, 0, Math.PI / 2)
  s.lineTo(x + r, -y); s.absarc(x + r, -y - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5)
  return s
}
const ellipse = (w, h) => { const s = new THREE.Shape(); s.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2); return s }
const shirt = () => {
  const s = new THREE.Shape()
  s.moveTo(-235, -340); s.quadraticCurveTo(0, -352, 235, -340); s.lineTo(240, 130)
  s.lineTo(330, 60); s.quadraticCurveTo(385, 110, 400, 150); s.quadraticCurveTo(310, 290, 200, 325); s.lineTo(95, 350)
  s.quadraticCurveTo(0, 250, -95, 350); s.lineTo(-200, 325); s.quadraticCurveTo(-310, 290, -400, 150); s.quadraticCurveTo(-385, 110, -330, 60); s.lineTo(-240, 130); s.closePath()
  return s
}
const line = (a, b, h) => (y) => a + (b - a) * y / h

export const PRODUCTS = [
  { id: 'caneca', name: 'Caneca 325 ml', kind: 'wrap', h: 95, r: () => 41, wall: 3.5, handle: { y0: 20, y1: 76, out: 32, t: 6 }, area: { w: 200, h: 88 }, y0: 3.5, color: '#ffffff', twoTone: true, tip: 'Área de 20 × 8,8 cm, padrão de caneca para sublimação.' },
  { id: 'xicara', name: 'Xícara com pires', kind: 'wrap', h: 62, r: (y) => 24 + 20 * Math.pow(y / 62, 0.6), wall: 3, handle: { y0: 20, y1: 50, out: 21, t: 4 }, saucer: 72, area: { w: 120, h: 36 }, y0: 17, color: '#ffffff', twoTone: true },
  { id: 'copo', name: 'Copo térmico', kind: 'wrap', h: 165, r: line(34, 44, 165), wall: 2.5, lid: true, area: { w: 150, h: 110 }, y0: 24, color: '#1f2937', metal: true, engrave: '#d5d9de' },
  { id: 'garrafa', name: 'Garrafa / squeeze', kind: 'wrap', h: 215, r: (y) => y > 180 ? 36 - 14 * Math.pow((y - 180) / 35, 1.5) : 36, wall: 2, cap: true, area: { w: 160, h: 130 }, y0: 24, color: '#1d4ed8', metal: true, engrave: '#d5d9de' },
  { id: 'longdrink', name: 'Copo long drink', kind: 'wrap', h: 150, r: line(26, 33, 150), wall: 2, area: { w: 130, h: 100 }, y0: 25, color: '#f43f5e', glass: true },
  { id: 'camiseta', name: 'Camiseta', kind: 'flat', shape: shirt, w: 800, h: 700, t: 26, area: { w: 280, h: 360 }, cy: -40, color: '#ffffff', cloth: true, tip: 'Estampa de até 28 × 36 cm na frente.' },
  { id: 'ecobag', name: 'Ecobag', kind: 'flat', shape: () => rectShape(350, 400, 8), w: 350, h: 400, t: 14, straps: true, area: { w: 280, h: 300 }, cy: -20, color: '#efe6d2', cloth: true },
  { id: 'azulejo', name: 'Azulejo', kind: 'flat', shape: (w, h) => rectShape(w, h, 2), w: 150, h: 150, t: 6, full: true, resize: true, color: '#ffffff' },
  { id: 'placa', name: 'Placa em MDF / acrílico', kind: 'flat', shape: (w, h) => rectShape(w, h, 6), w: 200, h: 140, t: 3, full: true, resize: true, color: '#d9b382', engrave: '#4a2a12' },
  { id: 'redonda', name: 'Placa redonda / porta-copo', kind: 'flat', shape: ellipse, w: 95, h: 95, t: 3, full: true, resize: true, color: '#d9b382', engrave: '#4a2a12' },
  { id: 'chaveiro', name: 'Chaveiro', kind: 'flat', shape: (w, h) => rectShape(w, h, 6), w: 45, h: 60, t: 3, full: true, resize: true, ring: true, color: '#d9b382', engrave: '#4a2a12' },
  { id: 'quadro', name: 'Quadro com moldura', kind: 'flat', shape: (w, h) => rectShape(w, h), w: 210, h: 297, t: 6, full: true, resize: true, frame: true, color: '#111827', paper: true },
  { id: 'caderno', name: 'Caderno / agenda', kind: 'flat', shape: (w, h) => rectShape(w, h, 5), w: 148, h: 210, t: 14, full: true, resize: true, spiral: true, color: '#ffffff' },
  { id: 'cartao', name: 'Cartão de visita', kind: 'flat', shape: (w, h) => rectShape(w, h, 1), w: 90, h: 50, t: 0.6, full: true, resize: true, color: '#ffffff' },
]
export const areaOf = (p, dims) => p.full ? { w: dims?.w || p.w, h: dims?.h || p.h } : p.area

const M = 0.01 // mm -> unidades da cena

function lathe(p) {
  const pts = [], N = 40
  pts.push([0, 0]); pts.push([p.r(0) - 2.5, 0])
  for (let i = 0; i <= N; i++) { const y = Math.max(2, p.h * i / N - (i === N ? 1 : 0)); pts.push([p.r(y), y]) }
  pts.push([p.r(p.h) - p.wall / 2, p.h])
  for (let i = N; i >= 1; i--) { const y = Math.max(p.wall + 2, p.h * i / N - 1); pts.push([Math.max(1, p.r(y) - p.wall), y]) }
  pts.push([0, p.wall + 2])
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * M, y * M)), 128)
}
function wrapGeometry(p, area) {
  const U = 96, V = 32, pos = [], uv = [], idx = []
  for (let j = 0; j <= V; j++) {
    const y = p.y0 + area.h * j / V, r = p.r(y) + 0.25
    for (let i = 0; i <= U; i++) {
      const t = (i / U - 0.5) * area.w / p.r(p.y0 + area.h / 2)
      pos.push(Math.sin(t) * r * M, y * M, Math.cos(t) * r * M); uv.push(i / U, j / V)
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, a + 1, b, a + 1, b + 1, b) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

function build(p, color, dims, finish, tex) {
  const root = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({ color, roughness: p.cloth ? 0.95 : p.metal ? 0.42 : 0.22, metalness: p.metal ? 0.35 : 0, clearcoat: p.cloth || p.metal ? 0 : 0.6, clearcoatRoughness: 0.15 })
  if (p.glass) Object.assign(mat, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  const artMat = new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, roughness: finish === 'laser' ? 0.45 : mat.roughness, metalness: finish === 'laser' && p.metal ? 0.6 : 0, clearcoat: finish === 'laser' ? 0 : mat.clearcoat, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.9, roughness: 0.28 })
  const add = (g, m, parent = root) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = m !== artMat; if (m === artMat) o.castShadow = false; parent.add(o); return o }

  if (p.kind === 'wrap') {
    const area = p.area
    let body = mat
    if (p.twoTone) body = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.12 })
    add(lathe(p), body)
    if (p.twoTone) { // por dentro e a alça levam a cor escolhida
      const inner = []
      for (let i = 0; i <= 20; i++) { const y = p.wall + 2.3 + (p.h - p.wall - 4) * i / 20; inner.push(new THREE.Vector2(Math.max(0.5, p.r(y) - p.wall - 0.25) * M, y * M)) }
      inner.unshift(new THREE.Vector2(0, (p.wall + 2.3) * M))
      const im = mat.clone(); im.side = THREE.DoubleSide; add(new THREE.LatheGeometry(inner, 96), im).castShadow = false
    }
    if (p.handle) {
      const { y0, y1, out, t } = p.handle, m = (y0 + y1) / 2
      const curve = new THREE.CatmullRomCurve3([[p.r(y1) - 1.5, y1], [p.r(y1) + out * 0.7, y1 + 1], [p.r(m) + out, m + 6], [p.r(y0) + out * 0.75, y0 + 6], [p.r(y0) - 1.5, y0]].map(([x, y]) => new THREE.Vector3(0, y * M, -x * M)))
      const g = new THREE.TubeGeometry(curve, 60, t * M, 16); add(g, mat)
    }
    if (p.saucer) {
      const s = [[0, -6], [26, -6], [30, -5], [p.saucer - 6, 2], [p.saucer, 5], [p.saucer - 1, 6.5], [30, 0], [24, -1], [0, -1]].map(([x, y]) => new THREE.Vector2(x * M, y * M))
      add(new THREE.LatheGeometry(s, 128), body)
      add(new THREE.TorusGeometry((p.saucer - 0.8) * M, 1.1 * M, 10, 128).rotateX(Math.PI / 2).translate(0, 5.8 * M, 0), mat)
    }
    if (p.lid) {
      add(new THREE.CylinderGeometry((p.r(p.h) + 1.5) * M, (p.r(p.h) + 0.5) * M, 9 * M, 96).translate(0, (p.h + 3) * M, 0), new THREE.MeshPhysicalMaterial({ color: '#23272e', roughness: 0.35 }))
      add(new THREE.CylinderGeometry((p.r(p.h) + 0.15) * M, (p.r(p.h - 7) + 0.3) * M, 7 * M, 96, 1, true).translate(0, (p.h - 5) * M, 0), steel)
    }
    if (p.cap) add(new THREE.CylinderGeometry(21 * M, 22 * M, 28 * M, 64).translate(0, (p.h + 12) * M, 0), new THREE.MeshPhysicalMaterial({ color: '#23272e', roughness: 0.35 }))
    add(wrapGeometry(p, area), artMat).renderOrder = 2
  } else {
    const w = dims?.w || p.w, h = dims?.h || p.h, t = p.t, sh = p.shape(w, h), bev = p.cloth ? 8 : Math.min(0.4, t / 4)
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.1, t - bev * 2), bevelEnabled: true, bevelSize: p.cloth ? 6 : bev * 0.5, bevelOffset: p.cloth ? -6 : -bev * 0.5, bevelThickness: bev, bevelSegments: p.cloth ? 5 : 2, curveSegments: 48 })
    g.translate(0, 0, -t / 2 + bev).scale(M, M, M)
    add(g, p.paper ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 }) : mat)
    const a = areaOf(p, dims), z = (t / 2 + 0.12) * M
    const ag = p.full ? new THREE.ShapeGeometry(sh, 48) : new THREE.PlaneGeometry(a.w, a.h)
    if (p.full) { const P = ag.attributes.position, uv = []; for (let i = 0; i < P.count; i++) uv.push(P.getX(i) / a.w + 0.5, P.getY(i) / a.h + 0.5); ag.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)) }
    ag.translate(0, p.cy || 0, 0).scale(M, M, 1).translate(0, 0, z); add(ag, artMat).renderOrder = 2
    if (p.cloth) {
      const bc = document.createElement('canvas'); bc.width = bc.height = 512; const bx = bc.getContext('2d'), im = bx.createImageData(512, 512)
      for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { // dobras suaves do tecido
        const u = x / 512, v = y / 512, f = Math.sin(u * 21 + Math.sin(v * 5) * 2.2) * 0.5 + Math.sin(u * 9 - v * 6 + Math.sin(v * 9)) * 0.5 + Math.sin(v * 13 + u * 7) * 0.25
        const g8 = 128 + f * 52 * Math.min(1, 0.35 + Math.abs(u - 0.5) * 1.6); im.data.set([g8, g8, g8, 255], (y * 512 + x) * 4)
      }
      bx.putImageData(im, 0, 0); const bt = new THREE.CanvasTexture(bc); bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(1 / 800, 1 / 800); bt.offset.set(0.5, 0.5)
      mat.bumpMap = bt; mat.bumpScale = 9
    }
    if (p.id === 'camiseta') {
      const c1 = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.95, 3.46, 0.1), new THREE.Vector3(0, 2.44, 0.2), new THREE.Vector3(0.95, 3.46, 0.1))
      const trim = mat.clone(); trim.bumpMap = null; trim.color.offsetHSL(0, 0, trim.color.getHSL({}).l > 0.5 ? -0.05 : 0.05)
      add(new THREE.TubeGeometry(c1, 60, 0.09, 12), trim)
      const back = new THREE.Shape(); back.moveTo(-95, 345); back.quadraticCurveTo(0, 318, 95, 345); back.quadraticCurveTo(0, 245, -95, 345)
      add(new THREE.ShapeGeometry(back, 32).translate(0, 0, -t / 2).scale(M, M, M), trim)
    }
    if (p.frame) {
      const f = 14, o = rectShape(w + f * 2, h + f * 2, 1); o.holes.push(rectShape(w - 4, h - 4))
      add(new THREE.ExtrudeGeometry(o, { depth: 16, bevelEnabled: true, bevelSize: 1, bevelThickness: 1, bevelSegments: 2 }).translate(0, 0, -6).scale(M, M, M), mat)
    }
    if (p.ring) {
      add(new THREE.TorusGeometry(3 * M, 0.7 * M, 12, 40).rotateY(Math.PI / 2).translate(0, (h / 2 + 0.5) * M, 0), steel)
      add(new THREE.TorusGeometry(11 * M, 1 * M, 14, 64).translate(0, (h / 2 + 14) * M, 0), steel)
    }
    if (p.spiral) for (let y = -h / 2 + 10; y < h / 2 - 5; y += 9) add(new THREE.TorusGeometry((t / 2 + 2.5) * M, 0.8 * M, 8, 24).rotateX(Math.PI / 2).translate((-w / 2 + 2) * M, y * M, 0), steel)
    if (p.straps) for (const zz of [t / 2 - 2, -t / 2 + 2]) {
      const c = new THREE.CatmullRomCurve3([[-75, 170], [-72, 300], [-48, 385], [0, 410], [48, 385], [72, 300], [75, 170]].map(([x, y]) => new THREE.Vector3(x * M, y * M, zz * M)))
      const s = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 11 * M, 10).translate(0, 0, -zz * M).scale(1, 1, 0.25).translate(0, 0, zz * M), mat); s.castShadow = true; root.add(s)
    }
    if (!p.cloth) root.rotation.x = -0.12
  }
  return root
}

// ---------------------------------------------------------------- cena
export class MockupScene {
  constructor(box) {
    this.box = box
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false })
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
    r.toneMapping = THREE.NoToneMapping
    Object.assign(r.domElement.style, { width: '100%', height: '100%', display: 'block', touchAction: 'none' })
    box.appendChild(r.domElement)
    this.scene = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(r); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose()
    this.scene.environment = this.env
    this.fill = new THREE.DirectionalLight('#ffffff', 0.35); this.scene.add(this.fill, this.fill.target)
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.01, 200)
    this.sun = new THREE.DirectionalLight('#ffffff', 1.15); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.radius = 9; this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.01
    this.scene.add(this.sun, this.sun.target)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 })); this.floor.receiveShadow = true; this.scene.add(this.floor)
    this.controls = new OrbitControls(this.camera, r.domElement); this.controls.enableDamping = true; this.controls.enablePan = false; this.controls.maxPolarAngle = Math.PI / 2 - 0.02
    this.tex = new THREE.CanvasTexture(document.createElement('canvas')); this.setupTex()
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(box); this.resize()
    const loop = () => { this.raf = requestAnimationFrame(loop); if (!box.offsetParent) return; this.controls.update(); this.light(); r.render(this.scene, this.camera) }
    loop()
  }
  /** a luz acompanha a câmera, como numa mesa giratória de estúdio */
  light() {
    if (!this.center) return
    const R = this.radius, c = this.center, a = this.cloth ? 0 : this.controls.getAzimuthalAngle(), at = (l, da, y, d) => l.position.set(c.x + Math.sin(a + da) * R * d, c.y + R * y, c.z + Math.cos(a + da) * R * d)
    at(this.sun, 0.7, 3, this.cloth ? 4.5 : 3.6); at(this.fill, -0.6, 0.8, 4)
  }
  setupTex() { this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy() }
  resize() { const w = this.box.clientWidth || 1, h = this.box.clientHeight || 1; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix() }
  clear() { if (!this.obj) return; this.scene.remove(this.obj); this.obj.traverse((o) => { o.geometry?.dispose(); o.material?.bumpMap?.dispose(); o.material?.dispose() }); this.obj = null }
  setProduct(p, { color, dims, finish }) {
    this.clear(); const o = this.obj = build(p, color, dims, finish, this.tex); this.scene.add(o)
    o.traverse((m) => { if (m.material) m.material.envMapIntensity = m.material.metalness > 0.8 ? 1 : p.cloth ? 0.5 : p.kind === 'wrap' ? 0.95 : 0.62 })
    this.fill.intensity = p.kind === 'wrap' ? 1.1 : 0.35
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3())
    this.radius = s.length() / 2; if (p.cloth) { this.floor.rotation.x = Math.PI / 2; this.floor.position.set(0, 0, b.min.z - 0.05) } else { this.floor.rotation.x = 0; this.floor.position.set(0, b.min.y - 0.002, 0) }
    this.cloth = !!p.cloth; this.sun.target.position.copy(c); this.fill.target.position.copy(c)
    const sc = this.sun.shadow.camera, R = this.radius * 1.6; Object.assign(sc, { left: -R, right: R, top: R, bottom: -R, near: 0.01, far: this.radius * 9 }); sc.updateProjectionMatrix()
    const key = p.id + JSON.stringify(dims || '')
    this.center = c; if (this.key !== key) { this.key = key; this.side = p.kind === 'wrap' ? Math.min(75, p.area.w / 4 / p.r(p.y0 + p.area.h / 2) * 180 / Math.PI) : 28; this.view(p.handle ? 'direita' : p.kind === 'wrap' || p.cloth ? 'frente' : 'angulo') }
  }
  /** base = cor da peça: preenche o que é transparente, para não aparecer um fio escuro na borda da arte */
  setArt(canvas, base = '#ffffff') {
    const n = parseInt(base.slice(1), 16), d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), p = d.data
    for (let i = 0; i < p.length; i += 4) if (!p[i + 3]) { p[i] = n >> 16; p[i + 1] = (n >> 8) & 255; p[i + 2] = n & 255 }
    this.tex.dispose(); this.tex.image = d; this.setupTex(); this.tex.needsUpdate = true
  }
  view(name) {
    const [az, el] = { frente: [0, 8], esquerda: [-this.side, 11], direita: [this.side, 11], angulo: [-28, 14], cima: [30, 38] }[name] || [0, 10]
    const d = this.radius / Math.sin(this.camera.fov * Math.PI / 360) * 1.02 * Math.max(1, 1 / this.camera.aspect), a = az * Math.PI / 180, e = el * Math.PI / 180, c = this.center
    this.controls.target.copy(c); this.camera.position.set(c.x + d * Math.sin(a) * Math.cos(e), c.y + d * Math.sin(e), c.z + d * Math.cos(a) * Math.cos(e))
    this.controls.minDistance = d * 0.35; this.controls.maxDistance = d * 2.2; this.controls.update()
  }
  spin(on) { this.controls.autoRotate = on; this.controls.autoRotateSpeed = 2.4 }
  /** Foto em alta. Devolve um canvas com fundo e, se quiser, a logo. */
  photo(w, h, { bg, logo } = {}) {
    const r = this.renderer, pr = r.getPixelRatio()
    r.setPixelRatio(1); r.setSize(w, h, false)
    const old = this.camera.aspect, z = this.camera.zoom; this.camera.aspect = w / h
    this.camera.zoom = z * Math.min(1, (w / h) / Math.min(1, old)); this.camera.updateProjectionMatrix()
    this.light(); r.render(this.scene, this.camera)
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')
    if (bg) { const g = x.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.5, Math.hypot(w, h) * 0.6); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, w, h) }
    x.drawImage(r.domElement, 0, 0)
    if (logo) { const lw = w * 0.2, lh = lw * logo.height / logo.width; x.drawImage(logo, w * 0.04, h - lh - w * 0.04, lw, lh) }
    this.camera.zoom = z; r.setPixelRatio(pr); this.resize()
    return c
  }
  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose(); this.clear(); this.tex.dispose(); this.env.dispose(); this.renderer.dispose(); this.renderer.domElement.remove() }
}
