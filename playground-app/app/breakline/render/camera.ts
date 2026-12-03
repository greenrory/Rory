// Third-person chase camera: behind, above and a little toward shore so the face and the open
// section ahead stay in view. It follows turns gradually, keeps the horizon level, eases its
// height through aerials, and never dips into the water.

import * as THREE from 'three';
import { CAMERA } from '../game/config.ts';
import { clamp, damp, wrapAngle } from '../game/mathx.ts';

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  /** Horizontal travel velocity. */
  vx: number;
  vz: number;
  speed: number;
  airborne: boolean;
  wipeout: boolean;
}

export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private yaw = 0;
  private baseY = 0;
  private readonly look = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private shakeAmount = 0;
  private initialized = false;
  /** Bigger waves pull the camera further back and up. */
  private scale = 1;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, aspect, 0.1, 3000);
  }

  shake(amount: number) {
    this.shakeAmount = Math.min(1, this.shakeAmount + amount);
  }

  reset() {
    this.initialized = false;
  }

  setScale(scale: number) {
    this.scale = scale;
  }

  update(target: CameraTarget, dt: number, surfaceAt: (x: number, z: number) => number, time: number) {
    const horizontal = Math.hypot(target.vx, target.vz);
    // Look along the travel direction, but weight the along-beach motion heavily so climbing and
    // dropping on the face barely swings the view; cutbacks still turn it around gradually.
    let wanted = horizontal > 1 ? Math.atan2(target.vz * CAMERA.crossWeight, target.vx) : this.yaw;
    wanted = clamp(wrapAngle(wanted), -CAMERA.maxYaw, CAMERA.maxYaw);
    const rate = target.airborne || target.wipeout ? CAMERA.airHeadingRate : CAMERA.headingRate;
    if (!this.initialized) this.yaw = wanted;
    this.yaw += wrapAngle(wanted - this.yaw) * damp(rate, dt);

    // Height eases slowly in the air so jumps read as height rather than camera bounce.
    const heightRate = target.airborne ? CAMERA.airHeightRate : CAMERA.followRate * 1.4;
    if (!this.initialized) this.baseY = target.y;
    this.baseY += (target.y - this.baseY) * damp(heightRate, dt);

    const fx = Math.cos(this.yaw);
    const fz = Math.sin(this.yaw);
    // Toward shore is +z; rotate the forward vector a quarter turn toward it.
    const sx = -fz;
    const sz = fx;
    const shoreSide = sz >= 0 ? 1 : -1;
    const distance = CAMERA.distance * this.scale;
    const offset = CAMERA.shoreOffset * this.scale;
    this.desired.set(
      target.x - fx * distance + sx * offset * shoreSide,
      this.baseY + CAMERA.height * this.scale,
      target.z - fz * distance + sz * offset * shoreSide,
    );
    const floor = surfaceAt(this.desired.x, this.desired.z) + CAMERA.clearance;
    if (this.desired.y < floor) this.desired.y = floor;

    const camera = this.camera;
    const far = camera.position.distanceTo(this.desired) > 30;
    if (!this.initialized || far) {
      camera.position.copy(this.desired);
    } else {
      camera.position.lerp(this.desired, damp(CAMERA.followRate, dt));
      const floorNow = surfaceAt(camera.position.x, camera.position.z) + CAMERA.clearance;
      if (camera.position.y < floorNow) camera.position.y = floorNow;
    }

    const lookX = target.x + fx * CAMERA.lookAhead;
    const lookZ = target.z + fz * CAMERA.lookAhead * 0.6;
    const lookY = (target.airborne ? (target.y + this.baseY) / 2 : target.y) + CAMERA.lookHeight;
    if (!this.initialized || far) this.look.set(lookX, lookY, lookZ);
    else this.look.lerp(new THREE.Vector3(lookX, lookY, lookZ), damp(CAMERA.followRate * 1.6, dt));

    this.shakeAmount *= Math.exp(-5 * dt);
    const shake = this.shakeAmount * 0.12;
    camera.up.set(0, 1, 0);
    camera.lookAt(
      this.look.x + Math.sin(time * 37) * shake,
      this.look.y + Math.sin(time * 41 + 1) * shake,
      this.look.z + Math.sin(time * 29 + 2) * shake,
    );

    const fov = CAMERA.fov + clamp((target.speed - 10) * CAMERA.fovSpeedGain, 0, CAMERA.fovMaxGain);
    if (Math.abs(fov - camera.fov) > 0.01) {
      camera.fov += (fov - camera.fov) * damp(2, dt);
      camera.updateProjectionMatrix();
    }
    this.initialized = true;
  }
}
