import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A treadmill platform that pushes the player backward (toward -Z, i.e., back
// toward the start), making forward progress difficult.
export class TrapTreadmill {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 4, h = 0.6, d = 6 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.w = w; this.h = h; this.d = d;

        const { mesh, collider } = makeBox(scene, colliders, { x, y, z, w, h, d, material: MAT.platform, owner: this });
        this.mesh = mesh;
        this.collider = collider;
        this.owner = this;

        // Visual stripes that scroll to show motion
        this.stripes = [];
        for (let i = 0; i < 6; i++) {
            const s = new THREE.Mesh(new THREE.BoxGeometry(w*0.9, 0.02, 0.3), new THREE.MeshBasicMaterial({ color: 0x222230 }));
            s.position.set(x, y + h/2 + 0.01, z - d/2 + (i + 0.5) * (d/6));
            scene.add(s);
            this.stripes.push(s);
        }

        this.pushStrength = 4.5; // horizontal acceleration applied to player
        this.t = 0;
    }

    reset() {
        this.t = 0;
    }

    update(dt, player, cb, level) {
        this.t += dt;
        // Scroll stripes toward -Z (backward)
        const scrollSpeed = 3;
        for (const s of this.stripes) {
            s.position.z -= scrollSpeed * dt;
            if (s.position.z < this.z - this.d/2) s.position.z += this.d;
        }

        // If player is standing on this platform, push them backward
        const onTop = Math.abs(player.pos.x - this.x) < this.w/2 + 0.2 &&
                      Math.abs(player.pos.z - this.z) < this.d/2 + 0.2 &&
                      Math.abs(player.pos.y - (this.y + this.h/2 + 0.9)) < 1.2;
        if (onTop) {
            player.vel.z += this.pushStrength * dt;
            // Also nudge position so it's clearly backward
            // (velocity integration handles it; small direct nudge for feel)
        }
    }
}
