import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getTasks } from '@/api/tasks.api';
import type { Task } from '@/types';

// ---------------------------------------------------------------------------
// Shaders
// ---------------------------------------------------------------------------

const VERT = `
  attribute vec2 a_position;
  void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const FRAG = `
  precision highp float;
  uniform float uTime;
  uniform float uRotation;
  uniform vec2  uResolution;
  void main() {
    float i = 0.2, a;
    vec2  r = uResolution;
    vec2  p = (gl_FragCoord.xy + gl_FragCoord.xy - r) / r.y / 0.7;
    float cosR = cos(uRotation), sinR = sin(uRotation);
    p = vec2(p.x * cosR - p.y * sinR, p.x * sinR + p.y * cosR);
    vec2 d = vec2(-1.0, 1.0);
    vec2 b = p - i * d;
    vec2 c = p * mat2(1.0, 1.0, d / (0.1 + i / dot(b, b)));
    a = dot(c, c);
    vec4 cv = cos(0.5 * log(a) + uTime * i + vec4(0.0, 33.0, 11.0, 0.0));
    vec2 v  = c * mat2(cv.x, cv.y, cv.z, cv.w) / i;
    vec2 w  = vec2(0.0);
    for (int j = 0; j < 9; j++) {
      i += 1.0;
      v += 0.7 * sin(v.yx * i + uTime) / i + 0.5;
      w += 1.0 + sin(v);
    }
    i = length(sin(v / 0.3) * 0.4 + c * (3.0 + d));
    gl_FragColor = 1.0 - exp(
      -exp(c.x * vec4(0.6, -0.4, -1.0, 0.0))
      / w.xyyx
      / (2.0 + i * i / 4.0 - i)
      / (0.5 + 1.0 / a)
      / (0.03 + abs(length(p) - 0.7))
    );
  }
