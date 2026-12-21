// TSL port of the Call Lightning funnel from the public ThreeRT VFX pack.
// The gallery uses a WGSL function here. This variant also runs on WebGL2.
import { abs, cos, dot, fract, mix, sin, smoothstep, vec2, vec3, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'

function hash(p: Node<'vec2'>) {
  const b = fract(p.xyx.mul(vec3(0.1031, 0.11369, 0.13787)))
  const q = b.add(dot(b, b.yzx.add(19.19)))
  return fract(q.x.add(q.y).mul(q.z))
}
function noise(p: Node<'vec2'>) {
  const c = p.floor(),
    d = fract(p)
  const u = d.mul(d).mul(d.mul(-2).add(3))
  const a = mix(hash(c), hash(c.add(vec2(1, 0))), u.x)
  const b = mix(hash(c.add(vec2(0, 1))), hash(c.add(1)), u.x)
  return mix(a, b, u.y)
}
export function stormCloud(
  pos: Node<'vec3'>,
  time: Node<'float'>,
  strength: Node<'float'>,
  charge: Node<'float'>,
) {
  const r = pos.xz.length().mul(0.05)
  const k = r.sqrt().mul(-2.83).sub(time.mul(0.64))
  const s = sin(k),
    c = cos(k)
  const p = vec2(c.mul(pos.x).sub(s.mul(pos.z)), s.mul(pos.x).add(c.mul(pos.z))).mul(0.24)
  const v = vec2(0.23, 0.15).mul(time)
  const d = noise(p.add(v))
    .mul(0.55)
    .add(noise(p.mul(2.73).sub(v)).mul(0.26))
    .add(noise(p.mul(6.92).add(v)).mul(0.13))
    .add(noise(p.mul(13.01).sub(v)).mul(0.06))
  const a = smoothstep(0.02, 0.28, r).mul(smoothstep(0.46, 1, r.add(d.sub(0.5).mul(0.3))).oneMinus())
  const n = smoothstep(0.29, 0.84, d)
  const thread = abs(d.sub(0.59)).oneMinus().pow(22)
  const rim = smoothstep(0.15, 0.88, r).oneMinus()
  const col = vec3(0.006, 0.002, 0.032)
    .add(vec3(0.088, 0.014, 0.29).mul(n))
    .add(vec3(0.14, 0.095, 0.43).mul(thread).mul(rim).mul(charge.mul(3).add(0.74)))
    .add(vec3(0.15, 0.055, 0.43).mul(rim).mul(n).mul(charge))
  return vec4(col, strength.mul(a).mul(n.mul(0.58).add(0.32)))
}
