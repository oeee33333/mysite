import * as THREE from 'three';
import { MAT, makeBox, syncCollider, pointInVolume } from '../helpers.js';

// Platform that slides sideways when the player is about to land on it.
export class TrapMovingPlatform {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 3.5, h = 0.6, d = 3.5, axis = 'x', dodgeDist = 2.5 } = opts;
        this.axis = axis;
        this.dodgeDist = dodgeDist;
        this.homeX = x; this.homeY = y; this.homeZ = z;
        this.w = w; this.h = h; this.d = d;

        const { mesh, collider } = makeBox(scene, colliders, { x, y, z, w, h, d, material: MAT.platform, owner: this });
        this.mesh = mesh;
        this.collider = collider;
        this.delta = new THREE.Vector3();

        this.state = 'idle'; // idle -> dodging -> returning
        this.dodgeDir = 1;   // always dodge to the right (+x)
        this.timer = 0;
        this.triggered = false;
    }

    reset() {
        this.mesh.position.set(this.homeX, this.homeY, this.homeZ);
        this.state = 'idle';
        this.triggered = false;
        this.timer = 0;
        this.delta.set(0,0,0);
    }

    update(dt, player, cb, level) {
        // Detect player approaching from above (about to land)
        const p = player.pos;
        const above = p.x > this.homeX - this.w/2 - 1 && p.x < this.homeX + this.w/2 + 1 &&
                      p.z > this.homeZ - this.d/2 - 1 && p.z < this.homeZ + this.d/2 + 1;
        const falling = player.vel.y < -1;
        const closeY = p.y > this.homeY + 0.3 && p.y < this.homeY + 3.5;

        if (this.state === 'idle' && above && falling && closeY && !this.triggered) {
            this.triggered = true;
            this.state = 'dodging';
            this.dodgeDir = 1; // always dodge right
            cb.toast('Nope.', 'rgba(220,40,40,0.92)');
        }

        if (this.state === 'dodging') {
            const target = (this.axis === 'x' ? this.homeX : this.homeZ) + this.dodgeDir * this.dodgeDist;
            const cur = this.axis === 'x' ? this.mesh.position.x : this.mesh.position.z;
            const speed = 26;
            const dir = Math.sign(target - cur);
            const next = cur + dir * speed * dt;
            if ((dir > 0 && next >= target) || (dir < 0 && next <= target) || dir === 0) {
                if (this.axis === 'x') this.mesh.position.x = target; else this.mesh.position.z = target;
                this.state = 'returning';
                this.timer = 0;
            } else {
                if (this.axis === 'x') this.mesh.position.x = next; else this.mesh.position.z = next;
            }
        } else if (this.state === 'returning') {
            this.timer += dt;
            if (this.timer > 1.2) {
                const target = this.axis === 'x' ? this.homeX : this.homeZ;
                const cur = this.axis === 'x' ? this.mesh.position.x : this.mesh.position.z;
                const speed = 6;
                const dir = Math.sign(target - cur);
                const next = cur + dir * speed * dt;
                if ((dir > 0 && next >= target) || (dir < 0 && next <= target) || dir === 0) {
                    if (this.axis === 'x') this.mesh.position.x = target; else this.mesh.position.z = target;
                    this.state = 'idle';
                    this.triggered = false;
                } else {
                    if (this.axis === 'x') this.mesh.position.x = next; else this.mesh.position.z = next;
                }
            }
        }

        // Track delta for carrying player
        const prevX = this.collider.min.x + this.w/2;
        const prevZ = this.collider.min.z + this.d/2;
        syncCollider(this.collider, this.mesh, this.w, this.h, this.d);
        this.delta.set(this.mesh.position.x - prevX, 0, this.mesh.position.z - prevZ);
    }
}
