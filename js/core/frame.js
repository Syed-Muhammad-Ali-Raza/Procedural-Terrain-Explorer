/**
 * Per-frame update pipeline. Kept separate from bootstrap wiring so main.js
 * stays focused on construction and state subscriptions.
 */

export function createFrameUpdater(ctx) {
  let lowFpsSeconds = 0;
  let highFpsSeconds = 0;

  return function updateFrame(dt, time, fps) {
    const {
      cameraRig, timeOfDay, renderer, chunkManager, state, sceneWrap, terrainMat,
      sky, stars, clouds, water, vegManager, hud, minimap, postProcessing,
      adaptive, resizeRenderer, notify
    } = ctx;

    cameraRig.update(dt);
    timeOfDay.update(dt, ctx.activeBiome());
    renderer.instance.toneMappingExposure = timeOfDay.exposure;

    // Adaptive resolution reacts to sustained FPS, not single slow frames.
    if (chunkManager.getActiveCount() > 0 && fps > 0 && fps < 45) {
      lowFpsSeconds += dt;
      highFpsSeconds = 0;
      if (lowFpsSeconds > 3 && adaptive.scale > 0.66) {
        adaptive.scale = Math.max(0.66, adaptive.scale - 0.12);
        resizeRenderer();
        lowFpsSeconds = 0;
        notify('Reduced render resolution to keep motion smooth.', 1800);
      }
    } else if (fps >= 58) {
      highFpsSeconds += dt;
      lowFpsSeconds = 0;
      if (highFpsSeconds > 8 && adaptive.scale < 1) {
        adaptive.scale = Math.min(1, adaptive.scale + 0.08);
        resizeRenderer();
        highFpsSeconds = 0;
      }
    }

    // Sync time back to state display if auto-time is active.
    if (timeOfDay.autoTime) {
      state.set('timeOfDay', timeOfDay.time, false);
    }

    sceneWrap.updateLights(
      timeOfDay.sunDirection,
      timeOfDay.sunColor,
      timeOfDay.ambientColor,
      timeOfDay.fogColor,
      timeOfDay.fogDensity
    );
    sceneWrap.updateShadowTarget(cameraRig.position);

    terrainMat.updateLighting(
      timeOfDay.sunDirection,
      timeOfDay.sunColor,
      timeOfDay.ambientColor,
      timeOfDay.fogColor,
      timeOfDay.fogDensity
    );

    sky.update(timeOfDay, cameraRig.position);
    stars.update(timeOfDay.sunDirection, state.get('starsIntensity'));
    clouds.update(dt, cameraRig.position);
    water.update(dt, time, cameraRig.position, timeOfDay, ctx.activeBiome());
    vegManager.update(time, state.get('windSpeed'), state.get('windStrength'));

    chunkManager.update(cameraRig.position);

    hud.update(fps, cameraRig.position, timeOfDay.time, chunkManager.getActiveCount());
    minimap.update(cameraRig.position, cameraRig.quaternion);

    postProcessing.render(dt);
  };
}
