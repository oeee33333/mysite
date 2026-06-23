import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// Alley car: rushes at the player in the left lane, then smoothly switches to
// the right lane when close, to bait the player into dodging wrong.
// The car collider kills the player on contact.
export class TrapFakeCar {
    constructor(scene, colliders, opts) {
        const { x, y, z } = opts;
        this.cx = x; this.cy = y; this.cz = z;
        this.leftX = x - 2.0;
        this.rightX = x + 2.0;
        this.startZ = z + 18;
        this.endZ = z - 14;

        // Car
        const carGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 3.4), MAT.car);
        body.position.y = 0.6; body.castShadow = true; carGroup.add(body);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.7), new THREE.MeshStandardMaterial({ color: 0x222, roughness: 0.5 }));
        cabin.position.set(0, 1.4, -0.2); carGroup.add(cabin);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111, roughness: 0.8 });
        for (const [wx, wz] of [[-0.9,1.1],[0.9,1.1],[-0.9,-1.1],[0.9,-1.1]]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12), wheelMat);
            wheel.rotation.z = Math.PI/2; wheel.position.set(wx, 0.4, wz); carGroup.add(wheel);
        }
        const hl = new THREE.PointLight(0xfff0a0, 2, 14);
        hl.position.set(0, 0.8, -1.8); carGroup.add(hl);
        scene.add(carGroup);
        this.car = carGroup;

        // Collider
        this.collider = { min: new THREE.Vector3(), max: new THREE.Vector3(), owner: this };
        colliders.push(this.collider);
        this.w = 1.9; this.h = 2.2; this.d = 3.6;

        this.state = 'idle';
        this.timer = 0;
        this.switched = false;
        this.switchFromX = 0;
        this.switchToX = 0;
        this.switchProgress = 1;
        this.reset();
    }

    reset() {
        this.car.position.set(this.leftX, this.cy, this.startZ);
        this.car.rotation.set(0, 0, 0);
        this.state = 'waiting';
        this.timer = 0;
        this.switched = false;
        this.switchProgress = 1;
        this._sync();
    }

    _sync() {
        this.car.position.y = this.cy;
        syncCollider(this.collider, this.car, this.w, this.h, this.d);
    }

    _startSwitch(targetX) {
        this.switchFromX = this.car.position.x;
        this.switchToX = targetX;
        this.switchProgress = 0;
    }

    _intersectsPlayer(player) {
        const c = this.collider, h = player.half;
        return (
            player.pos.x + h.x > c.min.x && player.pos.x - h.x < c.max.x &&
            player.pos.y + h.y > c.min.y && player.pos.y - h.y < c.max.y &&
            player.pos.z + h.z > c.min.z && player.pos.z - h.z < c.max.z
        );
    }

    update(dt, player, cb, level) {
        this.timer += dt;

        // Smooth lane switch animation
        if (this.switchProgress < 1) {
            this.switchProgress = Math.min(1, this.switchProgress + dt * 3.5);
            const t = this.switchProgress;
            const e = t < 0.5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2;
            this.car.position.x = this.switchFromX + (this.switchToX - this.switchFromX) * e;
            this.car.rotation.z = Math.sin(t * Math.PI) * 0.15 * Math.sign(this.switchToX - this.switchFromX);
        } else {
            this.car.rotation.z = 0;
        }

        if (this.state === 'waiting') {
            if (player.pos.z > this.cz - 8 && player.pos.z < this.cz + 8 && player.pos.y < this.cy + 3) {
                this.state = 'rushing';
                this.timer = 0;
            }
        } else if (this.state === 'rushing') {
            const speed = 18;
            this.car.position.z -= speed * dt;

            // Always switch from left lane to right lane when close to player
            if (!this.switched && this.car.position.z < player.pos.z + 5 && this.switchProgress >= 1) {
                this.switched = true;
                this._startSwitch(this.rightX);
                cb.toast('Surprise!', 'rgba(220,40,40,0.92)');
            }

            // Hit check
            this._sync();
            if (this._intersectsPlayer(player)) {
                cb.kill('The car hit you!');
                return;
            }

            if (this.car.position.z < this.endZ) {
                this.state = 'cooldown';
                this.timer = 0;
            }
        } else if (this.state === 'cooldown') {
            // Stay in cooldown until the player respawns (reset() is called).
            // The car remains off-screen.
        }

        this._sync();
    }
}
