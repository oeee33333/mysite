import * as THREE from 'three';

// First-person player with AABB-vs-platform collision and gravity.
export class Player {
    constructor(camera, level) {
        this.camera = camera;
        this.level = level;

        // Player AABB half-extents (capsule-ish box)
        this.half = new THREE.Vector3(0.35, 0.9, 0.35);
        this.eyeHeight = 1.55;

        this.pos = new THREE.Vector3();
        this.vel = new THREE.Vector3();
        this.onGround = false;
        this.groundedOn = null; // platform object reference (for moving platforms)

        // Movement tuning
        this.walkAccel = 98;   // +30%
        this.airAccel = 31;    // +30%
        this.maxSpeed = 10.4;  // +30%
        this.friction = 10;
        this.jumpSpeed = 10.0;
        this.gravity = 25;

        this.yaw = 0;
        this.pitch = 0;

        this._tmp = new THREE.Vector3();
        this._forward = new THREE.Vector3();
        this._right = new THREE.Vector3();
    }

    respawn(point) {
        this.pos.copy(point);
        this.pos.y += 0.1;
        this.vel.set(0, 0, 0);
        this.onGround = false;
        this.groundedOn = null;
        this.yaw = 0;
        this.pitch = 0;
        this._syncCamera();
    }

    _syncCamera() {
        this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
        const e = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(e);
    }

    update(dt, keys, yaw, pitch, level, cb) {
        this.yaw = yaw;
        this.pitch = pitch;

        // Desired horizontal direction from input (relative to yaw)
        this._forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        this._right.set(Math.cos(yaw), 0, -Math.sin(yaw));

        const wish = new THREE.Vector3();
        if (keys['KeyW'] || keys['ArrowUp']) wish.add(this._forward);
        if (keys['KeyS'] || keys['ArrowDown']) wish.sub(this._forward);
        if (keys['KeyD'] || keys['ArrowRight']) wish.add(this._right);
        if (keys['KeyA'] || keys['ArrowLeft']) wish.sub(this._right);
        if (wish.lengthSq() > 0) wish.normalize();

        const accel = this.onGround ? this.walkAccel : this.airAccel;
        this.vel.x += wish.x * accel * dt;
        this.vel.z += wish.z * accel * dt;

        // Friction on ground
        if (this.onGround) {
            const sp = Math.hypot(this.vel.x, this.vel.z);
            if (sp > 0.001) {
                const drop = sp * this.friction * dt;
                const f = Math.max(0, sp - drop) / sp;
                this.vel.x *= f;
                this.vel.z *= f;
            }
        }

        // Clamp horizontal speed
        const hs = Math.hypot(this.vel.x, this.vel.z);
        if (hs > this.maxSpeed) {
            this.vel.x = this.vel.x / hs * this.maxSpeed;
            this.vel.z = this.vel.z / hs * this.maxSpeed;
        }

        // Auto-jump: if grounded and moving toward an edge with a small step-up
        // or small drop, automatically jump to smooth out parkour.
        if (this.onGround && (Math.abs(this.vel.x) > 0.5 || Math.abs(this.vel.z) > 0.5)) {
            if (this._shouldAutoJump(level)) {
                this.vel.y = this.jumpSpeed * 0.85;
                this.onGround = false;
                this.groundedOn = null;
            }
        }

        // Manual jump
        if ((keys['Space']) && this.onGround) {
            this.vel.y = this.jumpSpeed;
            this.onGround = false;
            this.groundedOn = null;
        }

        // Gravity
        this.vel.y -= this.gravity * dt;

        // Move with collision against level colliders (AABB sweep per-axis).
        // Y must be resolved FIRST so the player lands on top of platforms
        // before horizontal moves run — otherwise a platform the player is
        // falling onto is treated as a wall and shoves the player sideways.
        this._moveAxis('y', dt, level);
        this._moveAxis('x', dt, level);
        this._moveAxis('z', dt, level);

        // Carry by moving platform
        if (this.groundedOn && this.groundedOn.delta) {
            this.pos.x += this.groundedOn.delta.x;
            this.pos.z += this.groundedOn.delta.z;
        }

        // Fall death
        if (this.pos.y < level.killY) {
            cb.kill('You fell into the void.');
            return;
        }

        // Goal check
        if (level.goalVolume && this._inVolume(level.goalVolume)) {
            cb.win();
            return;
        }

        this._syncCamera();
    }

