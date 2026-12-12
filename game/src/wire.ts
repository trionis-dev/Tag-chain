import type { RunRecording, Action } from './types'
const alphabet: Action[] = ['L', 'R', 'J', 'S']
/** Store a delta varint with the action in the low two bits. No positions or timestamps. */
export function encode(r: RunRecording) {
  if (r.v === 2) return r
  let bytes = '',
    last = 0
  for (const [tick, key] of r.inputs) {
    let n = (tick - last) * 4 + alphabet.indexOf(key)
    while (n >= 128) {
      bytes += String.fromCharCode((n & 127) | 128)
      n >>>= 7
    }
    bytes += String.fromCharCode(n)
    last = tick
  }
  return { ...r, inputs: btoa(bytes) }
}
/** Decode at the boundary, keeping the in-memory API identical for either revision. */
export function unpack(r: RunRecording): RunRecording {
  if (r.v !== 3 || typeof r.inputs !== 'string') return r
  const inputs: RunRecording['inputs'] = []
  let tick = 0,
    n = 0,
    shift = 0
  for (const byte of atob(r.inputs)) {
    const b = byte.charCodeAt(0)
    n |= (b & 127) << shift
    if (b & 128) {
      shift += 7
      if (shift > 21) throw Error('delta')
      continue
    }
    tick += n >>> 2
    if (tick > 108000) throw Error('tick')
    inputs.push([tick, alphabet[n & 3]])
    n = shift = 0
  }
  if (shift) throw Error('incomplete')
  return { ...r, inputs }
}