`;

// ---------------------------------------------------------------------------
// Card data
// ---------------------------------------------------------------------------

interface CardData {
  id: number;
  title: string;
  color: string;
  daysOverdue: number;
  collaborators: { id: string; handle: string }[];
}

const PRIORITY_COLORS: Record<number, string> = {
  1: '#fca5a5',
  2: '#fde68a',
  3: '#a5b4fc',
  4: '#6ee7b7',
  5: '#d8b4fe',
};

function taskToCard(task: Task): CardData {
  const deadline = task.deadline ? new Date(task.deadline) : null;
  const daysOverdue = deadline
    ? Math.ceil((Date.now() - deadline.getTime()) / 86_400_000)
    : 0;
  return {
    id: Number(task.id),
    title: task.title,
    color: PRIORITY_COLORS[task.priority] ?? '#a5b4fc',
    daysOverdue,
    collaborators: task.collaborators ?? [],
  };
}

// ---------------------------------------------------------------------------
// Per-card physics state
// ---------------------------------------------------------------------------

interface CardState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
}

// ---------------------------------------------------------------------------
// WebGL helpers
// ---------------------------------------------------------------------------

function mkShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function mkProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = mkShader(gl, gl.VERTEX_SHADER, VERT);
  const fs = mkShader(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function Singularity() {
  const [cards, setCards] = useState<CardData[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRefs  = useRef<(HTMLDivElement | null)[]>([]);
  const dispRefs  = useRef<(SVGFEDisplacementMapElement | null)[]>([]);

  useEffect(() => {
    getTasks('active').then(tasks => {
      const today = Date.now();
      const overdue = tasks
        .filter(t => t.deadline && new Date(t.deadline).getTime() < today)
        .map(taskToCard);
      setCards(overdue);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    if (cards.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', { alpha: false });
    if (!gl) { console.error('WebGL not supported'); return; }

    const prog = mkProgram(gl);
    if (!prog) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    gl.useProgram(prog);
    const posLoc  = gl.getAttribLocation(prog, 'a_position');
    const timeLoc = gl.getUniformLocation(prog, 'uTime');
    const rotLoc  = gl.getUniformLocation(prog, 'uRotation');
    const resLoc  = gl.getUniformLocation(prog, 'uResolution');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // --- Physics constants (recomputed on resize) ---
    const G = 3_000_000;
    let W = window.innerWidth;
    let H = window.innerHeight;
    let R_START = Math.min(W, H) * 0.40;
    let RS = Math.min(W, H) * 0.05;

    // --- Init per-card state ---
    const states: CardState[] = cards.map((card, idx) => {
      const angle = (idx / cards.length) * 2 * Math.PI + idx * 0.31;
      const x = R_START * Math.cos(angle);
      const y = R_START * Math.sin(angle);
      const vCirc = Math.sqrt(G / R_START);
      const vx = -vCirc * 0.97 * Math.sin(angle);
      const vy =  vCirc * 0.97 * Math.cos(angle);
      return { x, y, vx, vy, stuck: false };
    });

    // --- Drag rotation ---
    let rotation  = 0;
    let targetRot = 0;
    let dragging  = false;
    let lastX     = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      targetRot += (e.clientX - lastX) * 0.005;
      lastX = e.clientX;
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      canvas.releasePointerCapture(e.pointerId);
      canvas.style.cursor = 'grab';
    };

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    // --- Resize ---
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width  = W * dpr;
      canvas.height = H * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
      R_START = Math.min(W, H) * 0.40;
      RS = Math.min(W, H) * 0.05;
    };
    resize();
    window.addEventListener('resize', resize);

    // --- RAF loop ---
    let rafId: number;
    const t0 = performance.now();
    let lastFrame = t0;

    const frame = (now: number) => {
      // --- WebGL draw ---
      rotation += (targetRot - rotation) * 0.1;
      const t = (now - t0) / 1000;
      gl.uniform1f(timeLoc, t);
      gl.uniform1f(rotLoc, rotation);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // --- Physics step ---
      let dt = (now - lastFrame) / 1000;
      if (dt > 0.05) dt = 0.05; // cap at 50ms
      lastFrame = now;

      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        if (s.stuck) continue;

        const card = cards[i];
        const r = Math.sqrt(s.x * s.x + s.y * s.y);
        if (r < 0.001) { s.stuck = true; continue; }
        const r3 = r * r * r;

        // 1. Gravity
        const ax = -G * s.x / r3;
        const ay = -G * s.y / r3;
        s.vx += ax * dt;
        s.vy += ay * dt;

        // 2. Tangential friction
        const rx = s.x / r;
        const ry = s.y / r;
        const vRad = s.vx * rx + s.vy * ry;
        const vtx = s.vx - vRad * rx;
        const vty = s.vy - vRad * ry;
        const friction = card.daysOverdue > 0
          ? 0.001 + card.daysOverdue * 0.0004
          : 0.0002;
        s.vx = vRad * rx + vtx * (1 - friction * dt);
        s.vy = vRad * ry + vty * (1 - friction * dt);

        // 3. Integrate + absorption check
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (Math.sqrt(s.x * s.x + s.y * s.y) <= RS) {
          s.stuck = true;
        }
      }

      // --- Visual updates (direct DOM manipulation) ---
      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        const el = cardRefs.current[i];
        const dispEl = dispRefs.current[i];
        if (!el) continue;

        const r = Math.sqrt(s.x * s.x + s.y * s.y);
        const morphAmount = s.stuck ? 1.0 : Math.max(0, Math.min(1, 1 - r / R_START));

        // a. Position + wobble
        const wobble = morphAmount > 0.1
          ? Math.sin(t * 2.5 + i * 1.3) * morphAmount * 5
          : 0;
        el.style.transform = `translate(calc(-50% + ${s.x}px), calc(-50% + ${s.y}px)) rotate(${wobble}deg)`;

        // b. Animated blob border-radius
        const bw = morphAmount * 20;
        const br0 = 12 + bw + Math.sin(t * 2.1 + i) * bw * 0.8;
        const br1 = 12 + bw + Math.cos(t * 1.7 + i * 1.3) * bw * 0.6;
        const br2 = 12 + bw + Math.sin(t * 2.4 + i * 0.9) * bw * 0.9;
        const br3 = 12 + bw + Math.cos(t * 1.9 + i * 1.7) * bw * 0.7;
        el.style.borderRadius = `${Math.max(8, br0)}px ${Math.max(8, br1)}px ${Math.max(8, br2)}px ${Math.max(8, br3)}px`;

        // c. Background color — white to warm orange (gravitational heating)
        const gChannel = Math.round(255 - morphAmount * 155);
        const bChannel = Math.round(255 - morphAmount * 220);
        const alpha = s.stuck ? 0.38 : Math.max(0.45, 0.88 - morphAmount * 0.42);
        el.style.background = `rgba(255, ${gChannel}, ${bChannel}, ${alpha})`;

        // d. Glow (box-shadow)
        if (morphAmount > 0.05) {
          const glowSize = morphAmount * 35;
          const gGlow = Math.round(160 - morphAmount * 120);
          const glowAlpha = morphAmount * 0.75;
          el.style.boxShadow = `0 0 ${glowSize}px rgba(255,${gGlow},30,${glowAlpha})`;
        } else {
          el.style.boxShadow = '0 2px 20px rgba(0,0,0,0.5)';
        }

        // e. SVG feDisplacementMap (edge distortion)
        const scale = morphAmount * morphAmount * 22;
        if (dispEl) {
          dispEl.setAttribute('scale', scale.toFixed(1));
        }
        el.style.filter = morphAmount > 0.05 ? `url(#morph-${i})` : 'none';

        // f. Pointer events + opacity
        el.style.pointerEvents = s.stuck ? 'none' : 'auto';
        el.style.cursor = s.stuck ? 'default' : 'pointer';
        el.style.opacity = s.stuck ? '0.4' : '1';
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    };
  }, [cards]);

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      background: '#000',
      overflow: 'hidden',
      position: 'relative',
    }}>
      {/* WebGL singularity — drag to rotate */}
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      {/* SVG filter definitions (zero-size, invisible) */}
      <svg style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
        <defs>
          {cards.map((_, i) => (
            <filter key={i} id={`morph-${i}`} x="-30%" y="-30%" width="160%" height="160%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.04"
                numOctaves={3}
                seed={i * 7 + 3}
                result="noise"
              />
              <feDisplacementMap
                ref={(el: SVGFEDisplacementMapElement | null) => { dispRefs.current[i] = el; }}
                in="SourceGraphic"
                in2="noise"
                scale={0}
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          ))}
        </defs>
      </svg>

      {/* Title */}
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        paddingTop: 36,
        textAlign: 'center',
        pointerEvents: 'none',
      }}>
        <div style={{
          fontSize: 'clamp(11px, 1.5vw, 17px)',
          textTransform: 'uppercase',
          letterSpacing: '0.22em',
          fontWeight: 300,
          color: 'rgba(255,255,255,0.45)',
        }}>
          This is where ideas and tasks come to die
        </div>
        <div style={{
          fontFamily: 'monospace',
          fontSize: 10,
          marginTop: 6,
          letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.2)',
        }}>
          overdue tasks fall faster &middot; drag to rotate
        </div>
      </div>

      {/* Orbiting cards — positioned via RAF transforms */}
      <AnimatePresence>
        {cards.map((card, i) => (
          <motion.div
            key={card.id}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: i * 0.12 }}
            ref={(el: HTMLDivElement | null) => { cardRefs.current[i] = el; }}
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: 175,
              willChange: 'transform, border-radius, opacity, filter',
              cursor: 'pointer',
              background: 'rgba(255,255,255,0.88)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 12,
              padding: '10px 13px 12px',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              boxShadow: '0 2px 20px rgba(0,0,0,0.5)',
            }}
          >
            {/* Collaborators row with overdue badge */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 5,
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 3,
                flexWrap: 'wrap',
                flex: 1,
                minWidth: 0,
              }}>
                {card.collaborators.length > 0 ? (
                  card.collaborators.map(c => (
                    <span key={c.id} style={{
                      fontSize: 8,
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      color: 'rgba(15,15,15,0.8)',
                      background: `${card.color}44`,
                      borderRadius: 3,
                      padding: '1px 4px',
                      whiteSpace: 'nowrap',
                    }}>
                      {c.handle}
                    </span>
                  ))
                ) : (
                  <span style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: card.color,
                    display: 'inline-block',
                    flexShrink: 0,
                  }} />
                )}
              </div>
              <span style={{
                fontSize: 9,
                fontWeight: 600,
                color: '#fca5a5',
                letterSpacing: '0.02em',
                flexShrink: 0,
                marginLeft: 4,
              }}>
                +{card.daysOverdue}d
              </span>
            </div>

            {/* Title */}
            <div style={{
              fontSize: 12,
              fontWeight: 500,
              color: 'rgba(15,15,15,0.88)',
              lineHeight: 1.45,
            }}>
              {card.title}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Empty state */}
      {cards.length === 0 && (
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
        }}>
          <div style={{
            fontSize: 13,
            color: 'rgba(255,255,255,0.25)',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
          }}>
            nothing overdue
          </div>
        </div>
      )}
    </div>
  );
}
