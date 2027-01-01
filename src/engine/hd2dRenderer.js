import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const TARGET_INTERNAL_HEIGHT = 270;
const MIN_INTERNAL_WIDTH = 320;

const HD2DMoodShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignetteStrength: { value: 0.34 },
    uVignetteSoftness: { value: 0.68 },
    uShadowTint: { value: new THREE.Color(0x0b1526) },
    uHighlightTint: { value: new THREE.Color(0xffe1b0) },
    uMoodStrength: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteStrength;
    uniform float uVignetteSoftness;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uMoodStrength;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Subtle Galician rainy-dusk split toning in linear HDR space
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float hiMask = smoothstep(0.32, 1.15, lum);
      float loMask = 1.0 - smoothstep(0.0, 0.42, lum);
      col += uShadowTint * (loMask * uMoodStrength * 0.45);
      col *= mix(vec3(1.0), mix(vec3(0.95, 0.98, 1.05), uHighlightTint, hiMask), uMoodStrength);

      // Soft HD-2D optical vignette
      vec2 centered = (vUv - 0.5) * 2.0;
      centered.x *= 1.12;
      float dist = length(centered);
      float vig = 1.0 - smoothstep(uVignetteSoftness, 1.52, dist) * uVignetteStrength;

      gl_FragColor = vec4(max(col * vig, vec3(0.0)), texel.a);
    }
  `,
};

function computeInternalDimensions() {
  // Exact 16:9 HD-2D pixel grid (480×270) for razor-sharp square pixels on desktop & mobile
  const internalW = 480;
  const internalH = TARGET_INTERNAL_HEIGHT; // 270
  return { internalW, internalH, aspect: internalW / internalH };
}

/**
 * Creates a low-resolution HD-2D pixel-art WebGL renderer with ACES Filmic tone mapping,
 * PCF shadows, Nearest-Neighbor CSS upscaling, warm UnrealBloom, dusk vignette, and OutputPass.
 */
export function createHD2DRenderer(container, scene, camera) {
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  renderer.domElement.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      console.warn('WebGL context lost — prevented full reload.');
    },
    false
  );

  let { internalW, internalH, aspect } = computeInternalDimensions(container);
  renderer.setSize(internalW, internalH, false);

  const canvas = renderer.domElement;
  canvas.style.cssText =
    'width: 100%; height: 100%; display: block; image-rendering: crisp-edges; image-rendering: pixelated;';

  if (container && canvas.parentElement !== container) {
    container.appendChild(canvas);
  }

  let activeScene = scene;
  let activeCamera = camera;
  if (activeCamera?.isPerspectiveCamera) {
    activeCamera.aspect = aspect;
    activeCamera.updateProjectionMatrix();
  }

  // Use UnsignedByteType for half the FBO VRAM & crash-free mobile/ChromeOS WebGL stability
  const renderTarget = new THREE.WebGLRenderTarget(internalW, internalH, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(1);
  composer.setSize(internalW, internalH);

  const renderPass = new RenderPass(activeScene, activeCamera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(internalW, internalH),
    0.30, // crisp glow without blurring sharp reflections
    0.26, // tight radius for pixel-art clarity
    0.86  // high threshold so only bright lamps/beacons bloom
  );
  const moodPass = new ShaderPass(HD2DMoodShader);
  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(moodPass);
  composer.addPass(outputPass);

  function setSceneCamera(nextScene, nextCamera) {
    if (nextScene) {
      activeScene = nextScene;
      renderPass.scene = nextScene;
    }
    if (nextCamera) {
      activeCamera = nextCamera;
      renderPass.camera = nextCamera;
      if (activeCamera.isPerspectiveCamera) {
        activeCamera.aspect = aspect;
        activeCamera.updateProjectionMatrix();
      }
    }
  }

  function resize() {
    const dims = computeInternalDimensions(container);
    aspect = dims.aspect;
    if (dims.internalW !== internalW || dims.internalH !== internalH) {
      internalW = dims.internalW;
      internalH = dims.internalH;
      renderer.setSize(internalW, internalH, false);
      renderTarget.setSize(internalW, internalH);
      composer.setSize(internalW, internalH);
      bloomPass.setSize(internalW, internalH);
    }
    if (activeCamera?.isPerspectiveCamera) {
      activeCamera.aspect = aspect;
      activeCamera.updateProjectionMatrix();
    }
  }

  function getInternalSize() {
    return { width: internalW, height: internalH };
  }

  function dispose() {
    bloomPass.dispose?.();
    renderTarget.dispose();
    composer.dispose?.();
    renderer.dispose();
    if (canvas.parentElement) {
      canvas.parentElement.removeChild(canvas);
    }
  }

  return {
    renderer,
    composer,
    bloomPass,
    setSceneCamera,
    resize,
    dispose,
    getInternalSize,
  };
}