    _moveAxis(axis, dt, level) {
        const delta = this.vel[axis] * dt;
        if (delta === 0) return;
        this.pos[axis] += delta;

        // Vertical skin: when moving horizontally AND grounded, ignore colliders
        // whose top is at or just below the player's feet (the floor being stood
        // on). When airborne (jumping), treat ALL colliders as walls to prevent
        // clipping into slabs.
        const SKIN = 0.1;

        const colliders = level.colliders;
        for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            if (axis !== 'y' && this.onGround) {
                // Skip if this collider is the floor we're standing on / below feet.
                const feet = this.pos.y - this.half.y;
                if (c.max.y <= feet + SKIN) continue;
                // Skip if this collider is a ceiling just above our head.
                const head = this.pos.y + this.half.y;
                if (c.min.y >= head - SKIN) continue;
            }
            if (this._intersects(c)) {
                // Resolve
                if (axis === 'y') {
                    if (delta < 0) {
                        // landed on top
                        this.pos.y = c.max.y + this.half.y;
                        this.vel.y = 0;
                        if (!this.onGround) {
                            this.onGround = true;
                            this.groundedOn = c.owner || null;
                        } else {
                            this.groundedOn = c.owner || null;
                        }
                    } else {
                        // hit head
                        this.pos.y = c.min.y - this.half.y;
                        this.vel.y = 0;
                    }
                } else if (axis === 'x') {
                    if (delta < 0) this.pos.x = c.max.x + this.half.x;
                    else this.pos.x = c.min.x - this.half.x;
                    this.vel.x = 0;
                } else {
                    if (delta < 0) this.pos.z = c.max.z + this.half.z;
                    else this.pos.z = c.min.z - this.half.z;
                    this.vel.z = 0;
                }
            }
        }

        // If moving vertically and not colliding, we may have left ground
        if (axis === 'y' && delta !== 0) {
            // re-check ground contact below
            let stillGrounded = false;
            const probe = this.pos.clone();
            probe.y -= 0.06;
            const savedY = this.pos.y;
            this.pos.y = probe.y;
            for (let i = 0; i < colliders.length; i++) {
                if (this._intersects(colliders[i])) { stillGrounded = true; break; }
            }
            this.pos.y = savedY;
            if (!stillGrounded) {
                this.onGround = false;
                this.groundedOn = null;
            }
        }
    }

    _intersects(c) {
        // c is {min:Vector3, max:Vector3}
        return (
            this.pos.x + this.half.x > c.min.x &&
            this.pos.x - this.half.x < c.max.x &&
            this.pos.y + this.half.y > c.min.y &&
            this.pos.y - this.half.y < c.max.y &&
            this.pos.z + this.half.z > c.min.z &&
            this.pos.z - this.half.z < c.max.z
        );
    }

    _inVolume(v) {
        return (
            this.pos.x > v.min.x && this.pos.x < v.max.x &&
            this.pos.y > v.min.y && this.pos.y < v.max.y &&
            this.pos.z > v.min.z && this.pos.z < v.max.z
        );
    }

    // Check if the player should auto-jump: walking toward an edge where the
    // ground ahead is lower than current (a step down) but not a deadly drop.
    _shouldAutoJump(level) {
        // Movement direction (horizontal)
        const dirX = this.vel.x, dirZ = this.vel.z;
        const sp = Math.hypot(dirX, dirZ);
        if (sp < 0.5) return false;
        const nx = dirX / sp, nz = dirZ / sp;

        // Probe point ahead of the player (at feet level)
        const probeDist = 0.8;
        const feetY = this.pos.y - this.half.y;
        const px = this.pos.x + nx * probeDist;
        const pz = this.pos.z + nz * probeDist;

        // Check if there's ground at current level ahead (within step tolerance)
        const stepTolerance = 0.5; // if ground ahead is within this much below, it's a step
        const colliders = level.colliders;
        let groundAhead = false;
        for (let i = 0; i < colliders.length; i++) {
            const c = colliders[i];
            // Is the probe point horizontally over this collider?
            if (px > c.min.x && px < c.max.x && pz > c.min.z && pz < c.max.z) {
                // Is the top of this collider near feet level (within step tolerance)?
                if (c.max.y > feetY - stepTolerance && c.max.y <= feetY + 0.1) {
                    groundAhead = true;
                    break;
                }
            }
        }
        // Auto-jump if there's NO ground ahead at step level (about to walk off an edge)
        return !groundAhead;
    }
}
