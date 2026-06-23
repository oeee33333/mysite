import * as THREE from 'three';
import { buildLevel } from './level.js';
import { Player } from './player.js';

// ---------- Globals ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec5e8);
scene.fog = new THREE.Fog(0xbfe0f5, 90, 320);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);

// Lights
const hemi = new THREE.HemisphereLight(0xbfe0f5, 0x6b7a55, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4d6, 1.6);
sun.position.set(40, 80, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 250;
sun.shadow.bias = -0.0005;
scene.add(sun);

// Ground plane (visual world floor)
{
    const groundGeo = new THREE.PlaneGeometry(1000, 1000);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x6b7a55, roughness: 1 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -20;
    ground.receiveShadow = true;
    scene.add(ground);
}

// Soft clouds (daytime)
{
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false });
    for (let i = 0; i < 14; i++) {
        const w = 20 + Math.random() * 30;
        const cloud = new THREE.Mesh(new THREE.BoxGeometry(w, 4, w * 0.6), cloudMat);
        cloud.position.set((Math.random() - 0.5) * 300, 60 + Math.random() * 40, (Math.random() - 0.5) * 300);
        scene.add(cloud);
    }
}

// ---------- Level ----------
const level = buildLevel(scene);
const spawnPoint = level.spawn.clone();
const goal = level.goal;

// ---------- Player ----------
const player = new Player(camera, level);
player.respawn(spawnPoint);

// ---------- Game state ----------
const state = {
    running: false,
    won: false,
    dead: false,
    startTime: 0,
    elapsed: 0,
    deaths: 0,
};

// ---------- UI ----------
const ui = {
    timer: document.getElementById('timer'),
    deaths: document.getElementById('deaths'),
    startScreen: document.getElementById('startScreen'),
    deathScreen: document.getElementById('deathScreen'),
    winScreen: document.getElementById('winScreen'),
    deathReason: document.getElementById('deathReason'),
    finalTime: document.getElementById('finalTime'),
    finalDeaths: document.getElementById('finalDeaths'),
    toast: document.getElementById('toast'),
    prompt: document.getElementById('prompt'),
};

// Interaction system: traps can register a nearby interactable prompt.
let currentPrompt = null;
function setPrompt(text) {
    if (text === currentPrompt) return;
    currentPrompt = text;
    if (text) {
        ui.prompt.innerHTML = text;
        ui.prompt.classList.add('show');
    } else {
        ui.prompt.classList.remove('show');
    }
}
// Traps call this each frame to set/clear the prompt; cleared each frame before updates.
function clearPrompt() { setPrompt(null); }
// Traps register an interact handler; called when E is pressed.
let interactHandler = null;
function requestInteract(handler) { interactHandler = handler; }

function formatTime(ms) {
    const s = ms / 1000;
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    const cs = Math.floor((s * 100) % 100);
    return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(cs).padStart(2,'0')}`;
}

let toastTimer = null;
function showToast(msg, color = 'rgba(220,40,40,0.92)') {
    ui.toast.textContent = msg;
    ui.toast.style.background = color;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1800);
}

function startGame() {
    ui.startScreen.classList.add('hidden');
    ui.deathScreen.classList.add('hidden');
    ui.winScreen.classList.add('hidden');
    state.running = true;
    state.won = false;
    state.dead = false;
    state.startTime = performance.now();
    state.elapsed = 0;
    state.deaths = 0;
    player.respawn(spawnPoint);
    level.reset();
    canvas.requestPointerLock?.();
}

// Death camera state (3rd person orbit)
const deathCam = { active: false, timer: 0, angle: 0, center: new THREE.Vector3() };

function killPlayer(reason) {
    if (!state.running || state.dead || state.won) return;
    state.dead = true;
    state.deaths++;
    ui.deaths.innerHTML = `<span class="label">DEATHS</span>${state.deaths}`;
    ui.deathReason.textContent = reason || 'The void claimed you.';
    document.exitPointerLock?.();
    // Start 3rd person death camera orbiting the player's death position
    deathCam.active = true;
    deathCam.timer = 0;
    deathCam.angle = 0;
    deathCam.center.copy(player.pos);
    // Delay showing the death overlay so the player sees the death scene
    setTimeout(() => {
        if (state.dead && !state.won) {
            ui.deathScreen.classList.remove('hidden');
            deathCam.active = false;
        }
    }, 2200);
}

function respawn() {
    ui.deathScreen.classList.add('hidden');
    state.dead = false;
    deathCam.active = false;
    level.reset();
    player.respawn(spawnPoint);
    canvas.requestPointerLock?.();
}

function winGame() {
    if (state.won || !state.running) return;
    state.won = true;
    state.running = false;
    ui.finalTime.textContent = formatTime(state.elapsed);
    ui.finalDeaths.textContent = state.deaths;
    ui.winScreen.classList.remove('hidden');
    document.exitPointerLock?.();
}

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('respawnBtn').addEventListener('click', respawn);
document.getElementById('replayBtn').addEventListener('click', startGame);

// Click canvas to re-lock pointer when playing
canvas.addEventListener('click', () => {
    if (state.running && !state.dead && !state.won) canvas.requestPointerLock?.();
});

// ---------- Input ----------
const keys = {};
window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyR' && state.running && !state.won) {
        // manual respawn
        if (state.dead) respawn();
        else { killPlayer('Gave up.'); }
    }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// Interaction key (E)
window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && interactHandler && state.running && !state.dead && !state.won) {
        interactHandler();
    }
});

// Mouse look via pointer lock
let yaw = 0, pitch = 0;
document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    yaw -= e.movementX * 0.0022;
    pitch -= e.movementY * 0.0022;
    pitch = Math.max(-Math.PI/2 + 0.05, Math.min(Math.PI/2 - 0.05, pitch));
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Loop ----------
const clock = new THREE.Clock();
function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (state.running && !state.dead && !state.won) {
        state.elapsed = performance.now() - state.startTime;
        ui.timer.innerHTML = `<span class="label">TIME</span>${formatTime(state.elapsed)}`;
    }

    // Clear prompt; traps will re-set it during update if applicable
    if (state.running && !state.dead && !state.won) setPrompt(null);
    interactHandler = null;

    // Update traps regardless (so they animate on menus too, but mainly during play)
    level.update(dt, player, {
        kill: killPlayer,
        toast: showToast,
        win: winGame,
        running: state.running && !state.dead && !state.won,
        setPrompt,
        requestInteract,
        camera,
    });

    // Billboard any text labels
    if (level.billboards) level.billboards.forEach(b => b.update(camera));

    if (state.running && !state.dead && !state.won) {
        player.update(dt, keys, yaw, pitch, level, {
            kill: killPlayer,
            toast: showToast,
            win: winGame,
        });
    }

    // 3rd person death camera: orbit the death position
    if (deathCam.active) {
        deathCam.timer += dt;
        deathCam.angle += dt * 0.8;
        const r = 6;
        camera.position.set(
            deathCam.center.x + Math.cos(deathCam.angle) * r,
            deathCam.center.y + 3,
            deathCam.center.z + Math.sin(deathCam.angle) * r
        );
        camera.lookAt(deathCam.center.x, deathCam.center.y, deathCam.center.z);
    }

    renderer.render(scene, camera);
}
animate();
