import * as THREE from 'three';
import { MAT, makeBox, makeText, pointInVolume } from '../helpers.js';

// An open area with a wide road. The goal is on the far side. A pedestrian
// crossing (zebra) with traffic lights spans the road. If the player crosses
// on a red light, or crosses outside the zebra zone, a truck drives along the
// road and hits them.
//
// The road runs along X. The player crosses along Z. Sidewalks are slightly
// raised above the road surface. Traffic light + instructions are on the FAR
// side (goal side) so the player sees them as they approach.
export class TrapCrossing {
    constructor(scene, colliders, opts) {
        const { x, y, z } = opts;
        this.x = x; this.y = y; this.z = z;

        const roadW = 20; // X (road length / traffic direction)
        const roadD = 10; // Z (crossing width)
        this.roadD = roadD;

        // Road surface (lower than sidewalks)
        makeBox(scene, colliders, { x, y: y - 0.3, z, w: roadW, h: 0.6, d: roadD, material: new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9 }) });

        // Sidewalks (approach side -Z and far side +Z), raised slightly
        makeBox(scene, colliders, { x, y: y - 0.15, z: z - roadD/2 - 4, w: roadW, h: 0.9, d: 8, material: new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.8 }) });
        makeBox(scene, colliders, { x, y: y - 0.15, z: z + roadD/2 + 4, w: roadW, h: 0.9, d: 8, material: new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.8 }) });

        // Zebra crossing — a narrow band centered at (x, z), 6 wide in X.
        // Only this zone is legal to cross on green.
        const crossW = 6;
        this.crossing = {
            min: new THREE.Vector3(x - crossW/2, y - 1, z - roadD/2),
            max: new THREE.Vector3(x + crossW/2, y + 5, z + roadD/2),
        };
        // Zebra stripes: bars along X, stacked across Z
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        for (let i = 0; i < 5; i++) {
            const s = new THREE.Mesh(new THREE.BoxGeometry(crossW, 0.02, 0.8), stripeMat);
            s.position.set(x, y + 0.02, z - 2.4 + i * 1.2);
            scene.add(s);
        }
        // Paint the illegal crossing areas (outside zebra) a different color
        const illegalMat = new THREE.MeshBasicMaterial({ color: 0x442222 });
        const illL = new THREE.Mesh(new THREE.BoxGeometry((roadW - crossW)/2, 0.02, roadD), illegalMat);
        illL.position.set(x - crossW/2 - (roadW - crossW)/4, y + 0.02, z); scene.add(illL);
        const illR = new THREE.Mesh(new THREE.BoxGeometry((roadW - crossW)/2, 0.02, roadD), illegalMat);
        illR.position.set(x + crossW/2 + (roadW - crossW)/4, y + 0.02, z); scene.add(illR);

        // Traffic light on the GOAL side (+Z) but lights face -Z (toward spawn/player)
        const goalSideZ = z + roadD/2 + 4;
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x333, roughness: 0.6, metalness: 0.4 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6, 8), poleMat);
        pole.position.set(x - 7, y + 3, goalSideZ); scene.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 0.7), poleMat);
        head.position.set(x - 7, y + 6.5, goalSideZ); scene.add(head);
        // Big bright lights on the -Z face of the head (facing spawn)
        this.redLight = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 1 }));
        this.redLight.position.set(x - 7, y + 7.2, goalSideZ - 0.4); scene.add(this.redLight);
        this.greenLight = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial({ color: 0x004400, emissive: 0x004400, emissiveIntensity: 0 }));
        this.greenLight.position.set(x - 7, y + 6.0, goalSideZ - 0.4); scene.add(this.greenLight);
        this.redMat = this.redLight.material; this.greenMat = this.greenLight.material;
        // Point lights to make them glow
        this.redGlow = new THREE.PointLight(0xff0000, 0, 12);
        this.redGlow.position.copy(this.redLight.position); scene.add(this.redGlow);
        this.greenGlow = new THREE.PointLight(0x00ff00, 0, 12);
        this.greenGlow.position.copy(this.greenLight.position); scene.add(this.greenGlow);

        // Instruction label on the goal side, facing the player (-Z)
        this.label = makeText('WAIT', { x: x + 7, y: y + 6.5, z: goalSideZ - 0.5, color: '#fff', bg: 'rgba(0,0,0,0.7)' });
        scene.add(this.label.mesh);

        // Truck (drives along X)
        const truck = new THREE.Group();
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 3), new THREE.MeshStandardMaterial({ color: 0x1a4d8f, roughness: 0.5 }));
        cab.position.set(0, 1.5, 0); truck.add(cab);
        const trailer = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.6 }));
        trailer.position.set(0, 1.8, 4.5); truck.add(trailer);
        for (const [wx, wz] of [[-1.3,1.2],[1.3,1.2],[-1.3,-1.2],[1.3,-1.2],[-1.3,4],[1.3,4],[-1.3,7],[1.3,7]]) {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.4,12), new THREE.MeshStandardMaterial({ color: 0x111 }));
            wheel.rotation.z = Math.PI/2; wheel.position.set(wx, 0.5, wz); truck.add(wheel);
        }
        truck.position.set(x - 22, y, z);
        truck.rotation.y = Math.PI/2; // cab faces +X (direction of travel)
        truck.visible = false;
        scene.add(truck);
        this.truck = truck;

        this.collider = { min: new THREE.Vector3(9999,9999,9999), max: new THREE.Vector3(9999,9999,9999), owner: this };
        colliders.push(this.collider);
        this.truckW = 3.2; this.truckH = 3.5; this.truckD = 10;

        // Light cycle: red -> green -> green-blink -> red
        // States: 'red', 'green', 'greenBlink'
        this.lightState = 'red';
        this.lightTimer = 0;
        this.redDuration = 8;       // longer red
        this.greenDuration = 6;     // longer green
        this.blinkDuration = 3;     // longer blink
        this.truckActive = false;
        this.truckDir = 1;
        this.violated = false;
        this.blinkOn = true;
        this.activated = false;     // lights don't cycle until player is near
        this.activateDelay = 4;     // stay red for this long after player approaches
        this.activateTimer = 0;
        // Proximity trigger (approach sidewalk area)
        this.proximity = {
            min: new THREE.Vector3(x - 12, y - 5, z - roadD/2 - 12),
            max: new THREE.Vector3(x + 12, y + 10, z - roadD/2),
        };
    }

    reset() {
        this.lightState = 'red';
        this.lightTimer = 0;
        this.truckActive = false;
        this.violated = false;
        this.activated = false;
        this.activateTimer = 0;
        this.truck.visible = false;
        this.truck.position.set(this.x - 22, this.y, this.z);
        this.collider.min.set(9999,9999,9999);
        this.collider.max.set(9999,9999,9999);
        this._updateLights();
    }

    get green() { return this.lightState === 'green'; }

    _updateLights() {
        if (this.lightState === 'red') {
            this.redMat.color.set(0xff0000);
            this.redMat.emissive.set(0xff0000);
            this.redMat.emissiveIntensity = 1;
            this.greenMat.color.set(0x003300);
            this.greenMat.emissive.set(0x000000);
            this.greenMat.emissiveIntensity = 0;
            this.redGlow.intensity = 3;
            this.greenGlow.intensity = 0;
            this.label.setText('WAIT');
        } else if (this.lightState === 'green') {
            this.redMat.color.set(0x330000);
            this.redMat.emissive.set(0x000000);
            this.redMat.emissiveIntensity = 0;
            this.greenMat.color.set(0x00ff00);
            this.greenMat.emissive.set(0x00ff00);
            this.greenMat.emissiveIntensity = 1;
            this.redGlow.intensity = 0;
            this.greenGlow.intensity = 3;
            this.label.setText('GO');
        } else { // greenBlink
            this.redMat.color.set(0x330000);
            this.redMat.emissive.set(0x000000);
            this.redMat.emissiveIntensity = 0;
            this.redGlow.intensity = 0;
            if (this.blinkOn) {
                this.greenMat.color.set(0x00ff00);
                this.greenMat.emissive.set(0x00ff00);
                this.greenMat.emissiveIntensity = 1;
                this.greenGlow.intensity = 3;
            } else {
                this.greenMat.color.set(0x003300);
                this.greenMat.emissive.set(0x000000);
                this.greenMat.emissiveIntensity = 0;
                this.greenGlow.intensity = 0;
            }
            this.label.setText('HURRY!');
        }
    }

    _syncTruck() {
        const t = this.truck.position;
        this.collider.min.set(t.x - this.truckW/2, t.y, t.z - this.truckD/2);
        this.collider.max.set(t.x + this.truckW/2, t.y + this.truckH, t.z + this.truckD/2);
    }

    _onRoad(p) {
        return p.x > this.x - 10 && p.x < this.x + 10 &&
               p.z > this.z - this.roadD/2 && p.z < this.z + this.roadD/2;
    }

    update(dt, player, cb, level) {
        this.lightTimer += dt;

        // Activation: when player enters proximity, start a delay then begin cycling
        if (!this.activated && pointInVolume(player.pos, this.proximity)) {
            if (this.activateTimer === 0) this.activateTimer = 0.01;
            this.activateTimer += dt;
            if (this.activateTimer > this.activateDelay) {
                this.activated = true;
                this.lightTimer = 0;
            }
        }

        // Light state machine (only cycles after activation)
        if (this.activated) {
            if (this.lightState === 'red' && this.lightTimer > this.redDuration) {
                this.lightState = 'green'; this.lightTimer = 0; this._updateLights();
            } else if (this.lightState === 'green' && this.lightTimer > this.greenDuration) {
                this.lightState = 'greenBlink'; this.lightTimer = 0; this.blinkTimer = 0; this._updateLights();
            } else if (this.lightState === 'greenBlink') {
                this.blinkTimer = (this.blinkTimer || 0) + dt;
                if (this.blinkTimer > 0.3) {
                    this.blinkOn = !this.blinkOn;
                    this.blinkTimer = 0;
                    this._updateLights();
                }
                if (this.lightTimer > this.blinkDuration) {
                    this.lightState = 'red'; this.lightTimer = 0; this.blinkOn = true; this._updateLights();
                }
            }
        }
        this.label.update(cb.camera);

        // Check violation only when player is on the road asphalt
        if (this._onRoad(player.pos) && !this.violated && !this.truckActive) {
            const inCrossing = pointInVolume(player.pos, this.crossing);
            // Violation if not in crossing zone OR light is red/blink
            if (!inCrossing || this.lightState === 'red') {
                this.violated = true;
                this.truckActive = true;
                // Truck always comes from -X (left) and drives toward +X (right/forward)
                this.truckDir = -1;
                this.truck.position.set(this.x - 22, this.y, this.z);
                this.truck.rotation.y = Math.PI/2; // cab faces +X (direction of travel)
                this.truck.visible = true;
                cb.toast('You crossed illegally!', 'rgba(220,40,40,0.92)');
            }
        }

        if (this.truckActive) {
            const speed = 30;
            this.truck.position.x -= this.truckDir * speed * dt;
            this._syncTruck();
            const c = this.collider, h = player.half;
            if (
                player.pos.x + h.x > c.min.x && player.pos.x - h.x < c.max.x &&
                player.pos.y + h.y > c.min.y && player.pos.y - h.y < c.max.y &&
                player.pos.z + h.z > c.min.z && player.pos.z - h.z < c.max.z
            ) {
                cb.kill('A truck hit you!');
                return;
            }
            if (Math.abs(this.truck.position.x - this.x) > 26) {
                this.truckActive = false;
                this.violated = false;
                this.truck.visible = false;
                this.collider.min.set(9999,9999,9999);
                this.collider.max.set(9999,9999,9999);
            }
        }
    }
}
