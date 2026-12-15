export interface MilestoneGlowOptions {
  align?: 'left' | 'center'
  intensity?: number
  tone?: 'celebrate' | 'comfort'
}

export interface MilestoneGlowHandle {
  destroy(): void
}

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntro;
uniform float uIntensity;
uniform vec2 uFocus;
uniform float uBurst;
uniform float uTone;

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    a *= 0.5;
  }
  return v;
}

float sparkles(vec2 p, float t, float scale) {
  vec2 g = p * scale;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(cell);
  vec2 center = (vec2(hash21(cell + 1.3), hash21(cell + 7.1)) - 0.5) * 0.6;
  float tw = pow(max(0.0, sin(t * (0.6 + h * 1.5) + h * 6.2831)), 10.0);
  float d = length(f - center);
  float size = 0.035 + 0.045 * hash21(cell + 4.2);
  return smoothstep(size, 0.0, d) * tw;
}

void main() {
  vec2 frag = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(frag.x * aspect, frag.y);
  vec2 focus = vec2(uFocus.x * aspect, uFocus.y);
  vec2 q = p - focus;
  float len = length(q);
  float t = uTime;
  float mood = clamp(uTone, 0.0, 1.0);
  // 安慰模式整体慢下来，像一次缓慢的呼吸
  float tt = t * mix(1.0, 0.42, mood);

  float n = fbm(q * 1.35 + vec2(tt * 0.07, -tt * 0.05));
  float n2 = fbm(q * 2.7 - vec2(tt * 0.11, tt * 0.06) + 4.0);
  float pulse = mix(0.84 + 0.16 * sin(t * 1.4), 0.8 + 0.1 * sin(tt * 1.6), mood);
  float halo = exp(-len * (1.65 - 0.3 * n)) * (0.75 + 0.45 * n2) * pulse;

  float ang = atan(q.y, q.x);
  float raysA = pow(max(0.0, sin(ang * 6.0 + tt * 0.55 + n * 1.4) * 0.5 + 0.5), 8.0);
  float raysB = pow(max(0.0, sin(ang * 9.0 - tt * 0.38 + n2 * 1.2) * 0.5 + 0.5), 12.0);
  float rays = (raysA + raysB * 0.55) * exp(-len * 1.05) * smoothstep(0.03, 0.5, len) * 0.7;
  rays *= mix(1.0, 0.28, mood);

  // 围绕奖章缓慢游走的一颗亮光
  float orbitRing = exp(-pow((len - 0.45) * 9.0, 2.0));
  float comet = pow(max(0.0, cos(ang - tt * 0.78)), 18.0) * orbitRing;
  comet *= mix(1.0, 0.48, mood);

  // 入场：庆祝是双圈扩散 + 闪光；安慰只留一圈轻波纹
  float burst = 1.0 - uIntro;
  float ring1 = exp(-pow((len - uIntro * 1.55) * 5.2, 2.0)) * (1.0 - uIntro);
  float ring2 = exp(-pow((len - uIntro * 0.95) * 7.0, 2.0)) * (1.0 - uIntro);
  float ring = mix(
    ring1 + ring2 * 0.65,
    exp(-pow((len - uIntro * 1.15) * 4.2, 2.0)) * (1.0 - uIntro) * 0.55,
    mood
  );
  float flash = (burst * burst * exp(-len * 1.2) * 0.45 + uBurst * exp(-len * 1.25) * 0.3);
  flash *= 1.0 - 0.92 * mood;

  // 飘动的星点（庆祝向上，安慰慢慢向下垂）
  float starTime = tt * 1.1;
  float stars = sparkles(p + vec2(tt * 0.028, mix(-tt * 0.085, tt * 0.018, mood)), starTime, 5.5) * 0.95;
  stars += sparkles(p * 1.37 + vec2(1.7 - tt * 0.02, 3.1 + mix(-tt * 0.055, tt * 0.012, mood)), starTime * 0.83, 4.3) * 0.7;
  stars += sparkles(p * 0.9 + vec2(4.2 + tt * 0.012, 1.4 + mix(-tt * 0.038, tt * 0.01, mood)), starTime * 1.17, 3.1) * 0.45;
  float starMask = smoothstep(0.08, 0.55, len) * smoothstep(1.9, 0.65, len);
  stars *= starMask * mix(1.0 + burst * 2.2 + uBurst * 0.5, 0.6 + uBurst * 0.1, mood);

  vec3 deep = mix(vec3(0.133, 0.459, 0.365), vec3(0.29, 0.34, 0.32), mood);
  vec3 bright = mix(vec3(0.337, 0.686, 0.576), vec3(0.55, 0.71, 0.66), mood);
  vec3 cream = mix(vec3(0.965, 0.89, 0.78), vec3(0.94, 0.92, 0.87), mood);
  vec3 warm = mix(vec3(0.827, 0.631, 0.518), vec3(0.77, 0.67, 0.58), mood);

  vec3 col = mix(deep, bright, clamp(n2, 0.0, 1.0));
  col = mix(col, warm, smoothstep(0.55, 0.95, rays + stars * 0.4));
  float alpha = halo * 0.42 + rays * 0.2 + ring * 0.45 + flash + comet * 0.5;
  col = mix(col, cream, clamp(ring * 0.65 + comet * 0.8 + flash * 0.5, 0.0, 1.0));
  vec3 starCol = mix(warm, cream, 0.4);
  col = mix(col, starCol, clamp(stars * 1.2, 0.0, 1.0));
  alpha += stars * 0.55;
  alpha = clamp(alpha * uIntensity, 0.0, 0.82) * smoothstep(0.0, 0.35, uIntro + 0.15);

  outColor = vec4(col * alpha, alpha);
}
`

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('milestone glow shader compile failed:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export function createMilestoneGlow(
  canvas: HTMLCanvasElement,
  options: MilestoneGlowOptions = {}
): MilestoneGlowHandle | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: 'low-power'
  })

  if (!gl) return null

  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  if (!vertex || !fragment) return null

  const program = gl.createProgram()
  if (!program) return null
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('milestone glow program link failed:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    return null
  }

  gl.useProgram(program)

  const positionLoc = gl.getAttribLocation(program, 'aPosition')
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  gl.enableVertexAttribArray(positionLoc)
  gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0)

  const uRes = gl.getUniformLocation(program, 'uRes')
  const uTime = gl.getUniformLocation(program, 'uTime')
  const uIntro = gl.getUniformLocation(program, 'uIntro')
  const uIntensity = gl.getUniformLocation(program, 'uIntensity')
  const uFocus = gl.getUniformLocation(program, 'uFocus')
  const uBurst = gl.getUniformLocation(program, 'uBurst')
  const uTone = gl.getUniformLocation(program, 'uTone')

  const align = options.align ?? 'left'
  const tone = options.tone ?? 'celebrate'
  const toneValue = tone === 'comfort' ? 1 : 0
  const intensity = options.intensity ?? 1
  const focusX = align === 'left' ? 0.16 : 0.5
  const focusY = 0.5

  const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  let reduceMotion = reduceQuery?.matches ?? false

  let destroyed = false
  let raf = 0
  let introStartedAt = 0
  let visible = typeof IntersectionObserver === 'undefined'
  let docVisible = document.visibilityState !== 'hidden'
  let width = 0
  let height = 0
  let dpr = 1

  const resize = () => {
    const rect = canvas.getBoundingClientRect()
    const nextDpr = Math.min(window.devicePixelRatio || 1, 1.25)
    const nextWidth = Math.max(1, Math.round(rect.width * nextDpr))
    const nextHeight = Math.max(1, Math.round(rect.height * nextDpr))
    if (nextWidth === width && nextHeight === height && nextDpr === dpr) return
    width = nextWidth
    height = nextHeight
    dpr = nextDpr
    canvas.width = width
    canvas.height = height
    gl.viewport(0, 0, width, height)
  }

  const draw = (now: number) => {
    if (destroyed || width === 0 || height === 0) return
    if (!introStartedAt) introStartedAt = now
    const elapsed = Math.max(0, (now - introStartedAt) / 1000)
    const introDuration = tone === 'comfort' ? 1.45 : 1.05
    const intro = reduceMotion ? 1 : Math.min(1, elapsed / introDuration)
    const easedIntro = 1 - Math.pow(1 - intro, 3)
    const time = reduceMotion ? 1.6 : elapsed
    const cycle = elapsed % 5.8
    const burst =
      reduceMotion || tone === 'comfort' || cycle >= 1.5 ? 0 : Math.pow(1 - cycle / 1.5, 2)

    gl.useProgram(program)
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(uRes, width, height)
    gl.uniform1f(uTime, time)
    gl.uniform1f(uIntro, easedIntro)
    gl.uniform1f(uIntensity, intensity)
    gl.uniform2f(uFocus, focusX, focusY)
    gl.uniform1f(uBurst, burst)
    gl.uniform1f(uTone, toneValue)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const requestFrame = () => {
    if (destroyed || raf) return
    raf = requestAnimationFrame(frame)
  }

  const frame = (now: number) => {
    raf = 0
    if (destroyed) return
    if (!visible || !docVisible) return
    draw(now)
    if (!reduceMotion) requestFrame()
  }

  const refresh = () => {
    resize()
    if (reduceMotion) {
      draw(performance.now())
      return
    }
    if (visible && docVisible) requestFrame()
  }

  resize()
  if (reduceMotion) {
    draw(performance.now())
  } else if (visible && docVisible) {
    requestFrame()
  }

  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refresh) : null
  resizeObserver?.observe(canvas)

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const entry = entries[0]
            const nextVisible = !!entry?.isIntersecting
            if (nextVisible === visible) return
            visible = nextVisible
            if (visible) {
              introStartedAt = 0
              refresh()
            }
          },
          { threshold: 0.05 }
        )
      : null
  intersectionObserver?.observe(canvas)

  const onVisibility = () => {
    docVisible = document.visibilityState !== 'hidden'
    if (docVisible) refresh()
  }
  document.addEventListener('visibilitychange', onVisibility)

  const onMotionChange = (event: MediaQueryListEvent) => {
    reduceMotion = event.matches
    if (reduceMotion) {
      cancelAnimationFrame(raf)
      raf = 0
      draw(performance.now())
    } else {
      refresh()
    }
  }
  reduceQuery?.addEventListener?.('change', onMotionChange)

  const onContextLost = (event: Event) => {
    event.preventDefault()
    cancelAnimationFrame(raf)
    raf = 0
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  return {
    destroy() {
      destroyed = true
      cancelAnimationFrame(raf)
      raf = 0
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      reduceQuery?.removeEventListener?.('change', onMotionChange)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
