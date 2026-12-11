/**
 * Lightweight 2D FDTD-ish wave equation solver.
 * Uses a second-order finite-difference scheme with absorbing boundaries
 * (simple exponential damping near edges) and support for hard obstacles
 * and soft phase/velocity modifiers for refractive regions.
 */

export type ViewMode = 'intensity' | 'field' | 'phase'

export interface Source {
  x: number
  y: number
  frequency: number // cycles per second (relative)
  amplitude: number
  phase: number
  active: boolean
}

export interface Obstacle {
  // axis-aligned rectangle in grid coords
  x0: number
  y0: number
  x1: number
  y1: number
  kind: 'hard' | 'soft' // hard = Dirichlet, soft = refractive index
  index?: number // for soft
}

export interface WaveSimOptions {
  width: number
  height: number
  c?: number // wave speed (cells per step)
  damping?: number
}

export class WaveSim {
  readonly width: number
  readonly height: number
  readonly size: number

  // double-buffered fields
  private uPrev: Float32Array
  private uCurr: Float32Array
  private uNext: Float32Array

  // refractive index squared (c^2 map)
  private c2: Float32Array
  // hard wall mask (0 = wall)
  private mask: Uint8Array

  sources: Source[] = []
  obstacles: Obstacle[] = []

  private time = 0
  private steps = 0
  c: number
  damping: number

  constructor(opts: WaveSimOptions) {
    this.width = opts.width
    this.height = opts.height
    this.size = this.width * this.height
    this.c = opts.c ?? 0.45
    this.damping = opts.damping ?? 0.001

    this.uPrev = new Float32Array(this.size)
    this.uCurr = new Float32Array(this.size)
    this.uNext = new Float32Array(this.size)
    this.c2 = new Float32Array(this.size).fill(this.c * this.c)
    this.mask = new Uint8Array(this.size).fill(1)
  }

  reset() {
    this.uPrev.fill(0)
    this.uCurr.fill(0)
    this.uNext.fill(0)
    this.time = 0
    this.steps = 0
    this.rebuildMaps()
  }

  rebuildMaps() {
    this.c2.fill(this.c * this.c)
    this.mask.fill(1)

    for (const obs of this.obstacles) {
      const x0 = Math.max(0, Math.floor(obs.x0))
      const y0 = Math.max(0, Math.floor(obs.y0))
      const x1 = Math.min(this.width - 1, Math.ceil(obs.x1))
      const y1 = Math.min(this.height - 1, Math.ceil(obs.y1))

      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * this.width + x
          if (obs.kind === 'hard') {
            this.mask[i] = 0
            this.uPrev[i] = 0
            this.uCurr[i] = 0
          } else {
            const n = obs.index ?? 1.5
            this.c2[i] = (this.c / n) ** 2
          }
        }
      }
    }
  }

  addSource(s: Source) {
    this.sources.push(s)
  }

  step(dt = 1) {
    const { width: w, height: h, c2, mask } = this
    const uP = this.uPrev
    const uC = this.uCurr
    const uN = this.uNext

    // inject sources into current field
    for (const s of this.sources) {
      if (!s.active) continue
      const ix = Math.round(s.x)
      const iy = Math.round(s.y)
      if (ix < 1 || ix >= w - 1 || iy < 1 || iy >= h - 1) continue
      const i = iy * w + ix
      if (mask[i] === 0) continue
      const val = s.amplitude * Math.sin(2 * Math.PI * s.frequency * this.time + s.phase)
      uC[i] += val
    }

    // interior update (2nd order wave equation)
    // u_tt = c^2 ∇²u
    // discretized: u^{n+1} = 2u^n - u^{n-1} + c² Δt² ∇²u^n
    // with Δt = 1, and 5-point Laplacian
    for (let y = 1; y < h - 1; y++) {
      const row = y * w
      for (let x = 1; x < w - 1; x++) {
        const i = row + x
        if (mask[i] === 0) {
          uN[i] = 0
          continue
        }

        const lap =
          uC[i - 1] + uC[i + 1] + uC[i - w] + uC[i + w] - 4 * uC[i]

        let next = 2 * uC[i] - uP[i] + c2[i] * lap

        // mild global damping for numerical stability & absorption
        next *= 1 - this.damping

        // stronger damping near borders (simple PML-like)
        const border = Math.min(x, y, w - 1 - x, h - 1 - y)
        if (border < 16) {
          const t = border / 16
          next *= 0.92 + 0.08 * t
        }

        uN[i] = next
      }
    }

    // zero boundaries
    for (let x = 0; x < w; x++) {
      uN[x] = 0
      uN[(h - 1) * w + x] = 0
    }
    for (let y = 0; y < h; y++) {
      uN[y * w] = 0
      uN[y * w + w - 1] = 0
    }

    // rotate buffers
    this.uPrev = uC
    this.uCurr = uN
    this.uNext = uP // reuse

    this.time += dt
    this.steps++
  }

  /** Render current field into ImageData (RGBA) */
  render(
    imageData: ImageData,
    mode: ViewMode = 'intensity',
    gain = 1.5,
  ) {
    const data = imageData.data
    const u = this.uCurr
    const w = this.width
    const h = this.height

    for (let i = 0; i < this.size; i++) {
      const v = u[i]
      let r = 0, g = 0, b = 0, a = 255

      if (this.mask[i] === 0) {
        // obstacle: dark slate
        r = 18; g = 18; b = 28
      } else if (mode === 'field') {
        // bipolar field: cyan / magenta
        const t = Math.tanh(v * gain)
        if (t >= 0) {
          r = 0
          g = Math.floor(180 * t)
          b = Math.floor(255 * t)
        } else {
          r = Math.floor(255 * -t)
          g = 0
          b = Math.floor(180 * -t)
        }
      } else if (mode === 'intensity') {
        // |u|² with perceptual scale
        const inten = Math.min(1, (v * v) * gain * gain)
        // blackbody-ish + cyan core
        const t = Math.sqrt(inten)
        r = Math.floor(20 + 180 * t * t)
        g = Math.floor(30 + 200 * t)
        b = Math.floor(60 + 255 * Math.pow(t, 0.7))
      } else {
        // phase (approximate via sign + magnitude)
        const phase = Math.atan2(v, 0.001) // crude
        const mag = Math.min(1, Math.abs(v) * gain)
        const hue = ((phase / Math.PI) + 1) * 0.5 // 0..1
        // simple HSV -> RGB
        const h6 = hue * 6
        const s = 0.85
        const vv = mag
        const c = vv * s
        const x = c * (1 - Math.abs((h6 % 2) - 1))
        const m = vv - c
        let rr = 0, gg = 0, bb = 0
        if (h6 < 1) { rr = c; gg = x; bb = 0 }
        else if (h6 < 2) { rr = x; gg = c; bb = 0 }
        else if (h6 < 3) { rr = 0; gg = c; bb = x }
        else if (h6 < 4) { rr = 0; gg = x; bb = c }
        else if (h6 < 5) { rr = x; gg = 0; bb = c }
        else { rr = c; gg = 0; bb = x }
        r = Math.floor((rr + m) * 255)
        g = Math.floor((gg + m) * 255)
        b = Math.floor((bb + m) * 255)
      }

      const pi = i * 4
      data[pi] = r
      data[pi + 1] = g
      data[pi + 2] = b
      data[pi + 3] = a
    }
  }

  get stepsCount() {
    return this.steps
  }

  get simTime() {
    return this.time
  }
}
