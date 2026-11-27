/**
 * Main application entry point: wires all subsystems, reactive state, and render loop.
 */

import { DEFAULT_CONFIG } from './config/defaults.js';
import { BIOMES } from './config/biomes.js';
import { QUALITY_PRESETS, detectDeviceQuality } from './config/quality.js';
import { createState } from './utils/state.js';
import { decodeUrlState, updateUrlHash } from './utils/urlState.js';
import { loadSettings, saveSettings } from './utils/persistence.js';
import { showToast, showFatalError } from './ui/toast.js';
import { createTerrainSampler } from './noise/terrainHeight.js';
import { createRenderer } from './core/renderer.js';
import { createScene } from './core/scene.js';
import { createLoop } from './core/loop.js';
import { createFrameUpdater } from './core/frame.js';
import { createPostProcessing } from './core/postprocessing.js';
import { createTerrainMaterial } from './world/terrainMaterial.js';
import { ChunkManager } from './world/ChunkManager.js';
import { VegetationManager } from './world/vegetation/Vegetation.js';
import { TimeOfDay } from './world/TimeOfDay.js';
import { createSkyDome } from './world/Sky.js';
import { createStarField } from './world/Stars.js';
import { createClouds } from './world/Clouds.js';
import { createWater } from './world/Water.js';
import { InputManager } from './controls/input.js';
import { CameraRig } from './controls/CameraRig.js';
import { ControlPanel } from './ui/ControlPanel.js';
import { Hud } from './ui/Hud.js';
import { createMinimap } from './ui/Minimap.js';
import { createStartScreen } from './ui/StartScreen.js';
import { HelpOverlay } from './ui/HelpOverlay.js';
import { captureScreenshot } from './ui/screenshot.js';

