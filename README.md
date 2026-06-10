# Fisica

Simulador de física **3D** hecho con [Three.js](https://threejs.org/) (vendorizado, sin conexión) y JavaScript. Arrastra con el ratón para rotar la cámara orbital.

## Simulaciones (con cálculos exactos)

1. **Proyectil 3D** — solución **analítica cerrada** (sin resistencia del aire):
   - `x(t)=v·cosθ·t`, `y(t)=v·sinθ·t − ½g·t²`
   - Alcance `R = v²·sin(2θ)/g`, altura máxima `H = (v·sinθ)²/(2g)`, tiempo de vuelo `T = 2v·sinθ/g`.
   - Incluye ángulo de azimut para lanzar en cualquier dirección del plano horizontal.
2. **Péndulo 3D** — integración **RK4** de `θ'' = −(g/L)·sinθ − b·ω` (paso fijo de alta precisión) y periodo **exacto** mediante la integral elíptica completa de primera especie:
   - `T = 4·√(L/g)·K(sin(θ₀/2))`, con `K(k)` calculada por la media aritmético-geométrica (AGM).
   - El HUD muestra la deriva de energía (≈0 % sin amortiguar) como verificación.
3. **Gravedad y colisiones 3D** — esferas en una caja cúbica con gravedad y colisiones resueltas por **impulso exacto**:
   - `j = −(1+e)·(vᵣ·n)/(1/m₁+1/m₂)`, que conserva el momento lineal.
   - Con restitución `e=1` la energía mecánica se conserva; el HUD muestra `|momento|` y la deriva de energía.

## Cómo usarlo

Abre `index.html` en un navegador moderno (con WebGL). No requiere instalación ni conexión a internet (Three.js está incluido en `lib/`).

```bash
# opcional: servirlo localmente
python3 -m http.server 8000
# luego abre http://localhost:8000
```

## Estructura

- `index.html` — interfaz, pestañas y controles.
- `style.css` — estilos (tema oscuro).
- `script.js` — escena 3D + física (analítica, RK4 e impulso).
- `lib/three.min.js`, `lib/OrbitControls.js` — Three.js vendorizado (r128).
