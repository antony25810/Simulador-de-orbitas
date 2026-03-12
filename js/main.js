/**
 * ═══════════════════════════════════════════════════════════
 * MAIN.JS — Escena principal, renderizado y animación (ES Module)
 * ═══════════════════════════════════════════════════════════
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

import { OrbitalMechanics, ORBIT_PRESETS, PHYSICS } from './orbit.js';
import { EarthRenderer } from './earth.js';
import { UIController } from './ui.js';

// ── Estado global ──
let scene, camera, renderer, controls, composer, labelRenderer;
let earth, ui;
let orbitData = [];       // { line, glowLine, params, preset, index }
let satelliteData = [];   // { mesh, halo, params, preset }
let trailData = [];       // { mesh, ring[], head, count, maxLength }
let labelObjects = [];    // CSS2DObject[]
let clock = new THREE.Clock();
let simulationTime = 0;

// Órbita personalizada (dispose-safe)
let customOrbitLine = null;
let customSatMesh = null;
let customSatHalo = null;

// ═══════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════
function init() {
  try {
    console.log('Iniciando simulador...');

    // ── Escena ──
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000011, 0.0008);

    // ── Cámara ──
    camera = new THREE.PerspectiveCamera(
        50,
        window.innerWidth / window.innerHeight,
        0.01,
        1000
    );
    camera.position.set(4, 3, 8);

    // ── WebGL Renderer ──
    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // ── CSS2D Renderer (labels nítidos sobre la escena 3D) ──
    labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(window.innerWidth, window.innerHeight);
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.top = '0';
    labelRenderer.domElement.style.left = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    document.getElementById('label-container').appendChild(labelRenderer.domElement);

    // ── Controles de órbita (cámara) ──
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 1.5;
    controls.maxDistance = 100;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.3;

    // ── Iluminación ──
    const sunLight = new THREE.DirectionalLight(0xffffff, 2.0);
    sunLight.position.set(50, 20, 30);
    scene.add(sunLight);

    const ambientLight = new THREE.AmbientLight(0x222244, 0.5);
    scene.add(ambientLight);

    const fillLight = new THREE.DirectionalLight(0x3366ff, 0.3);
    fillLight.position.set(-30, -10, -20);
    scene.add(fillLight);

    // ── Post-procesado (Bloom) ──
    setupPostProcessing();

    // ── Tierra ──
    earth = new EarthRenderer(scene);
    earth.create();

    // ── Órbitas ──
    createAllOrbits();

    // ── UI ──
    ui = new UIController();
    ui.onCustomOrbitUpdate(updateCustomOrbit);
    ui.onResetCamera(resetCamera);

    // ── Eventos ──
    window.addEventListener('resize', onWindowResize);

    // ── Arrancar bucle ──
    console.log('Inicialización completa. Arrancando animación...');
    animate();

  } catch (err) {
    console.error('Error durante init():', err);
    // Mostrar error en pantalla
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999;background:rgba(200,0,0,0.9);color:#fff;padding:16px 24px;border-radius:8px;font:14px monospace;max-width:80vw;white-space:pre-wrap;';
    d.textContent = 'Error init(): ' + err.message + '\n' + err.stack;
    document.body.appendChild(d);
  }
}

// ═══════════════════════════════════════════
//  POST-PROCESADO
// ═══════════════════════════════════════════
function setupPostProcessing() {
    try {
        composer = new EffectComposer(renderer);

        const renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);

        const bloomPass = new UnrealBloomPass(
            new THREE.Vector2(window.innerWidth, window.innerHeight),
            0.8,   // strength
            0.4,   // radius
            0.85   // threshold
        );
        composer.addPass(bloomPass);
        console.log('Post-procesado (Bloom) activado');
    } catch (err) {
        console.warn('Post-procesado falló, usando render directo:', err);
        composer = null; // fallback a renderer.render() directo
    }
}

// ═══════════════════════════════════════════
//  CREAR ÓRBITAS Y SATÉLITES
// ═══════════════════════════════════════════
function createAllOrbits() {
    ORBIT_PRESETS.forEach((preset, index) => {
        const params = OrbitalMechanics.computeOrbitParams(preset.perigeeKm, preset.apogeeKm);

        // Puntos de la órbita (Float32Array)
        const positions = OrbitalMechanics.generateOrbitPoints(
            params, preset.inclination, preset.raan, preset.argPeriapsis
        );

        // ── Línea principal con Line2 (grosor real en px) ──
        const orbitLine = createLine2(positions, preset.color, 1.5, 0.7);
        scene.add(orbitLine);

        // ── Línea glow (más ancha, transparente) ──
        const glowLine = createLine2(positions, preset.color, 4.0, 0.1);
        scene.add(glowLine);

        orbitData.push({ line: orbitLine, glowLine, params, preset, index });

        // ── Satélite (esfera brillante + halo) ──
        const satGeometry = new THREE.SphereGeometry(0.08, 16, 16);
        const satMaterial = new THREE.MeshBasicMaterial({
            color: preset.color,
            transparent: true,
            opacity: 1.0,
        });
        const satellite = new THREE.Mesh(satGeometry, satMaterial);
        scene.add(satellite);

        const haloGeometry = new THREE.SphereGeometry(0.15, 16, 16);
        const haloMaterial = new THREE.MeshBasicMaterial({
            color: preset.color,
            transparent: true,
            opacity: 0.2,
        });
        const halo = new THREE.Mesh(haloGeometry, haloMaterial);
        satellite.add(halo);

        satelliteData.push({ mesh: satellite, halo, params, preset });

        // ── Trail (estela) — buffer circular corregido ──
        const trailLength = 200;
        const trail = {
            ring: new Array(trailLength).fill(null),
            head: 0,
            count: 0,
            maxLength: trailLength,
            mesh: null,
        };

        const trailPositions = new Float32Array(trailLength * 3);
        const trailGeometry = new THREE.BufferGeometry();
        trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
        trailGeometry.setDrawRange(0, 0);

        const trailMaterial = new THREE.LineBasicMaterial({
            color: preset.color,
            transparent: true,
            opacity: 0.4,
        });
        trail.mesh = new THREE.Line(trailGeometry, trailMaterial);
        scene.add(trail.mesh);
        trailData.push(trail);

        // ── Label (CSS2DObject — nítido en HTML) ──
        const labelDiv = document.createElement('div');
        labelDiv.className = 'satellite-label';
        labelDiv.style.color = preset.colorHex;
        labelDiv.textContent = preset.name;

        const label = new CSS2DObject(labelDiv);
        label.position.set(0, 0.25, 0);
        label.center.set(0.5, 1); // anclar abajo-centro
        satellite.add(label);
        labelObjects.push(label);
    });
}

/**
 * Crea una Line2 (línea con grosor real en px) a partir de posiciones.
 */
