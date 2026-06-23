import * as THREE from 'three';
import { MAT, makeBox, makeText, pointInVolume } from '../helpers.js';

// Elevator lobby with an elevator. The ladder stands upright against the
// elevator doors. When the player presses E to open the doors, the ladder
// (no longer supported) falls forward toward the player — if it hits them,
// they die. If they dodge and step in, they can press E again to close the
// doors and descend to the ground-floor lobby.
export class TrapElevator {
    constructor(scene, colliders, opts) {
        const { x, y, z, exitPoint } = opts;
        this.x = x; this.y = y; this.z = z;
        this.exitPoint = exitPoint.clone();
        const wallMat = MAT.building;

        // The lobby front wall (-Z side, with elevator doorway) is built by TrapDoorLedge.
        // We only place the doors, ladder, shaft compartment, and interior here.
        // Elevator is on the -Z (front) wall; player enters lobby from +Z (back).
        const doorZ = z - 4;
        const doorW = 2.4, doorH = 4.5;

        // --- Elevator shaft compartment (a small room behind the doors, -Z side) ---
        const shaftDepth = 4;
        const shaftCenterZ = doorZ - shaftDepth/2 - 0.3;
        // Shaft floor
        makeBox(scene, colliders, { x, y: y - 0.3, z: shaftCenterZ, w: 4, h: 0.6, d: shaftDepth, material: wallMat });
        // Shaft side walls
        makeBox(scene, colliders, { x: x - 2, y: y + 3, z: shaftCenterZ, w: 0.5, h: 6, d: shaftDepth, material: wallMat });
        makeBox(scene, colliders, { x: x + 2, y: y + 3, z: shaftCenterZ, w: 0.5, h: 6, d: shaftDepth, material: wallMat });
        // Shaft back wall
        makeBox(scene, colliders, { x, y: y + 3, z: shaftCenterZ - shaftDepth/2, w: 4, h: 6, d: 0.5, material: wallMat });
        // Shaft ceiling
        makeBox(scene, colliders, { x, y: y + 6, z: shaftCenterZ, w: 4, h: 0.5, d: shaftDepth, material: wallMat });
        // Shaft light
        const shaftLight = new THREE.PointLight(0xfff5e0, 0.8, 10);
        shaftLight.position.set(x, y + 4.5, shaftCenterZ);
        scene.add(shaftLight);
        this.shaftCenterZ = shaftCenterZ;

        // --- Sliding elevator doors (fill the opening exactly) ---
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x9999aa, roughness: 0.3, metalness: 0.6 });
        const halfDoorW = doorW / 2;
        const doorL = new THREE.Mesh(new THREE.BoxGeometry(halfDoorW, doorH, 0.15), doorMat);
        doorL.position.set(x - halfDoorW/2, y + doorH/2, doorZ);
        scene.add(doorL);
        const doorR = new THREE.Mesh(new THREE.BoxGeometry(halfDoorW, doorH, 0.15), doorMat);
        doorR.position.set(x + halfDoorW/2, y + doorH/2, doorZ);
        scene.add(doorR);
        this.doorL = doorL; this.doorR = doorR;
        this.doorW = doorW; this.doorH = doorH;
        this.doorZ = doorZ;
        // Closed positions
        this.doorLClosedX = x - halfDoorW/2;
        this.doorRClosedX = x + halfDoorW/2;
        // Open positions (slide apart into walls)
        this.doorLOpenX = x - halfDoorW - 0.3;
        this.doorROpenX = x + halfDoorW + 0.3;
        this.doorAnim = 0; // 0 = closed, 1 = open

        // "ELEVATOR" label above the doors (on the lobby-facing side, +Z)
        const label = makeText('ELEVATOR', { x, y: y + 5.2, z: doorZ + 0.2, color: '#fff', bg: 'rgba(0,0,0,0.6)' });
        scene.add(label.mesh);
        this.label = label;

        // --- The ladder: stands upright against the elevator door (inside shaft) ---
        // Pivot at the bottom-front so it rotates forward (toward -Z, toward player).
        const ladderGroup = new THREE.Group();
        const railMat = MAT.ladder;
        const ladderLen = 4.2;
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.12, ladderLen, 0.12), railMat);
        railL.position.set(-0.4, ladderLen/2, 0); ladderGroup.add(railL);
        const railR = new THREE.Mesh(new THREE.BoxGeometry(0.12, ladderLen, 0.12), railMat);
        railR.position.set(0.4, ladderLen/2, 0); ladderGroup.add(railR);
        for (let i = 0; i < 7; i++) {
            const rung = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), railMat);
            rung.position.set(0, 0.3 + i * 0.6, 0); ladderGroup.add(rung);
        }
        // Pivot at bottom, positioned just behind the doors (toward -Z / shaft side)
        ladderGroup.position.set(x, y + 0.1, doorZ - 0.1);
        scene.add(ladderGroup);
        this.ladder = ladderGroup;
        this.ladderLen = ladderLen;

        // Ladder collider (dynamic)
        this.collider = { min: new THREE.Vector3(9999,9999,9999), max: new THREE.Vector3(9999,9999,9999), owner: this };
        colliders.push(this.collider);
        this.ladderW = 1.0;

        // Elevator interior trigger (inside the shaft compartment)
        this.elevTrigger = {
            min: new THREE.Vector3(x - 1.5, y, this.shaftCenterZ - 1.5),
            max: new THREE.Vector3(x + 1.5, y + 4, this.shaftCenterZ + 1.5),
        };
        // Prompt trigger (near the doors, on lobby side = +Z)
        this.promptTrigger = {
            min: new THREE.Vector3(x - 2.5, y, doorZ + 0.5),
            max: new THREE.Vector3(x + 2.5, y + 4, doorZ + 3.5),
        };

        // Door blocker collider (blocks the doorway when doors are closed)
        this.blocker = {
            min: new THREE.Vector3(x - doorW/2, y, doorZ - 0.3),
            max: new THREE.Vector3(x + doorW/2, y + doorH, doorZ + 0.3),
        };
        colliders.push(this.blocker);

        // States: closed -> opening -> ladderFalling -> open -> closing -> descending -> done
        this.state = 'closed';
        this.timer = 0;
        this.ladderAngle = 0;
        this.ladderVel = 0;
        this.used = false;
        this.descending = false;
    }

    _enableBlocker(on) {
        if (on) {
            this.blocker.min.set(this.x - this.doorW/2, this.y, this.doorZ - 0.3);
            this.blocker.max.set(this.x + this.doorW/2, this.y + this.doorH, this.doorZ + 0.3);
        } else {
            this.blocker.min.set(9999,9999,9999);
            this.blocker.max.set(9999,9999,9999);
        }
    }

    reset() {
        this.state = 'closed';
        this.timer = 0;
        this.ladderAngle = 0;
        this.ladderVel = 0;
        this.used = false;
        this.descending = false;
        this.doorAnim = 0;
        this._updateDoorPositions();
        this._enableBlocker(true);
        this.ladder.rotation.x = 0;
        this.collider.min.set(9999,9999,9999);
        this.collider.max.set(9999,9999,9999);
    }

    _updateDoorPositions() {
        const t = this.doorAnim;
        this.doorL.position.x = this.doorLClosedX + (this.doorLOpenX - this.doorLClosedX) * t;
        this.doorR.position.x = this.doorRClosedX + (this.doorROpenX - this.doorRClosedX) * t;
    }

    _syncLadderCollider() {
        // Ladder pivots at (x, y+0.1, doorZ-0.1), rotates around X axis.
        // When angle=0 it's upright; as angle increases it falls toward +Z (into lobby).
        const ang = this.ladderAngle;
        const px = this.x, py = this.y + 0.1, pz = this.doorZ - 0.1;
        // Top of ladder position (falls toward +Z)
        const topZ = pz + Math.sin(ang) * this.ladderLen;
        const topY = py + Math.cos(ang) * this.ladderLen;
        const cx = px;
        const cy = (py + topY) / 2;
        const cz = (pz + topZ) / 2;
        this.collider.min.set(cx - this.ladderW/2, cy - this.ladderLen/2, cz - 0.4);
        this.collider.max.set(cx + this.ladderW/2, cy + this.ladderLen/2, cz + 0.4);
    }

    update(dt, player, cb, level) {
        this.timer += dt;
        this.label.update(cb.camera);

        // --- Prompts based on state ---
        if (this.state === 'closed' && pointInVolume(player.pos, this.promptTrigger)) {
            cb.setPrompt('Press <kbd>E</kbd> to open elevator');
            cb.requestInteract(() => {
                if (this.state === 'closed') {
                    this.state = 'opening';
                    this.timer = 0;
                }
            });
        } else if (this.state === 'open' && pointInVolume(player.pos, this.elevTrigger)) {
            cb.setPrompt('Press <kbd>E</kbd> to close doors & descend');
            cb.requestInteract(() => {
                if (this.state === 'open' && !this.used) {
                    this.state = 'closing';
                    this._enableBlocker(true); // re-block doorway during close
                    this.timer = 0;
                }
            });
        }

        // --- State machine ---
        if (this.state === 'opening') {
            // Animate doors opening
            this.doorAnim = Math.min(1, this.doorAnim + dt * 2);
            this._updateDoorPositions();
            if (this.doorAnim >= 1) {
                this._enableBlocker(false); // doors fully open, remove blocker
                this.state = 'ladderFalling';
                this.timer = 0;
                this.ladderAngle = 0;
                this.ladderVel = 0;
                cb.toast('The ladder loses support!', 'rgba(220,40,40,0.92)');
            }
        } else if (this.state === 'ladderFalling') {
            // Ladder falls forward (rotates around X, toward -Z / player)
            this.ladderVel += 5 * dt;
            this.ladderAngle += this.ladderVel * dt;
            this.ladder.rotation.x = this.ladderAngle; // positive = falls toward +Z (into lobby)
            this._syncLadderCollider();

            // Hit check
            if (this._intersectsPlayer(player)) {
                cb.kill('The ladder fell on you!');
                return;
            }

            // Once fallen past ~80°, it's down; doors stay open
            if (this.ladderAngle > Math.PI / 2 + 0.1) {
                this.state = 'open';
                this.collider.min.set(9999,9999,9999);
                this.collider.max.set(9999,9999,9999);
            }
        } else if (this.state === 'open') {
            // Player can step in and press E to descend (handled by prompt above)
        } else if (this.state === 'closing') {
            this.doorAnim = Math.max(0, this.doorAnim - dt * 2);
            this._updateDoorPositions();
            if (this.doorAnim <= 0) {
                this.state = 'descending';
                this.timer = 0;
                cb.toast('Descending...', 'rgba(80,180,255,0.92)');
            }
        } else if (this.state === 'descending') {
            // Brief descent animation, then teleport
            if (this.timer > 1.5) {
                this.used = true;
                player.pos.copy(this.exitPoint);
                player.pos.y += 0.5;
                player.vel.set(0, 0, 0);
                this.state = 'done';
            }
        }
    }

    _intersectsPlayer(player) {
        const c = this.collider;
        const h = player.half;
        return (
            player.pos.x + h.x > c.min.x && player.pos.x - h.x < c.max.x &&
            player.pos.y + h.y > c.min.y && player.pos.y - h.y < c.max.y &&
            player.pos.z + h.z > c.min.z && player.pos.z - h.z < c.max.z
        );
    }
}
