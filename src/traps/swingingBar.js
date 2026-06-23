import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A horizontal bar that swings across the path and knocks the player off.
export class TrapSwingingBar {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 6, h = 0.5, d = 0.5 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.w = w; this.h = h; this.d = d;

        // Pivot group at one end
        const pivot = new THREE.Group();
        pivot.position.set(x - w/2, y + 3, z);
        scene.add(pivot);
        this.pivot = pivot;

        // The bar extends from pivot
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.trap);
        bar.position.set(w/2, 0, 0);
        bar.castShadow = true;
        pivot.add(bar);
        this.bar = bar;

        // Collider for the bar (dynamic)
        this.collider = { min: new THREE.Vector3(), max: new THREE.Vector3(), owner: this };
        colliders.push(this.collider);

        this.angle = 0;
        this.speed = 1.6;
        this.dir = 1;
        this._sync();
    }

    reset() {
        this.angle = 0;
        this.pivot.rotation.z = 0;
        this.dir = 1;
        this._sync();
    }

    _sync() {
        // Bar world position: pivot + rotated offset
        const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
        const cx = this.pivot.position.x + (this.w/2) * cos;
        const cy = this.pivot.position.y - (this.w/2) * sin;
        const cz = this.pivot.position.z;
        this.collider.min.set(cx - this.w/2, cy - this.h/2, cz - this.d/2);
        this.collider.max.set(cx + this.w/2, cy + this.h/2, cz + this.d/2);
    }

    update(dt, player, cb, level) {
        this.angle += this.dir * this.speed * dt;
        if (this.angle > 0.9) this.dir = -1;
        if (this.angle < -0.9) this.dir = 1;
        this.pivot.rotation.z = this.angle;
        this._sync();
    }
}