function createLine2(positions, color, linewidth, opacity) {
    // LineGeometry espera un array plano [x,y,z,x,y,z,...]
    // y requiere cerrar el loop manualmente añadiendo el primer punto al final
    const arr = Array.from(positions);
    arr.push(positions[0], positions[1], positions[2]); // cerrar loop

    const geometry = new LineGeometry();
    geometry.setPositions(arr);

    const material = new LineMaterial({
        color: color,
        linewidth: linewidth,        // px reales
        transparent: true,
        opacity: opacity,
        resolution: new THREE.Vector2(window.innerWidth, window.innerHeight),
        worldUnits: false,
        alphaToCoverage: false,
    });

    return new Line2(geometry, material);
}

// ═══════════════════════════════════════════
//  ÓRBITA PERSONALIZADA (dispose-safe)
// ═══════════════════════════════════════════
function updateCustomOrbit(eccentricity, altitudeKm) {
    // ── Dispose de la anterior ──
    disposeCustomOrbit();

    const ecc = eccentricity !== null ? eccentricity
        : parseFloat(document.getElementById('eccentricity-slider').value) / 100;
    const alt = altitudeKm !== null ? altitudeKm
        : parseInt(document.getElementById('altitude-slider').value);

    if (ecc <= 0 && alt <= 200) return;

    // Calcular apogeo desde excentricidad
    const rPerigee = PHYSICS.R_EARTH + alt * 1e3;
    const rApogee = rPerigee * (1 + ecc) / (1 - ecc);
    const apogeeKm = (rApogee - PHYSICS.R_EARTH) / 1e3;

    if (apogeeKm < 0 || !isFinite(apogeeKm)) return;

    const params = OrbitalMechanics.computeOrbitParams(alt, apogeeKm);
    const positions = OrbitalMechanics.generateOrbitPoints(params, 30, 200, 0);

    // Línea gruesa cyan
    customOrbitLine = createLine2(positions, 0x00ffff, 2.5, 0.85);
    scene.add(customOrbitLine);

    // Satélite personalizado
    const satGeom = new THREE.SphereGeometry(0.1, 16, 16);
    const satMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    customSatMesh = new THREE.Mesh(satGeom, satMat);
    customSatMesh._orbitParams = params;
    scene.add(customSatMesh);

    // Halo
    const haloGeom = new THREE.SphereGeometry(0.18, 16, 16);
    const haloMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.2,
    });
    customSatHalo = new THREE.Mesh(haloGeom, haloMat);
    customSatMesh.add(customSatHalo);
}

