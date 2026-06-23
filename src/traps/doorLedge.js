import * as THREE from 'three';
import { MAT, makeBox, makeText, pointInVolume } from '../helpers.js';

// Layout (top-down). Front = -Z (spawn side), Back = +Z (goal side).
//
//          -Z (front / spawn side)
//        ┌──────────┐   ┌──────────┐
//        │ ELEVATOR │   │   DOOR   │
//        │  LOBBY   │   │   ROOM   │
//        │          │   │ (enter   │
//        │ (elev on │   │  from -Z)│
//        │  +Z wall)│   │          │
//        └────┬─────┘   └────┬─────┘
//             │              │
//             └─── beam ─────┘   (+Z / back side)
//          +Z (back / goal side)
//
// The DOOR ROOM (right, +X): player enters from -Z (front, open). The DOOR is
// on the +Z (back) wall. Outside the door (+Z), a narrow beam runs left (-X)
// along the back to the ELEVATOR LOBBY (left, -X), entering from its +Z wall.
// Inside the lobby, the ELEVATOR is on the -Z (front) wall — the player sees
// it straight ahead when entering from the back.
//
// Running straight out the door (+Z) without turning = fall.
export class TrapDoorLedge {
    constructor(scene, colliders, opts) {
        const { x, y, z } = opts;
        // (x, y, z) = center of the DOOR ROOM.
        this.x = x; this.y = y; this.z = z;

        const wallMat = MAT.building;
        const roomW = 8, roomD = 8;

        // ===================== DOOR ROOM (right, centered at x) =====================
        makeBox(scene, colliders, { x, y: y - 0.3, z, w: roomW, h: 0.6, d: roomD, material: wallMat });
        // Side walls: +X (outer), -X (shared with lobby)
        makeBox(scene, colliders, { x: x + roomW/2, y: y + 3, z, w: 0.5, h: 6, d: roomD, material: wallMat });
        makeBox(scene, colliders, { x: x - roomW/2, y: y + 3, z, w: 0.5, h: 6, d: roomD, material: wallMat });
        // Front wall (-Z) is OPEN (player enters from spawn side)
        // Back wall (+Z) with a DOORWAY gap
        const doorW = 2.4, doorH = 4.5;
        const backZ = z + roomD/2;
        const sideW = (roomW - doorW) / 2;
        makeBox(scene, colliders, { x: x - roomW/2 + sideW/2, y: y + 3, z: backZ, w: sideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x: x + roomW/2 - sideW/2, y: y + 3, z: backZ, w: sideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x, y: y + doorH + (6 - doorH)/2, z: backZ, w: doorW, h: 6 - doorH, d: 0.5, material: wallMat });

        // The door (fills the opening, slides open on collision)
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.7 });
        const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.2), doorMat);
        door.position.set(x, y + doorH/2, backZ);
        scene.add(door);
        this.door = door;
        this.doorW = doorW; this.doorH = doorH;
        this.doorOpen = false;
        this.doorTargetX = x;

        // "DOOR" label (on the inside face, facing the player)
        const label = makeText('DOOR', { x, y: y + doorH/2, z: backZ - 0.15, color: '#fff', bg: 'rgba(0,0,0,0.6)' });
        scene.add(label.mesh);
        this.label = label;

        // Room light
        const roomLight = new THREE.PointLight(0xfff5e0, 1.2, 16);
        roomLight.position.set(x, y + 4.5, z);
        scene.add(roomLight);

        // ===================== ELEVATOR LOBBY (left, -X) =====================
        const lobbyCenterX = x - roomW;
        const lobbyZ = z;
        makeBox(scene, colliders, { x: lobbyCenterX, y: y - 0.3, z: lobbyZ, w: roomW, h: 0.6, d: roomD, material: wallMat });
        // Walls: -X (outer), +X (shared with door room)
        makeBox(scene, colliders, { x: lobbyCenterX - roomW/2, y: y + 3, z: lobbyZ, w: 0.5, h: 6, d: roomD, material: wallMat });
        makeBox(scene, colliders, { x: lobbyCenterX + roomW/2, y: y + 3, z: lobbyZ, w: 0.5, h: 6, d: roomD, material: wallMat });
        // Front wall (-Z) with ELEVATOR doorway gap (elevator on the front/spawn side)
        const elevDoorW = 2.4, elevDoorH = 4.5;
        const lobbyFrontZ = lobbyZ - roomD/2;
        const elevSideW = (roomW - elevDoorW) / 2;
        makeBox(scene, colliders, { x: lobbyCenterX - roomW/2 + elevSideW/2, y: y + 3, z: lobbyFrontZ, w: elevSideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x: lobbyCenterX + roomW/2 - elevSideW/2, y: y + 3, z: lobbyFrontZ, w: elevSideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x: lobbyCenterX, y: y + elevDoorH + (6 - elevDoorH)/2, z: lobbyFrontZ, w: elevDoorW, h: 6 - elevDoorH, d: 0.5, material: wallMat });
        // Back wall (+Z) with an ENTRANCE opening (beam connects here)
        const entranceW = 2.0, entranceH = 4.5;
        const lobbyBackZ = lobbyZ + roomD/2;
        const entSideW = (roomW - entranceW) / 2;
        makeBox(scene, colliders, { x: lobbyCenterX - roomW/2 + entSideW/2, y: y + 3, z: lobbyBackZ, w: entSideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x: lobbyCenterX + roomW/2 - entSideW/2, y: y + 3, z: lobbyBackZ, w: entSideW, h: 6, d: 0.5, material: wallMat });
        makeBox(scene, colliders, { x: lobbyCenterX, y: y + entranceH + (6 - entranceH)/2, z: lobbyBackZ, w: entranceW, h: 6 - entranceH, d: 0.5, material: wallMat });

        // Lobby light
        const lobbyLight = new THREE.PointLight(0xfff5e0, 1.0, 16);
        lobbyLight.position.set(lobbyCenterX, y + 4.5, lobbyZ);
        scene.add(lobbyLight);

        // ===================== NARROW BEAM (connects door exit to lobby entrance) =====================
        // The beam runs along the OUTSIDE of the +Z (back) wall. The player exits
        // the door (moving +Z), steps onto the beam, walks along it toward -X,
        // then enters the lobby through its back entrance (moving -Z).
        const beamW = 1.2;
        const beamLen = x - lobbyCenterX + 2; // a bit longer to cover both openings
        const beamCenterX = (x + lobbyCenterX) / 2;
        const beamZ = backZ + beamW/2 + 0.05; // just outside the back wall
        makeBox(scene, colliders, {
            x: beamCenterX, y: y - 0.3, z: beamZ,
            w: beamLen, h: 0.6, d: beamW, material: MAT.platform,
        });

        // Store lobby position for the elevator (elevator on -Z/front wall of lobby)
        this.lobbyX = lobbyCenterX;
        this.lobbyZ = lobbyZ;

        // Door trigger volume (just inside the door, on the room side)
        this.doorTrigger = {
            min: new THREE.Vector3(x - doorW/2 - 0.3, y, backZ - 1.5),
            max: new THREE.Vector3(x + doorW/2 + 0.3, y + doorH, backZ + 0.3),
        };
    }

    reset() {
        this.doorOpen = false;
        this.doorTargetX = this.x;
        this.door.position.x = this.x;
        this.label.mesh.position.x = this.x;
    }

    update(dt, player, cb, level) {
        if (!this.doorOpen && pointInVolume(player.pos, this.doorTrigger)) {
            this.doorOpen = true;
            this.doorTargetX = this.x + this.doorW + 0.3; // slide right into wall
            cb.toast('The door creaks open...', 'rgba(180,140,80,0.92)');
        }
        this.door.position.x += (this.doorTargetX - this.door.position.x) * Math.min(1, dt * 6);
        this.label.mesh.position.x = this.door.position.x;
        this.label.update(cb.camera);
    }
}
