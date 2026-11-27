/**
 * Day/Night Cycle management, celestial orbits, dynamic lighting & fog colors.
 */

import * as THREE from 'three';
import { clamp } from '../utils/math.js';

// Preallocated colors: the update loop runs every frame.
const DAY_SUN = new THREE.Color(0xfffaea);
const SUNSET_SUN = new THREE.Color(0xff6b35);
const NIGHT_SUN = new THREE.Color(0x111c38);
const DAY_AMBIENT_A = new THREE.Color(0x3a4b5c);
const DAY_AMBIENT_B = new THREE.Color(0x7a9cb8);
const NIGHT_AMBIENT = new THREE.Color(0x0e1322);
const SUNSET_TOP = new THREE.Color(0x381e4b);
const SUNSET_BOTTOM = new THREE.Color(0xfd746c);
const NIGHT_TOP = new THREE.Color(0x050814);
const NIGHT_BOTTOM = new THREE.Color(0x0e1526);
const FOG_SUNSET = new THREE.Color(0xd47363);

export class TimeOfDay {
  constructor(initialTime = 14.5, timeSpeed = 0.05, autoTime = true) {
    this.time = initialTime; // in hours (0..24)
    this.timeSpeed = timeSpeed;
    this.autoTime = autoTime;

    this.sunDirection = new THREE.Vector3();
    this.moonDirection = new THREE.Vector3();
    this.sunColor = new THREE.Color();
    this.ambientColor = new THREE.Color();
    this.skyTop = new THREE.Color();
    this.skyBottom = new THREE.Color();
    this.horizonColor = new THREE.Color();
    this.fogColor = new THREE.Color();
    this.fogDensity = 0.0035;
    this.exposure = 1.05;
    this.dayTop = new THREE.Color();
    this.dayBottom = new THREE.Color();
    this.fogDay = new THREE.Color();
    this.fogNight = new THREE.Color();
  }

  update(dt, biome) {
    if (this.autoTime) {
      this.time = (this.time + this.timeSpeed * dt) % 24;
    }

    const rad = ((this.time - 6.0) / 24.0) * Math.PI * 2;
    const sunElevation = Math.sin(rad);
    const sunAzimuth = Math.cos(rad);

    this.sunDirection.set(sunAzimuth * 0.8, sunElevation, 0.4).normalize();
    this.moonDirection.set(-this.sunDirection.x, -this.sunDirection.y, -this.sunDirection.z);

    const isDay = sunElevation > 0;
    const dawnDusk = 1.0 - clamp(Math.abs(sunElevation) * 3.5, 0.0, 1.0);
    const dayFactor = clamp(sunElevation * 2.0, 0.0, 1.0);

    // Sun & Ambient Colors
    if (isDay) {
      this.sunColor.copy(SUNSET_SUN).lerp(DAY_SUN, dayFactor);
      this.ambientColor.copy(DAY_AMBIENT_A).lerp(DAY_AMBIENT_B, dayFactor);
    } else {
      this.sunColor.copy(NIGHT_SUN);
      this.ambientColor.copy(NIGHT_AMBIENT);
    }

    // Tone-mapping exposure follows the sun so nights stay dark but readable.
    this.exposure = 0.72 + clamp(sunElevation, 0, 1) * 0.45 + dawnDusk * 0.12;

    // Sky Gradients
    this.dayTop.set(biome.skyTopDay || '#3a7bd5');
    this.dayBottom.set(biome.skyBottomDay || '#9bc5ff');
    this.fogDay.set(biome.fogColorDay || '#c8e2f0');
    this.fogNight.set(biome.fogColorNight || '#0d1527');

    if (isDay) {
      this.skyTop.copy(this.dayTop).lerp(SUNSET_TOP, dawnDusk * 0.6);
      this.skyBottom.copy(this.dayBottom).lerp(SUNSET_BOTTOM, dawnDusk);
      this.horizonColor.copy(this.dayBottom).lerp(SUNSET_BOTTOM, dawnDusk);
      this.fogColor.copy(this.fogDay).lerp(FOG_SUNSET, dawnDusk * 0.7);
    } else {
      this.skyTop.copy(NIGHT_TOP);
      this.skyBottom.copy(NIGHT_BOTTOM);
      this.horizonColor.copy(NIGHT_BOTTOM);
      this.fogColor.copy(this.fogNight);
    }
  }

  setTime(hours) {
    this.time = ((hours % 24) + 24) % 24;
  }
}
