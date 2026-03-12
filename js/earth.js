/**
 * ═══════════════════════════════════════════════════════════
 * EARTH.JS — Tierra realista con atmósfera y nubes (ES Module)
 * ═══════════════════════════════════════════════════════════
 */

import * as THREE from 'three';

export class EarthRenderer {

    constructor(scene) {
        this.scene = scene;
        this.earthGroup = new THREE.Group();
        this.scene.add(this.earthGroup);
        this.earthMesh = null;
        this.cloudMesh = null;
        this.atmosphereMesh = null;
    }

    create() {
        const textureLoader = new THREE.TextureLoader();
        const radius = 1.0; // 1 unidad = R_EARTH

        // ── Esfera de la Tierra (PBR-like con MeshStandardMaterial) ──
        const earthGeometry = new THREE.SphereGeometry(radius, 128, 128);

        // Cargar texturas con gestión de errores
        const earthTexture = this._loadTexture(textureLoader,
            'https://unpkg.com/three-globe@2.24.10/example/img/earth-blue-marble.jpg',
            'Earth diffuse'
        );
        const bumpTexture = this._loadTexture(textureLoader,
            'https://unpkg.com/three-globe@2.24.10/example/img/earth-topology.png',
            'Earth bump'
        );

        const earthMaterial = new THREE.MeshStandardMaterial({
            map: earthTexture,
            bumpMap: bumpTexture,
            bumpScale: 0.015,
            roughness: 0.75,
            metalness: 0.05,
        });

        this.earthMesh = new THREE.Mesh(earthGeometry, earthMaterial);
        this.earthGroup.add(this.earthMesh);

        // ── Capa de nubes ──
        const cloudGeometry = new THREE.SphereGeometry(radius * 1.005, 96, 96);
        const cloudTexture = this._loadTexture(textureLoader,
            'https://unpkg.com/three-globe@2.24.10/example/img/earth-water.png',
            'Cloud layer'
        );
        const cloudMaterial = new THREE.MeshStandardMaterial({
            map: cloudTexture,
            transparent: true,
            opacity: 0.15,
            depthWrite: false,
            roughness: 1.0,
            metalness: 0.0,
        });
        this.cloudMesh = new THREE.Mesh(cloudGeometry, cloudMaterial);
        this.earthGroup.add(this.cloudMesh);

        // ── Atmósfera (shader personalizado con Fresnel mejorado) ──
        const atmosphereGeometry = new THREE.SphereGeometry(radius * 1.12, 64, 64);
        const atmosphereMaterial = new THREE.ShaderMaterial({
            vertexShader: `
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    vNormal = normalize(normalMatrix * normal);
                    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                    vViewDir = normalize(-mvPos.xyz);
                    gl_Position = projectionMatrix * mvPos;
                }
            `,
            fragmentShader: `
                varying vec3 vNormal;
                varying vec3 vViewDir;
                void main() {
                    float fresnel = 1.0 - dot(vNormal, vViewDir);
                    float intensity = pow(fresnel, 3.0);
                    // Gradiente azul-cyan para la atmósfera
                    vec3 innerColor = vec3(0.15, 0.45, 1.0);
                    vec3 outerColor = vec3(0.3, 0.7, 1.0);
                    vec3 atmosphere = mix(innerColor, outerColor, intensity);
                    gl_FragColor = vec4(atmosphere, intensity * 0.55);
                }
            `,
            blending: THREE.AdditiveBlending,
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
        });

        this.atmosphereMesh = new THREE.Mesh(atmosphereGeometry, atmosphereMaterial);
        this.earthGroup.add(this.atmosphereMesh);

        // ── Estrellas de fondo (InstancedBufferGeometry para rendimiento) ──
        this.createStarfield();

        return this;
    }

    /**
     * Carga una textura con gestión de errores y fallback.
     */
    _loadTexture(loader, url, label) {
        const texture = loader.load(
            url,
            () => console.log(`Textura cargada: ${label}`),
            undefined,
            (err) => {
                console.warn(`Error cargando textura ${label}: ${err.message || err}`);
            }
        );
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
    }

    createStarfield() {
        const starCount = 15000;
        const starGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);
        const colors = new Float32Array(starCount * 3);
        const sizes = new Float32Array(starCount);

        for (let i = 0; i < starCount; i++) {
            // Distribución esférica uniforme
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const r = 200 + Math.random() * 300;

            positions[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[i * 3 + 2] = r * Math.cos(phi);

            // Color variado (blanco azulado a amarillento)
            const colorTemp = Math.random();
            colors[i * 3]     = 0.8 + colorTemp * 0.2;
            colors[i * 3 + 1] = 0.8 + colorTemp * 0.15;
            colors[i * 3 + 2] = 0.9 + (1 - colorTemp) * 0.1;

            sizes[i] = 0.3 + Math.random() * 1.5;
        }

        starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        starGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const starMaterial = new THREE.PointsMaterial({
            size: 0.5,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            sizeAttenuation: true,
        });

        const stars = new THREE.Points(starGeometry, starMaterial);
        this.scene.add(stars);
    }

    update(deltaTime) {
        // Rotación lenta de la Tierra
        if (this.earthMesh) {
            this.earthMesh.rotation.y += deltaTime * 0.02;
        }
        // Nubes rotan un poco más rápido
        if (this.cloudMesh) {
            this.cloudMesh.rotation.y += deltaTime * 0.025;
        }
    }
}
