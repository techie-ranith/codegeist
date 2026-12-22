/**
 * Step 1: synthesises each narration line with Microsoft Edge's online neural TTS.
 * Only the narration text in narration.mjs is sent. Output: out/voice/<id>.mp3 and
 * out/voice/lines.json (id → duration in seconds). Lines whose text and voice are
 * unchanged are reused, so editing one line only re-synthesises that line.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import { LINES, RATE, VOICE } from './narration.mjs'

const DIR = new URL('./out/voice/', import.meta.url).pathname
mkdirSync(DIR, { recursive: true })
const INDEX = join(DIR, 'lines.json')
const previous = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : {}

/** Duration in seconds, read from ffmpeg's banner (ffmpeg-static ships no ffprobe). */
export function duration(file) {
  let out = ''
  try {
    execFileSync(ffmpeg, ['-hide_banner', '-i', file], { stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    out = String(e.stderr)
  }
  const m = out.match(/Duration: (\d+):(\d+):(\d+\.\d+)/)
  if (!m) throw new Error(`No duration for ${file}`)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

const tts = new MsEdgeTTS()
await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)

const index = {}
let made = 0
for (const line of LINES) {
  const hash = createHash('sha1').update(`${VOICE}|${RATE}|${line.text}`).digest('hex').slice(0, 12)
  const file = join(DIR, `${line.id}.mp3`)
  if (previous[line.id]?.hash === hash && existsSync(file)) {
    index[line.id] = previous[line.id]
    continue
  }
  const tmp = join(DIR, `.tmp-${line.id}`)
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp)
  const { audioFilePath } = await tts.toFile(tmp, line.text, { rate: RATE })
  renameSync(audioFilePath, file)
  rmSync(tmp, { recursive: true, force: true })
  index[line.id] = { hash, seconds: duration(file) }
  made++
  process.stdout.write(`voice ${line.id} ${index[line.id].seconds.toFixed(2)}s\n`)
}
tts.close()

writeFileSync(INDEX, JSON.stringify(index, null, 2))
const total = Object.values(index).reduce((s, l) => s + l.seconds, 0)
console.log(`${made} synthesised, ${LINES.length - made} reused · ${total.toFixed(1)}s of speech`)
