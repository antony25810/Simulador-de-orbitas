/**
 * ═══════════════════════════════════════════════════════════
 * UI.JS — Controles de interfaz y telemetría (ES Module)
 * ═══════════════════════════════════════════════════════════
 */

import { OrbitalMechanics, ORBIT_PRESETS } from './orbit.js';

export class UIController {

    constructor() {
        this.activeOrbitIndex = 0;
        this.showTrails = true;
        this.showLabels = true;
        this.simSpeed = 20;
        this._onCustomOrbitUpdate = null; // callback
        this.setupOrbitToggles();
        this.setupSliders();
        this.setupButtons();
    }

    /**
     * Registra un callback para cuando el usuario cambia la órbita personalizada.
     * @param {function(ecc: number|null, alt: number|null)} fn
     */
    onCustomOrbitUpdate(fn) {
        this._onCustomOrbitUpdate = fn;
    }

    setupOrbitToggles() {
        const container = document.getElementById('orbit-toggles');
        if (!container) return;

        ORBIT_PRESETS.forEach((orbit, index) => {
            const params = OrbitalMechanics.computeOrbitParams(orbit.perigeeKm, orbit.apogeeKm);

            const toggle = document.createElement('div');
            toggle.className = `orbit-toggle ${index === 0 ? 'active' : ''}`;
            toggle.style.setProperty('--orbit-color', orbit.colorHex);
            toggle.style.setProperty('--orbit-color-alpha', orbit.colorHex + '33');

            toggle.innerHTML = `
                <div class="orbit-dot" style="color:${orbit.colorHex}; background:${orbit.colorHex}"></div>
                <span>${orbit.name}</span>
                <span class="orbit-ecc">e=${params.e.toFixed(4)}</span>
            `;

            toggle.addEventListener('click', () => {
                document.querySelectorAll('.orbit-toggle').forEach(t => t.classList.remove('active'));
                toggle.classList.add('active');
                this.activeOrbitIndex = index;
                this.highlightEquation();
            });

            container.appendChild(toggle);
        });
    }

    setupSliders() {
        const eccSlider = document.getElementById('eccentricity-slider');
        const altSlider = document.getElementById('altitude-slider');
        const speedSlider = document.getElementById('speed-slider');

        if (eccSlider) {
            eccSlider.addEventListener('input', (ev) => {
                const ecc = ev.target.value / 100;
                document.getElementById('ecc-value').textContent = ecc.toFixed(3);
                if (this._onCustomOrbitUpdate) {
                    this._onCustomOrbitUpdate(ecc, null);
                }
            });
        }

        if (altSlider) {
            altSlider.addEventListener('input', (ev) => {
                const alt = parseInt(ev.target.value);
                document.getElementById('alt-value').textContent = alt.toLocaleString();
                if (this._onCustomOrbitUpdate) {
                    this._onCustomOrbitUpdate(null, alt);
                }
            });
        }

        if (speedSlider) {
            speedSlider.addEventListener('input', (ev) => {
                this.simSpeed = parseInt(ev.target.value);
                document.getElementById('speed-value').textContent = this.simSpeed + 'x';
            });
        }
    }

    setupButtons() {
        document.getElementById('btn-reset')?.addEventListener('click', () => {
            if (this._onResetCamera) this._onResetCamera();
        });
        document.getElementById('btn-trails')?.addEventListener('click', () => {
            this.showTrails = !this.showTrails;
        });
        document.getElementById('btn-labels')?.addEventListener('click', () => {
            this.showLabels = !this.showLabels;
        });
    }

    /** Registra callback para resetear cámara */
    onResetCamera(fn) {
        this._onResetCamera = fn;
    }

    updateTelemetry(data) {
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setVal('telem-name', data.name || '—');
        setVal('telem-alt', data.altitude ? data.altitude.toFixed(1) + ' km' : '— km');
        setVal('telem-vel', data.velocity ? data.velocity.toFixed(3) + ' km/s' : '— km/s');
        setVal('telem-theta', data.theta ? (data.theta * 180 / Math.PI).toFixed(1) + '°' : '—°');
        setVal('telem-period', data.period ? (data.period / 3600).toFixed(2) + ' h' : '— h');
        setVal('telem-ecc', data.eccentricity !== undefined ? data.eccentricity.toFixed(5) : '—');
    }

    highlightEquation() {
        const mainEq = document.getElementById('eq-main');
        if (mainEq) {
            mainEq.style.borderColor = 'rgba(0, 255, 200, 0.6)';
            mainEq.style.boxShadow = '0 0 20px rgba(0, 255, 200, 0.2)';
            setTimeout(() => {
                mainEq.style.borderColor = 'rgba(0, 255, 200, 0.15)';
                mainEq.style.boxShadow = 'none';
            }, 1500);
        }
    }

    drawThetaGauge(theta) {
        const canvas = document.getElementById('theta-gauge');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const cx = 100, cy = 100, r = 75;

        ctx.clearRect(0, 0, 200, 200);

        // Fondo
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8, 8, 40, 0.8)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 255, 200, 0.2)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Marcas de ángulo
        for (let i = 0; i < 12; i++) {
            const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
            const x1 = cx + (r - 8) * Math.cos(angle);
            const y1 = cy + (r - 8) * Math.sin(angle);
            const x2 = cx + r * Math.cos(angle);
            const y2 = cy + r * Math.sin(angle);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = 'rgba(0, 255, 200, 0.3)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // Arco de anomalía verdadera
        ctx.beginPath();
        ctx.arc(cx, cy, r - 15, -Math.PI / 2, theta - Math.PI / 2);
        ctx.strokeStyle = '#00ffcc';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Aguja
        const needleAngle = theta - Math.PI / 2;
        const nx = cx + (r - 20) * Math.cos(needleAngle);
        const ny = cy + (r - 20) * Math.sin(needleAngle);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.strokeStyle = '#00ffcc';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Punto central
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#00ffcc';
        ctx.fill();

        // Texto
        ctx.fillStyle = '#00ffcc';
        ctx.font = '11px Orbitron, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('θ = ' + (theta * 180 / Math.PI).toFixed(1) + '°', cx, cy + r + 15);

        ctx.fillStyle = '#555';
        ctx.font = '9px Rajdhani, sans-serif';
        ctx.fillText('ANOMALÍA VERDADERA', cx, cy - r - 5);
    }
}
