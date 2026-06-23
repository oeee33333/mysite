import * as THREE from 'three';
import { MAT, makeBox, syncCollider } from '../helpers.js';

// A door in a wall that leads onto a narrow walkway along the side of a building.
// The troll: the walkway is real but extremely narrow, and a gust (visual) plus
// a tilting section makes it easy to fall. Also the door slams shut behind you.
export class TrapDoorWalkway {
    constructor(scene, colliders, opts) {
        const { x, y, z, buildingX, walkLen = 12 } = opts;
        this.x = x; this.y = y; this.z = z;
        this.buildingX = buildingX;
        this.walkLen = walkLen;

        // Wall with a doorway (two wall pieces flanking a gap)
        const wallMat = MAT.building;
        makeBox(scene, colliders, { x: x - 3, y: y + 3, z, w: 4, h: 6, d: 1, material: wallMat });
        makeBox(scene, colliders, { x: x + 3, y: y + 3, z, w: 4, h: 6, d: 1, material: wallMat });
        // lintel
        makeBox(scene, colliders, { x, y: y + 5.5, z, w: 2, h: 1, d: 1, material: wallMat });

        // Floor on both sides of the doorway so the player has ground to stand on
        // In front of the door (approach side, -Z)
        makeBox(scene, colliders, { x, y: y - 0.3, z: z - 2.5, w: 5, h: 0.6, d: 3, material: MAT.platform });
        // Behind the door (threshold, connecting to the walkway)
        makeBox(scene, colliders, { x, y: y - 0.3, z: z + 1.5, w: 5, h: 0.6, d: 3, material: MAT.platform });

        // The narrow walkway along the building wall (very thin, 1.2 wide)
        const walkW = 1.2;
        const walk = makeBox(scene, colliders, {
            x: buildingX - 0.5, y, z: z + walkLen/2, w: walkW, h: 0.4, d: walkLen, material: MAT.platform,
        });
        this.walk = walk.mesh;

        // A tilting section in the middle of the walkway (troll)
        const tilt = makeBox(scene, colliders, {
            x: buildingX - 0.5, y, z: z + walkLen/2, w: walkW, h: 0.4, d: 3, material: MAT.trap, owner: this,
        });
        this.tilt = tilt.mesh;
        this.tiltCollider = tilt.collider;
        this.tiltHomeY = y;
        this.tiltAngle = 0;
        this.tiltDir = 1;
        this.tiltActive = false;

        // Door (visual, slams shut)
        const door = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 0.2), new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.7 }));
        door.position.set(x, y + 2, z);
        scene.add(door);
        this.door = door;
        this.doorOpen = true;
        this.doorTimer = 0;

        // Railing? No — that would be too kind. Leave it open.
    }

    reset() {
        this.tiltActive = false;
        this.tiltAngle = 0;
        this.tilt.rotation.z = 0;
        this.tilt.position.y = this.tiltHomeY;
        this.doorOpen = true;
        this.door.position.x = this.x;
        this.doorTimer = 0;
    }

    update(dt, player, cb, level) {
        // Slam door shut once player passes through
        if (this.doorOpen && player.pos.z > this.z + 1.5) {
            this.doorOpen = false;
            this.door.position.x = this.x;
            cb.toast('The door slams behind you!', 'rgba(180,80,40,0.92)');
        }

        // Activate tilt when player is on the tilt section
        const onTilt = player.pos.z > this.z + this.walkLen/2 - 2 && player.pos.z < this.z + this.walkLen/2 + 2 &&
                       Math.abs(player.pos.x - (this.buildingX - 0.5)) < 1.5;
        if (onTilt) {
            this.tiltActive = true;
        }
        if (this.tiltActive) {
            this.tiltAngle += this.tiltDir * 0.9 * dt;
            if (Math.abs(this.tiltAngle) > 0.35) this.tiltDir *= -1;
            this.tilt.rotation.z = this.tiltAngle;
            // nudge collider position slightly so it feels unstable
            this.tilt.position.y = this.tiltHomeY + Math.sin(performance.now() * 0.01) * 0.05;
            syncCollider(this.tiltCollider, this.tilt, 1.2, 0.4, 3);
        }
    }
}
