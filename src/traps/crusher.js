import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A ceiling block that slams down when the player walks under it.
export class TrapCrusher {
    constructor(scene, colliders, opts) {
        const { x, y, z, w = 4, h = 0.6, d = 4 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.w = w; this.h = h; this.d = d;

        // The platform you walk on
        makeBox(scene, colliders, { x, y, z, w, h, d, material: MAT.platform });

        // Crusher block above
        const crusherY = y + 7;
        const { mesh, collider } = makeBox(scene, colliders, { x, y: crusherY, z, w: w*0.9, h: 1.5, d: d*0.9, material: MAT.trap, owner: this });
        this.mesh = mesh;
        this.collider = collider;
        this.restY = crusherY;
        this.crushY = y + 1.5;
        this.cw = w*0.9; this.ch = 1.5; this.cd = d*0.9;

        this.state = 'idle';
        this.timer = 0;
    }

    reset() {
        this.state = 'idle';
        this.timer = 0;
        this.mesh.position.y = this.restY;
        syncCollider(this.collider, this.mesh, this.cw, this.ch, this.cd);
    }

    update(dt, player, cb, level) {
        this.timer += dt;
        const under = Math.abs(player.pos.x - this.x) < this.w/2 &&
                      Math.abs(player.pos.z - this.z) < this.d/2 &&
                      player.pos.y < this.y + 2;

        if (this.state === 'idle' && under) {
            this.state = 'slamming';
            this.timer = 0;
        } else if (this.state === 'slamming') {
            const speed = 22;
            this.mesh.position.y -= speed * dt;
            if (this.mesh.position.y <= this.crushY) {
                this.mesh.position.y = this.crushY;
                this.state = 'down';
                this.timer = 0;
            }
        } else if (this.state === 'down') {
            if (this.timer > 0.6) this.state = 'rising';
        } else if (this.state === 'rising') {
            const speed = 5;
            this.mesh.position.y += speed * dt;
            if (this.mesh.position.y >= this.restY) {
                this.mesh.position.y = this.restY;
                this.state = 'idle';
            }
        }
        syncCollider(this.collider, this.mesh, this.cw, this.ch, this.cd);
    }
}
