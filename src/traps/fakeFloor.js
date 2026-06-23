import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A bridge that looks solid but breaks apart under the player after a short delay.
export class TrapFakeFloor {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 4, h = 0.5, d = 5 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.w = w; this.h = h; this.d = d;

        // Make several planks so it can break apart visually
        this.planks = [];
        const n = 5;
        const plankD = d / n;
        for (let i = 0; i < n; i++) {
            const pz = z - d/2 + plankD * (i + 0.5);
            const { mesh, collider } = makeBox(scene, colliders, { x, y, z: pz, w, h, d: plankD * 0.92, material: MAT.platform, owner: this });
            mesh.material = mesh.material.clone();
            this.planks.push({ mesh, collider, homeY: y, homeZ: pz, vel: new THREE.Vector3(), broken: false, plankD });
        }

        this.state = 'solid';
        this.timer = 0;
    }

    reset() {
        for (const p of this.planks) {
            p.mesh.position.set(this.x, p.homeY, p.homeZ);
            p.mesh.rotation.set(0,0,0);
            p.mesh.visible = true;
            p.mesh.material.opacity = 1;
            p.mesh.material.transparent = false;
            p.broken = false;
            p.vel.set(0,0,0);
            syncCollider(p.collider, p.mesh, this.w, this.h, p.plankD * 0.92);
        }
        this.state = 'solid';
        this.timer = 0;
    }

    update(dt, player, cb, level) {
        this.timer += dt;

        if (this.state === 'solid') {
            const onTop = Math.abs(player.pos.x - this.x) < this.w/2 + 0.3 &&
                          player.pos.z > this.z - this.d/2 - 0.3 && player.pos.z < this.z + this.d/2 + 0.3 &&
                          Math.abs(player.pos.y - (this.y + this.h/2 + 0.9)) < 1.3;
            if (onTop) {
                this.state = 'cracking';
                this.timer = 0;
            }
        } else if (this.state === 'cracking') {
            // Flicker opacity as a warning
            for (const p of this.planks) {
                p.mesh.material.transparent = true;
                p.mesh.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(this.timer * 30));
            }
            if (this.timer > 0.5) {
                this.state = 'broken';
                this.timer = 0;
                for (const p of this.planks) {
                    p.broken = true;
                    p.vel.set((Math.random()-0.5)*2, 1 + Math.random()*2, (Math.random()-0.5)*2);
                    p.collider.min.set(9999,9999,9999);
                    p.collider.max.set(9999,9999,9999);
                }
                cb.toast('The bridge breaks!', 'rgba(220,40,40,0.92)');
            }
        } else if (this.state === 'broken') {
            for (const p of this.planks) {
                if (!p.broken) continue;
                p.vel.y -= 20 * dt;
                p.mesh.position.addScaledVector(p.vel, dt);
                p.mesh.rotation.x += 2 * dt;
                p.mesh.rotation.z += 1.5 * dt;
            }
            if (this.timer > 3) {
                // rebuild
                this.reset();
            }
        }
    }
}
