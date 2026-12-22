/**
 * Step 3: turns the captured frames and the narration into out/impactmesh-demo.mp4
 * (1080p30 H.264, AAC 48 kHz, loudness-normalised to -16 LUFS for web video).
 *
 * Each frame is held until the next one was painted, so motion keeps its real
 * timing. Each narration line starts exactly when its scene started.
 *
 * Optional: MUSIC=/path/to/track.mp3 npm run encode
 *   mixes a music bed under the voice, ducked while the narrator speaks.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { LINES } from './narration.mjs'

const HERE = new URL('./', import.meta.url).pathname
const OUT = join(HERE, 'out')
const { frames, marks, end } = JSON.parse(readFileSync(join(OUT, 'timeline.json'), 'utf8'))
const t0 = frames[0].ts
const total = end - t0
const music = process.env.MUSIC

// Video: a concat list with each frame's on-screen duration.
const list = []
for (let i = 0; i < frames.length; i++) {
  const next = i + 1 < frames.length ? frames[i + 1].ts : end
  list.push(`file '${frames[i].file}'`, `duration ${Math.max(0.001, next - frames[i].ts).toFixed(4)}`)
}
list.push(`file '${frames.at(-1).file}'`)
const listFile = join(OUT, 'frames.txt')
writeFileSync(listFile, list.join('\n'))

// Audio: one input per line, delayed to where its scene began.
const voiceInputs = []
const chains = []
LINES.forEach((line) => {
  const mark = marks.find((m) => m.id === line.id)
  const file = join(OUT, 'voice', `${line.id}.mp3`)
  if (!mark || !existsSync(file)) throw new Error(`Missing voice or timing for ${line.id}`)
  const ms = Math.max(0, Math.round((mark.t - t0) * 1000))
  const idx = voiceInputs.length / 2 + 1 // input 0 is the video; each input is two args
  voiceInputs.push('-i', file)
  chains.push(`[${idx}:a]aresample=48000,adelay=${ms}:all=1[v${idx}]`)
})
const n = chains.length
const voiceMix = `${chains.join(';')};${chains.map((_, i) => `[v${i + 1}]`).join('')}amix=inputs=${n}:normalize=0:dropout_transition=0,apad,atrim=0:${total.toFixed(3)}[voice]`

let audioGraph
const inputs = ['-f', 'concat', '-safe', '0', '-i', listFile, ...voiceInputs]
if (music) {
  inputs.push('-stream_loop', '-1', '-i', music)
  const m = n + 1
  audioGraph =
    `${voiceMix};[voice]asplit=2[vo][key];` +
    `[${m}:a]aresample=48000,volume=0.22,atrim=0:${total.toFixed(3)},afade=t=in:d=2,afade=t=out:st=${(total - 3).toFixed(3)}:d=3[bed];` +
    `[bed][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[duck];` +
    `[vo][duck]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]`
} else {
  audioGraph = `${voiceMix};[voice]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,afade=t=out:st=${(total - 1).toFixed(3)}:d=1[a]`
}

const video = `[0:v]fps=30,scale=1920:1080:flags=lanczos,format=yuv420p,fade=t=in:st=0:d=0.6,fade=t=out:st=${(total - 1.2).toFixed(3)}:d=1.2[v]`
const target = join(OUT, 'impactmesh-demo.mp4')

console.log(`encoding ${frames.length} frames, ${total.toFixed(1)}s${music ? ', with music' : ''}…`)
execFileSync(
  ffmpeg,
  [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    ...inputs,
    '-filter_complex', `${video};${audioGraph}`,
    '-map', '[v]',
    '-map', '[a]',
    '-t', total.toFixed(3),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-tune', 'animation', '-profile:v', 'high', '-r', '30',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-movflags', '+faststart',
    target,
  ],
  { stdio: 'inherit' },
)
const mins = Math.floor(total / 60)
console.log(`→ ${target} (${mins}:${String(Math.round(total % 60)).padStart(2, '0')})`)
