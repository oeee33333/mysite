import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A platform that moves horizontally back and forth — but stops dead the moment
// the player is about to land on it, causing them to miss and fall.
export class TrapBoostPad {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 3.5, h = 0.6, d = 3.5, dir = new THREE.Vector3(1,0,0) } = opts;
        this.homeX = x; this.homeY = y; this.homeZ = z;
        this.w = w; this.h = h; this.d = d;
        this.dir = dir.clone().normalize();
        this.range = 9;       // large travel range
        this.speed = 9;       // fast patrol speed

        const { mesh, collider } = makeBox(scene, colliders, { x, y, z, w, h, d, material: MAT.platform, owner: this });
        this.mesh = mesh;
        this.collider = collider;
        this.delta = new THREE.Vector3();

        this.phase = 0;       // position along travel as a signed offset
        this.vel = 1;         // travel direction (+1 / -1)
        this.stopped = false;
        this.stopTimer = 0;
    }

    reset() {
        this.mesh.position.set(this.homeX, this.homeY, this.homeZ);
        this.phase = 0;
        this.vel = 1;
        this.stopped = false;
        this.stopTimer = 0;
        this.delta.set(0, 0, 0);
    }

    update(dt, player, cb, level) {
        const prevX = this.collider.min.x + this.w/2;
        const prevZ = this.collider.min.z + this.d/2;

        // Detect player jumping toward the platform (airborne + in vicinity).
        // Stop IMMEDIATELY when the player leaves the previous platform.
        const p = player.pos;
        const airborne = !player.onGround;
        const above =
            p.x > this.mesh.position.x - this.w/2 - 2.0 &&
            p.x < this.mesh.position.x + this.w/2 + 2.0 &&
            p.z > this.mesh.position.z - this.d/2 - 2.0 &&
            p.z < this.mesh.position.z + this.d/2 + 2.0;
        const closeY = p.y > this.mesh.position.y && p.y < this.mesh.position.y + 5;

        if (airborne && above && closeY && !this.stopped) {
            this.stopped = true;
            this.stopTimer = 0;
            cb.toast('It stopped!', 'rgba(220,40,40,0.92)');
        }

        if (this.stopped) {
            this.stopTimer += dt;
            // Resume after the player has either landed or fallen past
            if (this.stopTimer > 1.4) {
                this.stopped = false;
            }
        } else {
            // Patrol back and forth along dir
            this.phase += this.vel * this.speed * dt;
            if (this.phase > this.range) { this.phase = this.range; this.vel = -1; }
            if (this.phase < -this.range) { this.phase = -this.range; this.vel = 1; }
            this.mesh.position.set(
                this.homeX + this.dir.x * this.phase,
                this.homeY,
                this.homeZ + this.dir.z * this.phase
            );
        }

        syncCollider(this.collider, this.mesh, this.w, this.h, this.d);
        this.delta.set(this.mesh.position.x - prevX, 0, this.mesh.position.z - prevZ);
    }
}
