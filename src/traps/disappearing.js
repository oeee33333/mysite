import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A pane of glass in a metal frame. The glass shatters when the player lands
// on it, but the frame around the edges remains solid and safe to stand on.
export class TrapDisappearing {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 4, h = 0.4, d = 4 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.w = w; this.h = h; this.d = d;
        this.frameW = 0.35; // thin safe frame border (glass is the main surface)

        // --- Frame (4 bars around the edge, solid & safe) ---
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x555560, roughness: 0.5, metalness: 0.6 });
        const fw = this.frameW;
        // front & back bars (along X)
        makeBox(scene, colliders, { x, y, z: z - d/2 + fw/2, w, h, d: fw, material: frameMat });
        makeBox(scene, colliders, { x, y, z: z + d/2 - fw/2, w, h, d: fw, material: frameMat });
        // left & right bars (along Z)
        makeBox(scene, colliders, { x: x - w/2 + fw/2, y, z, w: fw, h, d, material: frameMat });
        makeBox(scene, colliders, { x: x + w/2 - fw/2, y, z, w: fw, h, d, material: frameMat });

        // --- Glass pane (center, breaks on landing) ---
        const glassW = w - fw * 2;
        const glassD = d - fw * 2;
        const glassMat = new THREE.MeshStandardMaterial({
            color: 0x9fd8ff, roughness: 0.05, metalness: 0.1,
            transparent: true, opacity: 0.45,
        });
        const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(glassW, h * 0.6, glassD), glassMat);
        glassMesh.position.set(x, y, z);
        glassMesh.castShadow = false;
        glassMesh.receiveShadow = true;
        scene.add(glassMesh);
        this.glass = glassMesh;
        this.glassMat = glassMat;
        this.glassW = glassW; this.glassD = glassD; this.glassH = h * 0.6;

        // Glass collider (breakable)
        this.collider = {
            min: new THREE.Vector3(x - glassW/2, y - this.glassH/2, z - glassD/2),
            max: new THREE.Vector3(x + glassW/2, y + this.glassH/2, z + glassD/2),
            owner: this,
        };
        colliders.push(this.collider);

        // Shard pieces (for shatter animation)
        this.shards = [];
        const ns = 6;
        const sw = glassW / ns, sd = glassD / ns;
        for (let i = 0; i < ns; i++) {
            for (let j = 0; j < ns; j++) {
                const shard = new THREE.Mesh(
                    new THREE.BoxGeometry(sw * 0.9, this.glassH * 0.9, sd * 0.9),
                    glassMat
                );
                shard.position.set(
                    x - glassW/2 + sw * (i + 0.5),
                    y,
                    z - glassD/2 + sd * (j + 0.5)
                );
                shard.visible = false;
                scene.add(shard);
                this.shards.push({ mesh: shard, vel: new THREE.Vector3(), home: shard.position.clone() });
            }
        }

        this.state = 'solid';
        this.timer = 0;
    }

    reset() {
        this.state = 'solid';
        this.timer = 0;
        this.glass.visible = true;
        this.glassMat.opacity = 0.45;
        this.collider.min.set(this.x - this.glassW/2, this.y - this.glassH/2, this.z - this.glassD/2);
        this.collider.max.set(this.x + this.glassW/2, this.y + this.glassH/2, this.z + this.glassD/2);
        for (const s of this.shards) {
            s.mesh.visible = false;
            s.mesh.position.copy(s.home);
            s.mesh.rotation.set(0, 0, 0);
            s.vel.set(0, 0, 0);
        }
    }

    _disableCollider() {
        this.collider.min.set(9999, 9999, 9999);
        this.collider.max.set(9999, 9999, 9999);
    }

    update(dt, player, cb, level) {
        this.timer += dt;

        if (this.state === 'solid') {
            // Detect player landing on the GLASS area (not the frame)
            const onGlass =
                Math.abs(player.pos.x - this.x) < this.glassW/2 &&
                Math.abs(player.pos.z - this.z) < this.glassD/2 &&
                Math.abs(player.pos.y - (this.y + this.glassH/2 + 0.9)) < 1.3 &&
                player.vel.y < 0.5;
            if (onGlass) {
                this.state = 'cracking';
                this.timer = 0;
            }
        } else if (this.state === 'cracking') {
            // Brief crack warning
            this.glassMat.opacity = 0.45 + 0.3 * Math.abs(Math.sin(this.timer * 40));
            if (this.timer > 0.25) {
                this.state = 'shattered';
                this.timer = 0;
                this.glass.visible = false;
                this._disableCollider();
                // Launch shards
                for (const s of this.shards) {
                    s.mesh.visible = true;
                    s.vel.set((Math.random()-0.5)*3, 1 + Math.random()*2, (Math.random()-0.5)*3);
                }
                cb.toast('The glass shatters!', 'rgba(120,180,255,0.92)');
            }
        } else if (this.state === 'shattered') {
            for (const s of this.shards) {
                s.vel.y -= 20 * dt;
                s.mesh.position.addScaledVector(s.vel, dt);
                s.mesh.rotation.x += 3 * dt;
                s.mesh.rotation.z += 2 * dt;
            }
            if (this.timer > 2.5) {
                this.reset();
            }
        }
    }
}
