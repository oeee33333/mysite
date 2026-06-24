import * as THREE from 'three';
import { MAT, makeBox, makeVolume, makeText } from './helpers.js';
import { TrapMovingPlatform } from './traps/movingPlatform.js';
import { TrapBoostPad } from './traps/boostPad.js';
import { TrapDoorLedge } from './traps/doorLedge.js';
import { TrapElevator } from './traps/elevator.js';
import { TrapFakeCar } from './traps/fakeCar.js';
import { TrapCrossing } from './traps/crossing.js';

export function buildLevel(scene) {
    const colliders = [];
    const traps = [];
    const billboards = [];

    const level = {
        scene,
        colliders,
        traps,
        billboards,
        spawn: new THREE.Vector3(),
        killY: -25,
        goal: null,
        goalVolume: null,
        reset: () => traps.forEach(t => t.reset && t.reset()),
        update: (dt, player, cb) => traps.forEach(t => t.update && t.update(dt, player, cb, level)),
    };

    const plat = (x, y, z, w = 4, d = 4, mat = MAT.platform) =>
        makeBox(scene, colliders, { x, y, z, w, h: 0.6, d, material: mat });

    // ============================================================
    // SECTION 1: SPAWN + FLOATING PLATFORM CHAIN (high altitude)
    // ============================================================
    const highY = 20;

    // Spawn platform (floating, away from building)
    makeBox(scene, colliders, { x: 0, y: highY, z: 0, w: 8, h: 2, d: 8, material: MAT.start, name: 'start' });
    level.spawn.set(0, highY + 2.2, 0);

    // Stepping platforms toward the building
    plat(0, highY + 0.5, 8, 3, 3);
    plat(0, highY + 1, 13, 3, 3);

    // Trap 1: Dodging platform (moves away when about to land)
    traps.push(new TrapMovingPlatform(scene, colliders, { x: 0, y: highY + 1.5, z: 19, w: 3.5, d: 3.5, axis: 'x', dodgeDist: 2.5 }));

    // Landing
    plat(0, highY + 2, 26, 4, 4);

    // Trap 2: Stop-on-approach platform (moves fast, large range, stops when you jump)
    traps.push(new TrapBoostPad(scene, colliders, { x: 0, y: highY + 2.5, z: 33, w: 3.5, d: 3.5, dir: new THREE.Vector3(1, 0, 0) }));

    // Landing
    plat(0, highY + 3, 41, 4, 4);

    // ============================================================
    // SECTION 2: THE BUILDING (2nd tallest floor = highY+3)
    // ============================================================
    const buildingY = highY + 3; // floor level the player enters
    const buildingZ = 48;

    // The door room + elevator lobby are both built by TrapDoorLedge.
    // Add a decorative building mass far to the left (no overlap with rooms).
    makeBox(scene, colliders, { x: -22, y: buildingY + 12, z: buildingZ, w: 8, h: 30, d: 12, material: MAT.building, name: 'building' });
    // Decorative mass to the right of the door room
    makeBox(scene, colliders, { x: 12, y: buildingY + 10, z: buildingZ, w: 8, h: 26, d: 12, material: MAT.building });

    // Connector platform from chain to building door room
    plat(0, buildingY, buildingZ - 6, 5, 4);

    // Trap 3: Door room + thin ledge
    // Door room sits at the building's 2nd tallest floor, centered at x=0
    const doorTrap = new TrapDoorLedge(scene, colliders, { x: 0, y: buildingY, z: buildingZ });
    traps.push(doorTrap);
    billboards.push(doorTrap.label);

    // The elevator is placed inside the lobby room that TrapDoorLedge created.
    // doorTrap.lobbyX / doorTrap.lobbyZ give the lobby center.
    const elevX = doorTrap.lobbyX;
    const elevZ = doorTrap.lobbyZ;

    // Trap 4: Elevator (descends to ground-floor lobby)
    // Ground lobby is at x=0 to line up with the alley.
    const groundLobbyZ = 95;
    const alleyStart = new THREE.Vector3(0, 2.2, groundLobbyZ);
    const elevTrap = new TrapElevator(scene, colliders, { x: elevX, y: buildingY, z: elevZ, exitPoint: alleyStart });
    traps.push(elevTrap);
    billboards.push(elevTrap.label);

    // ============================================================
    // SECTION 3: GROUND ELEVATOR LOBBY + ALLEY
    // ============================================================
    const alleyY = 0;
    // Ground elevator lobby (small room at x=0, exits to alley at +Z)
    makeBox(scene, colliders, { x: 0, y: alleyY, z: groundLobbyZ, w: 8, h: 0.6, d: 8, material: MAT.building });
    makeBox(scene, colliders, { x: -4, y: alleyY + 3, z: groundLobbyZ, w: 0.5, h: 6, d: 8, material: MAT.building });
    makeBox(scene, colliders, { x: 4, y: alleyY + 3, z: groundLobbyZ, w: 0.5, h: 6, d: 8, material: MAT.building });
    makeBox(scene, colliders, { x: 0, y: alleyY + 3, z: groundLobbyZ - 4, w: 8, h: 6, d: 0.5, material: MAT.building });
    // Front wall (+Z) with doorway to the alley
    const lobbyDoorW = 2.4;
    const lobbySideW = (8 - lobbyDoorW) / 2;
    makeBox(scene, colliders, { x: -4 + lobbySideW/2, y: alleyY + 3, z: groundLobbyZ + 4, w: lobbySideW, h: 6, d: 0.5, material: MAT.building });
    makeBox(scene, colliders, { x: 4 - lobbySideW/2, y: alleyY + 3, z: groundLobbyZ + 4, w: lobbySideW, h: 6, d: 0.5, material: MAT.building });
    makeBox(scene, colliders, { x: 0, y: alleyY + 5, z: groundLobbyZ + 4, w: lobbyDoorW, h: 2, d: 0.5, material: MAT.building });
    const lobbyLight = new THREE.PointLight(0xfff5e0, 1.0, 14);
    lobbyLight.position.set(0, alleyY + 4.5, groundLobbyZ);
    scene.add(lobbyLight);

    // Alley floor (long, narrow) — slightly lower than sidewalk to avoid z-fighting
    const alleyZ = 107;
    const alleyFloorY = alleyY - 0.2;
    // Connector from lobby doorway to alley
    makeBox(scene, colliders, { x: 0, y: alleyFloorY, z: groundLobbyZ + 8, w: 8, h: 0.6, d: 4, material: MAT.fake });
    makeBox(scene, colliders, { x: 0, y: alleyFloorY, z: alleyZ, w: 8, h: 0.6, d: 20, material: MAT.fake, name: 'alley' });
    // Alley walls
    makeBox(scene, colliders, { x: -4.5, y: alleyY + 3, z: alleyZ, w: 1, h: 6, d: 20, material: MAT.building });
    makeBox(scene, colliders, { x: 4.5, y: alleyY + 3, z: alleyZ, w: 1, h: 6, d: 20, material: MAT.building });

    // Trap 5: Alley car (left lane → switches right when close)
    traps.push(new TrapFakeCar(scene, colliders, { x: 0, y: alleyFloorY + 0.6, z: alleyZ }));

    // ============================================================
    // SECTION 4: OPEN AREA + PEDESTRIAN CROSSING + GOAL
    // ============================================================
    const openY = alleyY;
    const crossingZ = 141;
    // Approach sidewalk — extends directly from the alley to the crossing
    // (same height as alley floor to avoid step clipping)
    makeBox(scene, colliders, { x: 0, y: openY, z: 123, w: 20, h: 0.6, d: 24, material: MAT.platform });

    // Trap 6: Pedestrian crossing with truck
    const crossTrap = new TrapCrossing(scene, colliders, { x: 0, y: openY + 0.3, z: crossingZ });
    traps.push(crossTrap);
    billboards.push(crossTrap.label);

    // Far side sidewalk (after crossing) — connects to goal
    makeBox(scene, colliders, { x: 0, y: openY, z: crossingZ + 14, w: 20, h: 0.6, d: 16, material: MAT.platform });

    // ---- Goal (at floor level) ----
    const goalZ = crossingZ + 22;
    const goalMesh = makeBox(scene, colliders, { x: 0, y: openY + 0.3, z: goalZ, w: 5, h: 0.6, d: 5, material: MAT.goal, name: 'goal' });
    const beaconGeo = new THREE.CylinderGeometry(1.2, 1.2, 8, 24, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, openY + 4.3, goalZ);
    scene.add(beacon);
    level.goal = goalMesh.mesh;
    level.goalVolume = makeVolume(0, openY, goalZ, 5, 4, 5);
    level.beacon = beacon;

    // "GOAL" label
    const goalLabel = makeText('GOAL', { x: 0, y: openY + 5.5, z: goalZ, color: '#fbbf24', bg: 'rgba(0,0,0,0.6)' });
    scene.add(goalLabel.mesh);
    billboards.push(goalLabel);

    return level;
}
