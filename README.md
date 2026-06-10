# Fisica

Simulador de física interactivo hecho con **HTML5 Canvas** y **JavaScript puro** (sin dependencias).

## Simulaciones incluidas

1. **Movimiento de proyectil** — ajusta velocidad inicial, ángulo y gravedad; muestra alcance, altura máxima, tiempo de vuelo y la trayectoria.
2. **Péndulo simple** — controla longitud, ángulo inicial, gravedad y amortiguación; calcula el periodo teórico.
3. **Gravedad y colisiones** — varias pelotas con gravedad, rebote configurable y colisiones elásticas con conservación de momento.

## Cómo usarlo

Abre `index.html` en cualquier navegador moderno. No requiere instalación ni servidor.

```bash
# opcional: servirlo localmente
python3 -m http.server 8000
# luego abre http://localhost:8000
```

## Estructura

- `index.html` — interfaz y pestañas de cada simulación.
- `style.css` — estilos.
- `script.js` — lógica de física y renderizado en canvas.
