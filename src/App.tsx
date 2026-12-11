import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, Pause, RotateCcw, Zap, Layers, Eye } from 'lucide-react'
import { WaveSim, type ViewMode, type Source, type Obstacle } from './lib/wave'

const GRID_W = 320
const GRID_H = 240
const STEPS_PER_FRAME = 2

const PRESETS: Record<
  string,
  { sources: Source[]; obstacles: Obstacle[]; label: string; desc: string }
> = {
  doubleslit: {
    label: 'Double slit',
    desc: 'Classic interference from two coherent sources behind a barrier.',
    sources: [
      { x: 40, y: 100, frequency: 0.08, amplitude: 2.2, phase: 0, active: true },
      { x: 40, y: 140, frequency: 0.08, amplitude: 2.2, phase: 0, active: true },
    ],
    obstacles: [
      { x0: 70, y0: 0, x1: 78, y1: 95, kind: 'hard' },
      { x0: 70, y0: 110, x1: 78, y1: 130, kind: 'hard' },
      { x0: 70, y0: 145, x1: 78, y1: 240, kind: 'hard' },
    ],
  },
  lens: {
    label: 'Refractive lens',
    desc: 'A soft elliptical region of higher index focuses a plane-wave-like front.',
    sources: [
      { x: 20, y: 80, frequency: 0.07, amplitude: 1.4, phase: 0, active: true },
      { x: 20, y: 100, frequency: 0.07, amplitude: 1.4, phase: 0, active: true },
      { x: 20, y: 120, frequency: 0.07, amplitude: 1.4, phase: 0, active: true },
      { x: 20, y: 140, frequency: 0.07, amplitude: 1.4, phase: 0, active: true },
      { x: 20, y: 160, frequency: 0.07, amplitude: 1.4, phase: 0, active: true },
    ],
    obstacles: [
      // approximate ellipse with soft index
      { x0: 120, y0: 60, x1: 200, y1: 180, kind: 'soft', index: 1.8 },
    ],
  },
  cusp: {
    label: 'Fold / cusp',
    desc: 'Asymmetric phase screen producing fold caustics — the geometry of light focusing.',
    sources: [
      { x: 30, y: 120, frequency: 0.06, amplitude: 3.0, phase: 0, active: true },
    ],
    obstacles: [
      // stepped soft regions to approximate a cubic phase (cusp catastrophe)
      { x0: 90, y0: 40, x1: 110, y1: 200, kind: 'soft', index: 1.15 },
      { x0: 110, y0: 50, x1: 130, y1: 190, kind: 'soft', index: 1.35 },
      { x0: 130, y0: 65, x1: 150, y1: 175, kind: 'soft', index: 1.55 },
      { x0: 150, y0: 85, x1: 165, y1: 155, kind: 'soft', index: 1.75 },
    ],
  },
  free: {
    label: 'Free field',
    desc: 'Single point source. Click the canvas to place additional sources.',
    sources: [
      { x: 80, y: 120, frequency: 0.09, amplitude: 2.5, phase: 0, active: true },
    ],
    obstacles: [],
  },
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const simRef = useRef<WaveSim | null>(null)
  const rafRef = useRef<number>(0)
  const imageDataRef = useRef<ImageData | null>(null)

  const [running, setRunning] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('intensity')
  const [preset, setPreset] = useState('doubleslit')
  const [gain, setGain] = useState(1.8)
  const [freq, setFreq] = useState(0.08)
  const [steps, setSteps] = useState(0)

  const loadPreset = useCallback((key: string) => {
    const p = PRESETS[key]
    if (!p) return
    const sim = new WaveSim({ width: GRID_W, height: GRID_H, c: 0.42, damping: 0.0008 })
    sim.sources = p.sources.map((s) => ({ ...s }))
    sim.obstacles = p.obstacles.map((o) => ({ ...o }))
    sim.rebuildMaps()
    simRef.current = sim
    setPreset(key)
    setSteps(0)
  }, [])

  useEffect(() => {
    loadPreset('doubleslit')
  }, [loadPreset])

  // main loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    canvas.width = GRID_W
    canvas.height = GRID_H
    imageDataRef.current = ctx.createImageData(GRID_W, GRID_H)

    let last = performance.now()

    const loop = (now: number) => {
      rafRef.current = requestAnimationFrame(loop)
      if (!running || !simRef.current || !imageDataRef.current) return

      // adaptive step count for roughly 60fps feel
      const dt = Math.min(32, now - last)
      last = now
      const n = Math.max(1, Math.round((STEPS_PER_FRAME * dt) / 16))

      for (let i = 0; i < n; i++) simRef.current.step()

      simRef.current.render(imageDataRef.current, viewMode, gain)
      ctx.putImageData(imageDataRef.current, 0, 0)
      setSteps(simRef.current.stepsCount)
    }

    rafRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafRef.current)
  }, [running, viewMode, gain])

  // sync frequency to all sources
  useEffect(() => {
    const sim = simRef.current
    if (!sim) return
    for (const s of sim.sources) s.frequency = freq
  }, [freq])

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const sim = simRef.current
    const canvas = canvasRef.current
    if (!sim || !canvas) return
    const rect = canvas.getBoundingClientRect()
    const sx = (e.clientX - rect.left) / rect.width
    const sy = (e.clientY - rect.top) / rect.height
    const x = sx * GRID_W
    const y = sy * GRID_H
    sim.sources.push({
      x,
      y,
      frequency: freq,
      amplitude: 2.0,
      phase: Math.random() * Math.PI * 2,
      active: true,
    })
  }

  const reset = () => {
    loadPreset(preset)
  }

  const current = PRESETS[preset]

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 300px',
        height: '100%',
        gap: 0,
        background: 'var(--bg)',
      }}
    >
      {/* Main stage */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background:
            'radial-gradient(ellipse at 30% 20%, #12121c 0%, #07070b 60%)',
          overflow: 'hidden',
        }}
      >
        <canvas
          ref={canvasRef}
          onClick={onCanvasClick}
          style={{
            width: 'min(92%, 960px)',
            height: 'auto',
            aspectRatio: `${GRID_W} / ${GRID_H}`,
            borderRadius: 12,
            border: '1px solid var(--border)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.55)',
            cursor: 'crosshair',
            imageRendering: 'pixelated',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: 20,
            left: 24,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: '-0.02em',
              color: 'var(--text)',
            }}
          >
            Caustica
          </h1>
          <p style={{ fontSize: 12, color: 'var(--muted)', maxWidth: 280 }}>
            Catastrophe optics laboratory — folds, cusps & interference
          </p>
        </div>
        <div
          style={{
            position: 'absolute',
            bottom: 18,
            left: 24,
            fontSize: 11,
            color: 'var(--muted)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          steps {steps.toLocaleString()} · {GRID_W}×{GRID_H}
        </div>
      </div>

      {/* Sidebar */}
      <aside
        style={{
          borderLeft: '1px solid var(--border)',
          background: 'var(--panel)',
          padding: '20px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`btn ${running ? 'btn-ghost' : 'btn-primary'}`}
            onClick={() => setRunning((r) => !r)}
            style={{ flex: 1 }}
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
            {running ? 'Pause' : 'Run'}
          </button>
          <button className="btn btn-ghost" onClick={reset} title="Reset">
            <RotateCcw size={14} />
          </button>
        </div>

        <section>
          <h2
            style={{
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--muted)',
              marginBottom: 10,
            }}
          >
            Presets
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {Object.entries(PRESETS).map(([key, p]) => (
              <button
                key={key}
                className="btn btn-ghost"
                onClick={() => loadPreset(key)}
                style={{
                  justifyContent: 'flex-start',
                  background:
                    preset === key ? 'rgba(124,92,255,0.15)' : undefined,
                  borderColor:
                    preset === key ? 'var(--accent)' : undefined,
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p
            style={{
              marginTop: 10,
              fontSize: 12,
              color: 'var(--muted)',
              lineHeight: 1.45,
            }}
          >
            {current?.desc}
          </p>
        </section>

        <section>
          <h2
            style={{
              fontSize: 11,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--muted)',
              marginBottom: 10,
            }}
          >
            View
          </h2>
          <div style={{ display: 'flex', gap: 6 }}>
            {(
              [
                ['intensity', 'Intensity', Eye],
                ['field', 'Field', Layers],
                ['phase', 'Phase', Zap],
              ] as const
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                className="btn btn-ghost"
                onClick={() => setViewMode(mode)}
                style={{
                  flex: 1,
                  flexDirection: 'column',
                  gap: 4,
                  padding: '10px 6px',
                  background:
                    viewMode === mode ? 'rgba(124,92,255,0.15)' : undefined,
                  borderColor:
                    viewMode === mode ? 'var(--accent)' : undefined,
                  fontSize: 11,
                }}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="slider-row">
          <label>
            <span>Frequency</span>
            <span>{freq.toFixed(3)}</span>
          </label>
          <input
            type="range"
            min={0.03}
            max={0.18}
            step={0.005}
            value={freq}
            onChange={(e) => setFreq(parseFloat(e.target.value))}
          />
        </section>

        <section className="slider-row">
          <label>
            <span>Gain</span>
            <span>{gain.toFixed(1)}</span>
          </label>
          <input
            type="range"
            min={0.4}
            max={4}
            step={0.1}
            value={gain}
            onChange={(e) => setGain(parseFloat(e.target.value))}
          />
        </section>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            fontSize: 11,
            color: 'var(--muted)',
            lineHeight: 1.5,
          }}
        >
          <p>
            Click the field to place extra coherent sources. Hard obstacles are
            Dirichlet walls; soft regions raise refractive index and bend
            wavefronts into caustics.
          </p>
          <p style={{ marginTop: 8 }}>
            Built with a second-order finite-difference wave solver + simple
            absorbing layers. No GPU required.
          </p>
        </div>
      </aside>
    </div>
  )
}
