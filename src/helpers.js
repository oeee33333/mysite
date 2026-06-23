import * as THREE from 'three';

// Shared materials
export const MAT = {
    platform: new THREE.MeshStandardMaterial({ color: 0x4a5568, roughness: 0.8 }),
    start: new THREE.MeshStandardMaterial({ color: 0x2f8f55, roughness: 0.7, emissive: 0x103820, emissiveIntensity: 0.4 }),
    goal: new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4, emissive: 0xfbbf24, emissiveIntensity: 0.6 }),
    trap: new THREE.MeshStandardMaterial({ color: 0x8b3a3a, roughness: 0.7 }),
    fake: new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.6 }),
    building: new THREE.MeshStandardMaterial({ color: 0x3a3f55, roughness: 0.9 }),
    car: new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.4, metalness: 0.3 }),
    ladder: new THREE.MeshStandardMaterial({ color: 0x8a6d3b, roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35 }),
};

// Create a box mesh + register its collider. Returns { mesh, collider, owner }.
export function makeBox(scene, colliders, { x, y, z, w, h, d, material, owner = null, castShadow = true, receiveShadow = true, name }) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    if (name) mesh.name = name;
    scene.add(mesh);
    const collider = {
        min: new THREE.Vector3(x - w/2, y - h/2, z - d/2),
        max: new THREE.Vector3(x + w/2, y + h/2, z + d/2),
        owner,
    };
    if (colliders) colliders.push(collider);
    return { mesh, collider };
}

// Update a collider to match a mesh's current world position (for moving platforms)
export function syncCollider(collider, mesh, w, h, d) {
    collider.min.set(mesh.position.x - w/2, mesh.position.y - h/2, mesh.position.z - d/2);
    collider.max.set(mesh.position.x + w/2, mesh.position.y + h/2, mesh.position.z + d/2);
}

// Make a volume (no mesh) for trigger checks
export function makeVolume(x, y, z, w, h, d) {
    return {
        min: new THREE.Vector3(x - w/2, y - h/2, z - d/2),
        max: new THREE.Vector3(x + w/2, y + h/2, z + d/2),
    };
}

export function pointInVolume(p, v) {
    return p.x > v.min.x && p.x < v.max.x && p.y > v.min.y && p.y < v.max.y && p.z > v.min.z && p.z < v.max.z;
}

// Create a floating text label (canvas texture on a plane) that always faces the camera.
// Returns { mesh, update(camera) }.
export function makeText(text, { x, y, z, size = 256, color = '#ffffff', bg = 'rgba(0,0,0,0.55)' } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold ${size * 0.18}px sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), mat);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 999;
    return {
        mesh,
        setText(t) {
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.fillStyle = bg; ctx.fillRect(0,0,canvas.width,canvas.height);
            ctx.fillStyle = color;
            ctx.fillText(t, canvas.width/2, canvas.height/2);
            tex.needsUpdate = true;
        },
        update(camera) {
            mesh.quaternion.copy(camera.quaternion);
        },
    };
}