function init() {
  const saved = loadSettings();
  const urlState = decodeUrlState();
  const initialQuality = urlState.quality || saved.quality || detectDeviceQuality();
  const state = createState({
    ...DEFAULT_CONFIG,
    ...saved,
    quality: initialQuality,
    ...urlState
  });

  // Preset rendering defaults apply unless the user explicitly shared/saved them.
  const initialPreset = QUALITY_PRESETS[initialQuality] || QUALITY_PRESETS.high;
  if (urlState.shadows === undefined && saved.shadows === undefined) {
    state.set('shadows', initialPreset.shadows, false);
  }
  if (urlState.postprocessing === undefined && saved.postprocessing === undefined) {
    state.set('postprocessing', initialPreset.postprocessing, false);
  }
  if (urlState.cloudsEnabled === undefined && saved.cloudsEnabled === undefined) {
    state.set('cloudsEnabled', initialPreset.clouds, false);
  }

  // A single place for config handed to the sampler and chunk manager.
  function effectiveConfig() {
    const q = QUALITY_PRESETS[state.get('quality')] || QUALITY_PRESETS.high;
    return {
      ...state.snapshot(),
      vegetationDensity: state.get('vegetationDensity') * q.vegetationDensityMult
    };
  }

  const canvas = document.getElementById('webgl-canvas');
  const uiRoot = document.getElementById('ui-root');

  // Core 3D engine setup
  const renderer = createRenderer(canvas);
  let activeBiome = BIOMES[state.get('biome')] || BIOMES.temperate;
  const sceneWrap = createScene(activeBiome.fogColorDay);
  const sampler = createTerrainSampler(effectiveConfig());

  const input = new InputManager(canvas, () => {
    showToast('Click the world to capture your mouse, or drag to look around.');
  });
  const cameraRig = new CameraRig(canvas, uiRoot, input, sampler, state.snapshot());
  const postProcessing = createPostProcessing(renderer.instance, sceneWrap.instance, cameraRig.camera);

  // World objects
  const terrainMat = createTerrainMaterial(activeBiome, state.snapshot());
  const vegManager = new VegetationManager();
  const chunkManager = new ChunkManager(
    sceneWrap.instance,
    terrainMat,
    sampler,
    vegManager,
    effectiveConfig(),
    activeBiome
  );

  const timeOfDay = new TimeOfDay(state.get('timeOfDay'), state.get('timeSpeed'), state.get('autoTime'));
  const sky = createSkyDome();
  sceneWrap.instance.add(sky.mesh);

  const stars = createStarField();
  sceneWrap.instance.add(stars.mesh);

  const clouds = createClouds();
  sceneWrap.instance.add(clouds.group);

  const water = createWater(state.snapshot(), activeBiome);
  sceneWrap.instance.add(water.mesh);

  clouds.setVisible(state.get('cloudsEnabled'));
  postProcessing.setEnabled(state.get('postprocessing'));
  postProcessing.setVignette(state.get('vignette'));

  // Apply initial quality preset
  const qConfig = QUALITY_PRESETS[state.get('quality')] || QUALITY_PRESETS.high;
  chunkManager.setQuality(qConfig.lodSegments, state.get('viewDistance'));

  const adaptive = { scale: 1 };
  function resizeRenderer() {
    const q = QUALITY_PRESETS[state.get('quality')] || QUALITY_PRESETS.high;
    renderer.resize(window.innerWidth, window.innerHeight, q.pixelRatioMax * adaptive.scale);
  }
  resizeRenderer();

  // UI Setup
  const hud = new Hud(uiRoot, state, {
    onTogglePanel: () => panel.toggle(),
    onToggleHelp: () => help.toggle(),
    onScreenshot: () => captureScreenshot(renderer.instance, sceneWrap.instance, cameraRig.camera)
  });

  const minimap = createMinimap(uiRoot, sampler);
  const help = new HelpOverlay(uiRoot);

  const panel = new ControlPanel(uiRoot, state, {
    onRandomizeSeed: () => {
      const r = 'Orbit_' + Math.floor(Math.random() * 90000 + 10000);
      state.set('seed', r);
    },
    onScreenshot: () => captureScreenshot(renderer.instance, sceneWrap.instance, cameraRig.camera)
  });

  createStartScreen(uiRoot, state, () => {
    input.requestPointerLock();
  });

  // Debounced terrain regeneration handler
  let regenTimer = null;
  function triggerTerrainRegen() {
    panel.setGenerating(true);
    if (regenTimer) clearTimeout(regenTimer);
    regenTimer = setTimeout(() => {
      const config = effectiveConfig();
      sampler.rebuild(config);
      chunkManager.config = config;
      terrainMat.updateParams(state.get('waterLevel'), state.get('heightScale'));
      chunkManager.regenerateAll();
      updateUrlHash(state.snapshot());
      panel.setGenerating(false);
    }, 200);
  }

  // Reactive state subscriptions
  state.subscribe('seed', triggerTerrainRegen);
  state.subscribe('octaves', triggerTerrainRegen);
  state.subscribe('frequency', triggerTerrainRegen);
  state.subscribe('heightScale', triggerTerrainRegen);
  state.subscribe('ridged', triggerTerrainRegen);
  state.subscribe('warp', triggerTerrainRegen);
  state.subscribe('island', triggerTerrainRegen);
  state.subscribe('vegetationDensity', triggerTerrainRegen);

  state.subscribe('biome', (biomeId) => {
    activeBiome = BIOMES[biomeId] || BIOMES.temperate;
    state.setMultiple({
      heightScale: activeBiome.heightScale,
      ridged: activeBiome.ridged,
      warp: activeBiome.warp,
      waterLevel: activeBiome.waterLevel,
      octaves: activeBiome.octaves,
      frequency: activeBiome.frequency
    }, false);
    chunkManager.setBiome(activeBiome);
    triggerTerrainRegen();
  });

  state.subscribe('viewDistance', (vd) => {
    chunkManager.viewDistance = vd;
    chunkManager.regenerateAll();
  });

  state.subscribe('waterLevel', (wl) => {
    water.setParams(wl);
    terrainMat.updateParams(wl);
  });
  state.subscribe('waveHeight', (wh) => water.setParams(undefined, wh));
  state.subscribe('waveSpeed', (ws) => water.setParams(undefined, undefined, ws));
  state.subscribe('waterFoam', (wf) => water.setParams(undefined, undefined, undefined, wf));

  state.subscribe('timeOfDay', (t) => timeOfDay.setTime(t));
  state.subscribe('autoTime', (a) => { timeOfDay.autoTime = a; });
  state.subscribe('timeSpeed', (s) => { timeOfDay.timeSpeed = s; });
  state.subscribe('cloudsEnabled', (c) => clouds.setVisible(c));

  state.subscribe('quality', (qKey) => {
    const q = QUALITY_PRESETS[qKey] || QUALITY_PRESETS.high;
    adaptive.scale = 1;
    resizeRenderer();
    state.set('shadows', q.shadows, false);
    renderer.instance.shadowMap.enabled = q.shadows;
    renderer.instance.shadowMap.needsUpdate = true;
    postProcessing.setEnabled(q.postprocessing);
    clouds.setVisible(q.clouds);
    chunkManager.config = effectiveConfig();
    chunkManager.setQuality(q.lodSegments, state.get('viewDistance'));
  });

  state.subscribe('wireframe', (w) => { terrainMat.instance.wireframe = w; });
  state.subscribe('shadows', (s) => {
    renderer.instance.shadowMap.enabled = s;
    renderer.instance.shadowMap.needsUpdate = true;
  });
  state.subscribe('postprocessing', (p) => postProcessing.setEnabled(p));
  state.subscribe('vignette', (v) => postProcessing.setVignette(v));
  state.subscribe('bloomIntensity', (b) => postProcessing.setBloomIntensity(b));

  state.subscribe('cameraMode', (m) => cameraRig.setMode(m));
  state.subscribe('fov', (f) => cameraRig.setFov(f));
  state.subscribe('flySpeed', (s) => { cameraRig.config.flySpeed = s; });
  state.subscribe('walkSpeed', (s) => { cameraRig.config.walkSpeed = s; });

  // Share links and saved settings always mirror the live state.
  let saveTimer = null;
  state.subscribe('*', () => {
    const snapshot = state.snapshot();
    updateUrlHash(snapshot);
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveSettings(snapshot), 300);
  });

  // Quick keyboard shortcuts for camera mode (1: Fly, 2: Walk, 3: Orbit)
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Digit1') state.set('cameraMode', 'fly');
    if (e.code === 'Digit2') state.set('cameraMode', 'walk');
    if (e.code === 'Digit3') state.set('cameraMode', 'orbit');
    if (e.code === 'KeyP') captureScreenshot(renderer.instance, sceneWrap.instance, cameraRig.camera);
  });

  // Window resize handler
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    resizeRenderer();
    cameraRig.resize(w, h);
    postProcessing.resize(w, h);
  });

  // Main Render Loop
  const updateFrame = createFrameUpdater({
    cameraRig,
    timeOfDay,
    renderer,
    chunkManager,
    state,
    sceneWrap,
    terrainMat,
    sky,
    stars,
    clouds,
    water,
    vegManager,
    hud,
    minimap,
    postProcessing,
    adaptive,
    resizeRenderer,
    notify: showToast,
    activeBiome: () => activeBiome
  });
  const loop = createLoop(updateFrame);

  loop.start();
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    init();
  } catch (error) {
    console.error('Fatal initialization error:', error);
    showFatalError((error && error.message) || String(error));
  }
});
