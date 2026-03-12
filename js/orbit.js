/**
 * ═══════════════════════════════════════════════════════════
 * ORBIT.JS — Motor de Mecánica Orbital (ES Module)
 * ═══════════════════════════════════════════════════════════
 *
 * Implementa las ecuaciones de órbitas en campo inverso al cuadrado:
 *   (5.29) r = 1 / [A·cos(θ-θ₀) + k/mh²]
 *   (5.31) r = r₀ · (1+e) / (1 + e·cosθ)    ← Ecuación principal
 *   (5.32) e = A·m·h² / k
 *   (5.33) r₀ = m·h² / [k·(1+e)]
 */

import * as THREE from 'three';

export const PHYSICS = {
    G: 6.674e-11,           // Constante gravitacional (N·m²/kg²)
    M_EARTH: 5.972e24,      // Masa de la Tierra (kg)
    R_EARTH: 6.371e6,       // Radio de la Tierra (m)
    get MU() { return this.G * this.M_EARTH; }  // Parámetro gravitacional
};

// Escala para Three.js (1 unidad = R_EARTH)
export const SCALE = 1.0 / PHYSICS.R_EARTH;

export class OrbitalMechanics {

    /**
     * Calcula parámetros orbitales completos.
     * Usa las ecuaciones (5.31), (5.32), (5.33) de la imagen.
     */
    static computeOrbitParams(perigeeAltKm, apogeeAltKm) {
        const rPerigee = PHYSICS.R_EARTH + perigeeAltKm * 1e3;
        const rApogee  = PHYSICS.R_EARTH + apogeeAltKm * 1e3;

        // Semi-eje mayor
        const a = (rPerigee + rApogee) / 2.0;

        // Excentricidad — Ec. (5.32) reescrita
        const e = (rApogee - rPerigee) / (rApogee + rPerigee);

        // Radio del periapsis — Ec. (5.33)
        const r0 = rPerigee;

        // Momento angular específico h, de Ec. (5.33):
        //   r₀ = h² / [μ·(1+e)]  →  h = √(μ·r₀·(1+e))
        const h = Math.sqrt(PHYSICS.MU * r0 * (1 + e));

        // Periodo orbital (3ra ley de Kepler)
        const T = 2 * Math.PI * Math.sqrt(Math.pow(a, 3) / PHYSICS.MU);

        // Semi-latus rectum
        const p = a * (1 - e * e);

        return { r0, e, h, a, T, p, rPerigee, rApogee };
    }

    /**
     * Ecuación polar de la órbita — Ec. (5.31):
     *   r = r₀ · (1 + e) / (1 + e·cos θ)
     */
    static orbitRadius(theta, r0, e) {
        return r0 * (1 + e) / (1 + e * Math.cos(theta));
    }

    /**
     * Velocidad orbital usando la ecuación vis-viva:
     *   v = √[μ·(2/r - 1/a)]
     */
    static orbitalVelocity(r, a) {
        return Math.sqrt(PHYSICS.MU * (2.0 / r - 1.0 / a));
    }

    /**
     * Genera los puntos 3D de una órbita con inclinación.
     * @returns {Float32Array} Array de posiciones [x,y,z, ...]
     */
    static generateOrbitPoints(params, inclination = 0, raan = 0, argPeriapsis = 0, numPoints = 2000) {
        const { r0, e } = params;
        const inc   = inclination * Math.PI / 180;
        const Omega = raan * Math.PI / 180;
        const omega = argPeriapsis * Math.PI / 180;

        const positions = new Float32Array(numPoints * 3);

        for (let i = 0; i < numPoints; i++) {
            const theta = (i / numPoints) * 2 * Math.PI;

            // Ec. (5.31): r = r₀·(1+e)/(1+e·cosθ)
            const r = this.orbitRadius(theta, r0, e);

            // Posición en el plano orbital
            const xPlane = r * Math.cos(theta + omega);
            const yPlane = r * Math.sin(theta + omega);

            // Rotación 3D: inclinación + RAAN
            const x = (Math.cos(Omega) * xPlane - Math.sin(Omega) * Math.cos(inc) * yPlane) * SCALE;
            const y = (Math.sin(inc) * yPlane) * SCALE;
            const z = (Math.sin(Omega) * xPlane + Math.cos(Omega) * Math.cos(inc) * yPlane) * SCALE;

            positions[i * 3]     = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
        }

        return positions;
    }

    /**
     * Calcula la posición del satélite en un instante dado.
     * Resuelve la ecuación de Kepler para la anomalía verdadera.
     */
    static getSatellitePosition(params, inclination, raan, argPeriapsis, time) {
        const { r0, e, T } = params;
        const inc   = inclination * Math.PI / 180;
        const Omega = raan * Math.PI / 180;
        const omega = argPeriapsis * Math.PI / 180;

        // Anomalía media
        const M = (2 * Math.PI * time / T) % (2 * Math.PI);

        // Resolver ecuación de Kepler: M = E - e·sin(E) (Newton-Raphson)
        let E = M;
        for (let iter = 0; iter < 20; iter++) {
            const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
            E -= dE;
            if (Math.abs(dE) < 1e-12) break;
        }

        // Anomalía verdadera θ
        const theta = 2 * Math.atan2(
            Math.sqrt(1 + e) * Math.sin(E / 2),
            Math.sqrt(1 - e) * Math.cos(E / 2)
        );

        // Ec. (5.31)
        const r = this.orbitRadius(theta, r0, e);

        // Velocidad (vis-viva)
        const v = this.orbitalVelocity(r, params.a);

        // Posición 3D
        const xPlane = r * Math.cos(theta + omega);
        const yPlane = r * Math.sin(theta + omega);

        const x = (Math.cos(Omega) * xPlane - Math.sin(Omega) * Math.cos(inc) * yPlane) * SCALE;
        const y = (Math.sin(inc) * yPlane) * SCALE;
        const z = (Math.sin(Omega) * xPlane + Math.cos(Omega) * Math.cos(inc) * yPlane) * SCALE;

        return {
            position: new THREE.Vector3(x, y, z),
            theta,
            r,
            v,
            altitude: (r - PHYSICS.R_EARTH) / 1e3  // km
        };
    }
}

// ═══ Definición de órbitas satelitales ═══
export const ORBIT_PRESETS = [
    {
        name: "ISS (LEO)",
        perigeeKm: 408,
        apogeeKm: 410,
        inclination: 51.6,
        raan: 0,
        argPeriapsis: 0,
        color: 0x00ff88,
        colorHex: "#00ff88",
        description: "Estación Espacial Internacional"
    },
    {
        name: "GPS (MEO)",
        perigeeKm: 20180,
        apogeeKm: 20200,
        inclination: 55.0,
        raan: 60,
        argPeriapsis: 0,
        color: 0xff6b35,
        colorHex: "#ff6b35",
        description: "Sistema de Posicionamiento Global"
    },
    {
        name: "Molniya (HEO)",
        perigeeKm: 500,
        apogeeKm: 39873,
        inclination: 63.4,
        raan: 120,
        argPeriapsis: 270,
        color: 0xff1493,
        colorHex: "#ff1493",
        description: "Órbita altamente elíptica"
    },
    {
        name: "GEO",
        perigeeKm: 35786,
        apogeeKm: 35786,
        inclination: 0.0,
        raan: 180,
        argPeriapsis: 0,
        color: 0xffd700,
        colorHex: "#ffd700",
        description: "Órbita Geoestacionaria"
    }
];
