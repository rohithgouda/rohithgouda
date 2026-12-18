import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Tag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getElementInfo } from '../lib/cpkColors.ts';
import type { MoleculeAtom, MoleculeBond, VisualizationMode } from '../types/molecule.ts';

export interface MoleculeViewer3DHandle {
  exportPng: (filename?: string) => string | null;
  captureDataUrl: () => string | null;
  resetCamera: () => void;
}

interface MoleculeViewer3DProps {
  moleculeName: string;
  formula: string | null;
  atoms: MoleculeAtom[];
  bonds: MoleculeBond[];
  has3D: boolean;
  unavailable3DReason: string | null;
  mode: VisualizationMode;
  onModeChange: (mode: VisualizationMode) => void;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _perp1 = new THREE.Vector3();
const _perp2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _fallbackAxis = new THREE.Vector3(1, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createElementSpriteTexture(
  label: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 34px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
  grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.08)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const MoleculeViewer3D = forwardRef<MoleculeViewer3DHandle, MoleculeViewer3DProps>(
  function MoleculeViewer3D(
    {
      moleculeName,
      formula,
      atoms,
      bonds,
      has3D,
      unavailable3DReason,
      mode,
      onModeChange,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [autoRotate, setAutoRotate] = useState(false);
    const [showLabels, setShowLabels] = useState(false);
    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [selectedAtom, setSelectedAtom] = useState<MoleculeAtom | null>(null);
    const [hoveredAtom, setHoveredAtom] = useState<MoleculeAtom | null>(null);

    const sceneRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      moleculeGroup: THREE.Group;
      labelsGroup: THREE.Group;
      shadowPlane: THREE.Mesh;
      isSoftwareGl: boolean;
      requestRender: () => void;
      defaultDistance: number;
      camTargetAnim: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 };
      disposeMolecule: () => void;
      atomMeshes: THREE.Mesh[];
    } | null>(null);

    const autoRotateRef = useRef(autoRotate);
    autoRotateRef.current = autoRotate;

    useImperativeHandle(ref, () => ({
      captureDataUrl: () => {
        const ctx = sceneRef.current;
        if (!ctx) return null;
        ctx.renderer.render(ctx.scene, ctx.camera);
        return ctx.renderer.domElement.toDataURL('image/png');
      },
      exportPng: (filename?: string) => {
        const ctx = sceneRef.current;
        if (!ctx) return null;
        ctx.renderer.render(ctx.scene, ctx.camera);
        const url = ctx.renderer.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = filename || `${moleculeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-3d.png`;
        link.click();
        return url;
      },
      resetCamera: () => {
        const ctx = sceneRef.current;
        if (!ctx) return;
        ctx.camTargetAnim.pos.set(0, ctx.defaultDistance * 0.25, ctx.defaultDistance);
        ctx.camTargetAnim.target.set(0, 0, 0);
        ctx.camTargetAnim.active = true;
        ctx.requestRender();
      },
    }));

    // Initialize Three.js WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 320);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf1f7fd);
      scene.fog = new THREE.FogExp2(0xf1f7fd, 0.012);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 400);
      camera.position.set(0, 2.5, 11);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // 3-Point Studio Lighting Rig
      const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0xcbd5e1, 0.78);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
      keyLight.position.set(8, 12, 9);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.camera.left = -8;
      keyLight.shadow.camera.right = 8;
      keyLight.shadow.camera.top = 8;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.65);
      rimLight.position.set(-8, -4, -9);
      scene.add(rimLight);

      // Subtle laboratory contact shadow grounding plane
      const shadowTex = createContactShadowTexture();
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
        }),
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -3.2;
      scene.add(shadowPlane);

      const moleculeGroup = new THREE.Group();
      const labelsGroup = new THREE.Group();
      scene.add(moleculeGroup);
      scene.add(labelsGroup);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.minDistance = 2.0;
      controls.maxDistance = 80.0;
      controls.autoRotate = false;
      controls.autoRotateSpeed = 1.8;

      const camTargetAnim = {
        active: false,
        pos: new THREE.Vector3(0, 2.5, 11),
        target: new THREE.Vector3(0, 0, 0),
      };

      controls.addEventListener('start', () => {
        camTargetAnim.active = false;
      });

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let isDisposed = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        if (isDisposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function requestRender() {
        if (isDisposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame((now) => {
          if (isDisposed) return;
          renderDirty = false;
          const dt = Math.min((now - lastTime) / 1000, 0.1);
          lastTime = now;

          if (camTargetAnim.active) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetAnim.pos.x, 7, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetAnim.pos.y, 7, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetAnim.pos.z, 7, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetAnim.target.x, 7, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetAnim.target.y, 7, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetAnim.target.z, 7, dt);

            if (
              camera.position.distanceTo(camTargetAnim.pos) < 0.02 &&
              controls.target.distanceTo(camTargetAnim.target) < 0.02
            ) {
              camTargetAnim.active = false;
            } else {
              renderDirty = true;
            }
          }

          if (autoRotateRef.current && !isSoftwareGl) {
            moleculeGroup.rotation.y += dt * 0.45;
            labelsGroup.rotation.y = moleculeGroup.rotation.y;
            renderDirty = true;
          }

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty && !isDisposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', requestRender);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(entry.contentRect.width, 1);
          const h = Math.max(entry.contentRect.height, 1);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };
      let lastHoverCheck = 0;

      const onPointerDown = (ev: PointerEvent) => {
        pointerDownPos = { x: ev.clientX, y: ev.clientY };
      };

      const onPointerUp = (ev: PointerEvent) => {
        const dx = ev.clientX - pointerDownPos.x;
        const dy = ev.clientY - pointerDownPos.y;
        if (dx * dx + dy * dy > 25) return; // Dragged, not clicked

        const ctx = sceneRef.current;
        if (!ctx || ctx.atomMeshes.length === 0) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(ctx.atomMeshes, false);
        if (hits.length > 0) {
          const atom = hits[0].object.userData.atom as MoleculeAtom | undefined;
          if (atom) setSelectedAtom(atom);
        } else {
          setSelectedAtom(null);
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 45) return;
        lastHoverCheck = now;

        const ctx = sceneRef.current;
        if (!ctx || ctx.atomMeshes.length === 0) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(ctx.atomMeshes, false);
        if (hits.length > 0) {
          const atom = hits[0].object.userData.atom as MoleculeAtom | undefined;
          setHoveredAtom(atom ?? null);
          renderer.domElement.style.cursor = 'pointer';
        } else {
          setHoveredAtom(null);
          renderer.domElement.style.cursor = 'grab';
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointermove', onPointerMove);

      const disposeMolecule = () => {
        const disposeGroup = (grp: THREE.Group) => {
          while (grp.children.length > 0) {
            const child = grp.children[0];
            grp.remove(child);
            child.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.geometry.dispose();
                if (Array.isArray(obj.material)) {
                  obj.material.forEach((m) => m.dispose());
                } else {
                  obj.material.dispose();
                }
              } else if (obj instanceof THREE.Sprite) {
                obj.material.map?.dispose();
                obj.material.dispose();
              }
            });
          }
        };
        disposeGroup(moleculeGroup);
        disposeGroup(labelsGroup);
      };

      sceneRef.current = {
        renderer,
        scene,
        camera,
        controls,
        moleculeGroup,
        labelsGroup,
        shadowPlane,
        isSoftwareGl,
        requestRender,
        defaultDistance: 11,
        camTargetAnim,
        disposeMolecule,
        atomMeshes: [],
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      return () => {
        isDisposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('change', requestRender);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        disposeMolecule();
        shadowPlane.geometry.dispose();
        (shadowPlane.material as THREE.MeshBasicMaterial).map?.dispose();
        (shadowPlane.material as THREE.MeshBasicMaterial).dispose();
        envTexture.dispose();
        renderer.dispose();
        sceneRef.current = null;
      };
    }, []);

    // Rebuild 3D geometry whenever molecule coordinates or visualization mode change
    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;

      ctx.disposeMolecule();
      ctx.moleculeGroup.rotation.set(0, 0, 0);
      ctx.labelsGroup.rotation.set(0, 0, 0);
      ctx.atomMeshes = [];
      setSelectedAtom(null);
      setHoveredAtom(null);

      if (!has3D || atoms.length === 0) {
        ctx.shadowPlane.visible = false;
        ctx.requestRender();
        return;
      }

      ctx.shadowPlane.visible = true;

      // Compute centroid to center molecule at origin
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (const a of atoms) {
        cx += a.x;
        cy += a.y;
        cz += a.z;
      }
      cx /= atoms.length;
      cy /= atoms.length;
      cz /= atoms.length;

      // Determine bounding radius
      let maxR = 1.5;
      for (const a of atoms) {
        const dx = a.x - cx;
        const dy = a.y - cy;
        const dz = a.z - cz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1.5;
        if (d > maxR) maxR = d;
      }

      const sphereGeo = new THREE.SphereGeometry(1, atoms.length > 80 ? 24 : 36, atoms.length > 80 ? 16 : 24);
      const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false);
      const materialCache = new Map<string, THREE.MeshStandardMaterial>();
      const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();
      const spriteCache = new Map<string, THREE.CanvasTexture>();

      const getAtomMat = (element: string): THREE.MeshStandardMaterial => {
        const info = getElementInfo(element);
        if (!materialCache.has(info.symbol)) {
          const isH = info.symbol === 'H';
          materialCache.set(
            info.symbol,
            new THREE.MeshStandardMaterial({
              color: new THREE.Color(info.cpkColor),
              roughness: isH ? 0.38 : 0.28,
              metalness: info.atomicNumber > 18 ? 0.28 : 0.08,
            }),
          );
        }
        return materialCache.get(info.symbol)!;
      };

      const bondMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.35,
        metalness: 0.25,
      });

      const aromaticBondMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.35,
        metalness: 0.2,
      });

      // Add Atoms
      for (const atom of atoms) {
        const info = getElementInfo(atom.element);
        let radius = 0.4;
        if (mode === 'ball-and-stick') {
          radius = Math.max(0.24, Math.min(0.62, info.covalentRadius * 0.56));
        } else if (mode === 'space-filling') {
          radius = info.vdwRadius * 0.88;
        } else {
          // Stick mode: compact cap at atom joint
          radius = 0.14;
        }

        const mesh = new THREE.Mesh(sphereGeo, getAtomMat(atom.element));
        mesh.position.set(atom.x - cx, atom.y - cy, atom.z - cz);
        mesh.scale.setScalar(radius);
        mesh.castShadow = !ctx.isSoftwareGl;
        mesh.receiveShadow = true;
        mesh.userData.atom = atom;
        ctx.moleculeGroup.add(mesh);
        ctx.atomMeshes.push(mesh);

        // Label sprite
        if (!spriteCache.has(info.symbol)) {
          spriteCache.set(info.symbol, createElementSpriteTexture(info.symbol, maxAniso));
        }
        const spriteMat = new THREE.SpriteMaterial({
          map: spriteCache.get(info.symbol),
          transparent: true,
          depthTest: false,
        });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.position.set(
          atom.x - cx,
          atom.y - cy + (mode === 'space-filling' ? radius * 0.95 : radius + 0.32),
          atom.z - cz,
        );
        sprite.scale.set(0.65, 0.65, 0.65);
        sprite.renderOrder = 10;
        ctx.labelsGroup.add(sprite);
      }

      // Add Bonds (hidden in Space-Filling mode since spheres overlap in VdW contact)
      if (mode !== 'space-filling') {
        const baseStickRadius = mode === 'stick' ? 0.13 : 0.10;

        const addCylinderSegment = (
          start: THREE.Vector3,
          end: THREE.Vector3,
          radius: number,
          mat: THREE.Material,
        ) => {
          const len = start.distanceTo(end);
          if (len < 0.001) return;
          _mid.addVectors(start, end).multiplyScalar(0.5);
          _dir.subVectors(end, start).normalize();
          _quat.setFromUnitVectors(_up, _dir);

          const cyl = new THREE.Mesh(cylGeo, mat);
          cyl.position.copy(_mid);
          cyl.quaternion.copy(_quat);
          cyl.scale.set(radius, len, radius);
          cyl.castShadow = !ctx.isSoftwareGl;
          cyl.receiveShadow = true;
          ctx.moleculeGroup.add(cyl);
        };

        for (const bond of bonds) {
          const a1 = atoms[bond.from];
          const a2 = atoms[bond.to];
          if (!a1 || !a2) continue;

          _vecA.set(a1.x - cx, a1.y - cy, a1.z - cz);
          _vecB.set(a2.x - cx, a2.y - cy, a2.z - cz);
          _dir.subVectors(_vecB, _vecA);
          const length = _dir.length();
          if (length < 0.001) continue;
          _dir.normalize();

          // Orthogonal vector for multi-bond offsets
          if (Math.abs(_dir.dot(_up)) > 0.92) {
            _perp1.crossVectors(_dir, _fallbackAxis).normalize();
          } else {
            _perp1.crossVectors(_dir, _up).normalize();
          }
          _perp2.crossVectors(_dir, _perp1).normalize();

          const mat1 = mode === 'stick' ? getAtomMat(a1.element) : bondMat;
          const mat2 = mode === 'stick' ? getAtomMat(a2.element) : bondMat;

          const drawSplitCylinder = (
            offsetVec: THREE.Vector3,
            rad: number,
            overrideMat?: THREE.Material,
          ) => {
            const s = _vecA.clone().add(offsetVec);
            const e = _vecB.clone().add(offsetVec);
            const m = s.clone().add(e).multiplyScalar(0.5);
            addCylinderSegment(s, m, rad, overrideMat ?? mat1);
            addCylinderSegment(m, e, rad, overrideMat ?? mat2);
          };

          if (bond.order === 2) {
            const offset = baseStickRadius * 1.15;
            const rad = baseStickRadius * 0.62;
            drawSplitCylinder(_perp1.clone().multiplyScalar(offset), rad);
            drawSplitCylinder(_perp1.clone().multiplyScalar(-offset), rad);
          } else if (bond.order === 3) {
            const offset = baseStickRadius * 1.35;
            const rad = baseStickRadius * 0.5;
            drawSplitCylinder(new THREE.Vector3(0, 0, 0), rad);
            drawSplitCylinder(_perp1.clone().multiplyScalar(offset), rad);
            drawSplitCylinder(_perp1.clone().multiplyScalar(-offset), rad);
          } else if (bond.order === 4) {
            const offset = baseStickRadius * 1.05;
            drawSplitCylinder(_perp1.clone().multiplyScalar(offset * 0.5), baseStickRadius * 0.72);
            drawSplitCylinder(
              _perp1.clone().multiplyScalar(-offset * 0.8),
              baseStickRadius * 0.42,
              aromaticBondMat,
            );
          } else {
            drawSplitCylinder(new THREE.Vector3(0, 0, 0), baseStickRadius);
          }
        }
      }

      // Position grounding shadow plane right below lowest atom
      let minY = 0;
      for (const a of atoms) {
        if (a.y - cy < minY) minY = a.y - cy;
      }
      ctx.shadowPlane.position.y = minY - (mode === 'space-filling' ? 2.2 : 1.4);
      const shadowScale = Math.max(1, maxR * 0.35);
      ctx.shadowPlane.scale.set(shadowScale, shadowScale, 1);

      const fovRad = THREE.MathUtils.degToRad(ctx.camera.fov);
      const dist = Math.max(4.8, (maxR / Math.tan(fovRad / 2)) * 1.25);
      ctx.defaultDistance = dist;
      ctx.camera.position.set(0, dist * 0.25, dist);
      ctx.controls.target.set(0, 0, 0);
      ctx.camTargetAnim.active = false;
      ctx.controls.update();
      ctx.requestRender();
    }, [atoms, bonds, has3D, mode]);

    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      ctx.labelsGroup.visible = showLabels && has3D;
      ctx.requestRender();
    }, [showLabels, has3D]);

    useEffect(() => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      if (autoRotate && !ctx.isSoftwareGl) {
        ctx.requestRender();
      }
    }, [autoRotate]);

    const handleZoom = (factor: number) => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      const dir = ctx.camera.position.clone().sub(ctx.controls.target);
      const newLen = THREE.MathUtils.clamp(dir.length() * factor, 2.0, 80.0);
      dir.setLength(newLen);
      ctx.camTargetAnim.pos.copy(ctx.controls.target).add(dir);
      ctx.camTargetAnim.target.copy(ctx.controls.target);
      ctx.camTargetAnim.active = true;
      ctx.requestRender();
    };

    const handleResetView = () => {
      const ctx = sceneRef.current;
      if (!ctx) return;
      ctx.moleculeGroup.rotation.set(0, 0, 0);
      ctx.labelsGroup.rotation.set(0, 0, 0);
      ctx.camTargetAnim.pos.set(0, ctx.defaultDistance * 0.25, ctx.defaultDistance);
      ctx.camTargetAnim.target.set(0, 0, 0);
      ctx.camTargetAnim.active = true;
      ctx.requestRender();
    };

    const activeAtom = selectedAtom || hoveredAtom;
    const activeInfo = activeAtom ? getElementInfo(activeAtom.element) : null;

    return (
      <div className="relative w-full h-[460px] lg:h-[540px] rounded-xl border border-sky-200/80 bg-[#f1f7fd] overflow-hidden select-none">
        {/* Isolated WebGL mount container */}
        <div
          ref={mountRef}
          className={`w-full h-full ${has3D ? 'block' : 'hidden'}`}
          aria-label={`Interactive 3D molecular structure of ${moleculeName}`}
        />

        {/* Top-left Molecule HUD Readout (unobtrusive, static typography) */}
        {has3D && (
          <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-1 bg-white/95 border border-sky-200/80 rounded-lg px-3.5 py-2 shadow-xs">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-900">{moleculeName}</span>
              {formula && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-sky-700 font-medium">{formula}</span>
                </>
              )}
            </div>
            <div className="text-[11px] text-slate-500">
              Drag to rotate · Scroll to zoom · Right-drag to pan · Click atom to inspect
            </div>
          </div>
        )}

        {/* Active Atom Inspector Readout */}
        {has3D && activeAtom && activeInfo && (
          <div className="pointer-events-none absolute top-4 right-4 z-10 bg-white/95 border border-sky-200 rounded-lg px-3.5 py-2.5 shadow-xs min-w-[180px]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                  style={{ backgroundColor: activeInfo.cpkColor }}
                />
                <span className="text-sm font-semibold text-slate-900">
                  {activeInfo.name} ({activeInfo.symbol})
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                #{activeAtom.index + 1}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums text-slate-600">
              <span>X {activeAtom.x.toFixed(2)}</span>
              <span>Y {activeAtom.y.toFixed(2)}</span>
              <span>Z {activeAtom.z.toFixed(2)}</span>
            </div>
            {activeAtom.charge !== 0 && (
              <div className="mt-1 text-[11px] font-mono text-sky-700">
                Formal charge: {activeAtom.charge > 0 ? `+${activeAtom.charge}` : activeAtom.charge}
              </div>
            )}
          </div>
        )}

        {/* Fallback when 3D conformer is unavailable from PubChem */}
        {!has3D && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-gradient-to-b from-sky-50/70 to-white">
            <div className="max-w-md border border-sky-200 bg-white rounded-xl p-6 shadow-xs">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-sky-50 text-sky-700 border border-sky-200">
                <Maximize2 className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                3D Conformer Unavailable in PubChem
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {unavailable3DReason ||
                  'PubChem does not store calculated 3D coordinates for this substance. No synthetic 3D coordinates are invented—refer to the verified 2D chemical diagram and data below.'}
              </p>
            </div>
          </div>
        )}

        {/* WebGL Context Lost Notice */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 p-6 text-center">
            <p className="text-sm font-medium text-slate-700">
              3D graphics context paused. Restoring WebGL renderer…
            </p>
          </div>
        )}

        {/* Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion) */}
        {has3D && (
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-transform duration-200"
            style={{
              maxWidth: 'min(920px, 94%)',
              transform: dockCollapsed
                ? 'translate(-50%, calc(100% - 34px))'
                : 'translate(-50%, 0)',
            }}
          >
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-sky-200 bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
              aria-label={dockCollapsed ? 'Show 3D viewer controls' : 'Hide 3D viewer controls'}
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Hide Controls
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-sky-200 bg-white/95 px-3 py-2 shadow-sm">
              {/* Visualization Mode Segmented Control */}
              <div
                className="flex items-center gap-1 rounded-lg bg-sky-50 p-1 border border-sky-100"
                role="group"
                aria-label="3D Visualization Mode"
              >
                {(
                  [
                    { id: 'ball-and-stick', label: 'Ball & Stick' },
                    { id: 'space-filling', label: 'Space-Filling' },
                    { id: 'stick', label: 'Stick' },
                  ] as const
                ).map((item) => {
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onModeChange(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="h-5 w-px bg-slate-200 hidden sm:block" />

              {/* Viewer Actions */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleZoom(0.78)}
                  className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-sky-50 transition-colors cursor-pointer"
                  title="Zoom In"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleZoom(1.28)}
                  className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-sky-50 transition-colors cursor-pointer"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-sky-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Reset Camera"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    autoRotate
                      ? 'bg-sky-100 text-sky-800'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-sky-50'
                  }`}
                  title="Toggle Spin"
                >
                  {autoRotate ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  Spin
                </button>
                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showLabels
                      ? 'bg-sky-100 text-sky-800'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-sky-50'
                  }`}
                  title="Toggle Element Labels"
                >
                  <Tag className="h-3.5 w-3.5" />
                  Labels
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ctx = sceneRef.current;
                    if (!ctx) return;
                    ctx.renderer.render(ctx.scene, ctx.camera);
                    const url = ctx.renderer.domElement.toDataURL('image/png');
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${moleculeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-3d.png`;
                    a.click();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 bg-sky-50 hover:bg-sky-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Export 3D Viewport as PNG"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  },
);
