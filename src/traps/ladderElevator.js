import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// An elevator door. When the player approaches and the door "opens", a ladder
// tumbles out of the doorway and falls onto the player, knocking them off.
export class TrapLadderElevator {
    constructor(scene, colliders, opts) {
        const { x, y, z } = opts;
        this.x = x; this.y = y; this.z = z;

        // Elevator shaft front wall with a doorway gap (two pieces)
        makeBox(scene, colliders, { x: x - 3, y: y + 5, z, w: 4, h: 10, d: 1, material: MAT.building });
        makeBox(scene, colliders, { x: x + 3, y: y + 5, z, w: 4, h: 10, d: 1, material: MAT.building });
        makeBox(scene, colliders, { x, y: y + 9.5, z, w: 2, h: 1, d: 1, material: MAT.building });

        // Sliding doors (two halves)
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x888899, roughness: 0.5, metalness: 0.4 });
        const doorL = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 0.2), doorMat);
        doorL.position.set(x - 0.5, y + 4, z);
        scene.add(doorL);
        const doorR = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 0.2), doorMat);
        doorR.position.set(x + 0.5, y + 4, z);
        scene.add(doorR);
        this.doorL = doorL;
        this.doorR = doorR;

        // The ladder (hidden inside shaft until released)
        const ladderGroup = new THREE.Group();
        const railMat = MAT.ladder;
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6, 0.12), railMat);
        railL.position.set(-0.4, 3, 0);
        ladderGroup.add(railL);
        const railR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6, 0.12), railMat);
        railR.position.set(0.4, 3, 0);
        ladderGroup.add(railR);
        for (let i = 0; i < 10; i++) {
            const rung = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), railMat);
            rung.position.set(0, 0.4 + i * 0.6, 0);
            ladderGroup.add(rung);
        }
        ladderGroup.position.set(x, y + 4, z - 0.3);
        ladderGroup.visible = false;
        scene.add(ladderGroup);
        this.ladder = ladderGroup;

        // Ladder collider (dynamic, falls on player)
        this.collider = { min: new THREE.Vector3(), max: new THREE.Vector3(), owner: this };
        colliders.push(this.collider);
        this.ladderW = 1.2; this.ladderH = 6; this.ladderD = 0.5;

        this.state = 'idle';
        this.timer = 0;
        this.ladderVel = new THREE.Vector3();
        this.ladderRot = 0;
        this.reset();
    }

    reset() {
        this.doorL.position.x = this.x - 0.5;
        this.doorR.position.x = this.x + 0.5;
        this.ladder.visible = false;
        this.ladder.position.set(this.x, this.y + 4, this.z - 0.3);
        this.ladder.rotation.set(0, 0, 0);
        this.ladderVel.set(0, 0, 0);
        this.ladderRot = 0;
        this.state = 'idle';
        this.timer = 0;
        // disable collider
        this.collider.min.set(9999,9999,9999);
        this.collider.max.set(9999,9999,9999);
    }

    update(dt, player, cb, level) {
        this.timer += dt;

        if (this.state === 'idle') {
            // Trigger when player approaches the door
            if (player.pos.z > this.z - 4 && player.pos.z < this.z + 1 && Math.abs(player.pos.x - this.x) < 3) {
                this.state = 'opening';
                this.timer = 0;
            }
        } else if (this.state === 'opening') {
            // Doors slide open
            this.doorL.position.x = this.x - 1.2;
            this.doorR.position.x = this.x + 1.2;
            if (this.timer > 0.5) {
                this.state = 'falling';
                this.timer = 0;
                this.ladder.visible = true;
                this.ladderVel.set(0, 0, 4); // flings out toward player
                cb.toast('Incoming ladder!', 'rgba(220,40,40,0.92)');
            }
        } else if (this.state === 'falling') {
            // Ladder tumbles out and down
            this.ladderVel.y -= 18 * dt;
            this.ladder.position.addScaledVector(this.ladderVel, dt);
            this.ladderRot += 3 * dt;
            this.ladder.rotation.x = this.ladderRot;
            syncCollider(this.collider, this.ladder, this.ladderW, this.ladderH, this.ladderD);

            if (this.ladder.position.y < this.y - 8) {
                this.state = 'done';
                this.collider.min.set(9999,9999,9999);
                this.collider.max.set(9999,9999,9999);
            }
        }
    }
}