/**
 * Limpia geometrías y materiales de la órbita personalizada anterior.
 */
function disposeCustomOrbit() {
    if (customOrbitLine) {
        scene.remove(customOrbitLine);
        customOrbitLine.geometry.dispose();
        customOrbitLine.material.dispose();
        customOrbitLine = null;
    }
    if (customSatMesh) {
        scene.remove(customSatMesh);
        customSatMesh.geometry.dispose();
        customSatMesh.material.dispose();
        if (customSatHalo) {
            customSatHalo.geometry.dispose();
            customSatHalo.material.dispose();
            customSatHalo = null;
        }
        customSatMesh = null;
    }
}

// ═══════════════════════════════════════════
//  ANIMACIÓN
// ═══════════════════════════════════════════
function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();
    const speed = ui ? ui.simSpeed : 20;
    simulationTime += delta * speed * 100;

    // Actualizar Tierra
    if (earth) earth.update(delta);

    // Actualizar satélites
    satelliteData.forEach((satInfo, index) => {
        const { mesh, params, preset } = satInfo;
        const state = OrbitalMechanics.getSatellitePosition(
            params, preset.inclination, preset.raan, preset.argPeriapsis, simulationTime
        );

        mesh.position.copy(state.position);

        // ── Trail (buffer circular corregido) ──
        const trail = trailData[index];
        if (trail && ui && ui.showTrails) {
            // Almacenar posición en el anillo
            trail.ring[trail.head] = state.position.clone();
            trail.head = (trail.head + 1) % trail.maxLength;
            trail.count = Math.min(trail.count + 1, trail.maxLength);

            // Reconstruir el buffer lineal desde el anillo circular
            const posAttr = trail.mesh.geometry.attributes.position;
            const len = trail.count;
            const start = trail.count < trail.maxLength ? 0 : trail.head;

            for (let i = 0; i < len; i++) {
                const ri = (start + i) % trail.maxLength;
                const pt = trail.ring[ri];
                if (pt) {
                    posAttr.array[i * 3]     = pt.x;
                    posAttr.array[i * 3 + 1] = pt.y;
                    posAttr.array[i * 3 + 2] = pt.z;
                }
            }
            posAttr.needsUpdate = true;
            trail.mesh.geometry.setDrawRange(0, len);
            trail.mesh.visible = true;
        } else if (trail) {
            trail.mesh.visible = false;
        }

        // ── Label visibility ──
        if (labelObjects[index]) {
            labelObjects[index].visible = ui ? ui.showLabels : true;
        }

        // ── Telemetría del satélite activo ──
        if (ui && index === ui.activeOrbitIndex) {
            ui.updateTelemetry({
                name: preset.name,
                altitude: state.altitude,
                velocity: state.v / 1e3,
                theta: state.theta,
                period: params.T,
                eccentricity: params.e,
            });
            ui.drawThetaGauge(((state.theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
        }
    });

    // ── Satélite personalizado ──
    if (customSatMesh && customSatMesh._orbitParams) {
        const p = customSatMesh._orbitParams;
        const state = OrbitalMechanics.getSatellitePosition(p, 30, 200, 0, simulationTime);
        customSatMesh.position.copy(state.position);
    }

    // Controles
    controls.update();

    // Render con post-procesado + labels CSS2D
    if (composer) {
        composer.render();
    } else {
        renderer.render(scene, camera);
    }
    labelRenderer.render(scene, camera);
}

// ═══════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════
function resetCamera() {
    camera.position.set(4, 3, 8);
    controls.target.set(0, 0, 0);
    controls.update();
}

function onWindowResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    if (composer) composer.setSize(w, h);

    // Actualizar resolución de LineMaterial en todas las órbitas
    const res = new THREE.Vector2(w, h);
    orbitData.forEach(({ line, glowLine }) => {
        if (line.material.resolution) line.material.resolution.copy(res);
        if (glowLine.material.resolution) glowLine.material.resolution.copy(res);
    });
    if (customOrbitLine && customOrbitLine.material.resolution) {
        customOrbitLine.material.resolution.copy(res);
    }
}

// ═══ ARRANCAR ═══
window.addEventListener('DOMContentLoaded', init);
