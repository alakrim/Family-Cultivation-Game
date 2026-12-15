import { brushTrees } from './brush.ts';
import { architecture, heightAt, type Ground } from './architecture.ts';
import { district, footprint, METRE, SPAN, type District } from './district.ts';
import { centre, type Landscape } from './landscape.ts';
import type { MapProjection, ProjectedSettlement } from '../contracts/map.ts';
import type { MapCamera } from '../../vendor/atlas/src/renderer/camera.js';
import { rand } from '../sim/util.ts';

const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec4 paint;
layout(location=2) in vec3 species;
uniform mat4 vp;
uniform vec3 origin;
uniform vec3 breeze;
uniform vec3 orientation;
uniform bool leaves;
out vec3 local;
out vec4 ink;
out vec2 leafUV;
void main(){
  local=point; ink=paint; leafUV=vec2(0.);
  if(leaves){
    vec2 quad=vec2(gl_VertexID%2,gl_VertexID/2);
    float phase=dot(point.xz,vec2(.078,.042))+breeze.z*1.8;
    float wave=.35+.26*sin(phase)+.12*sin(2.4*phase);
    vec2 dir=orientation.xy;
    float climb=quad.y*species.x;
    local.xz+=dir*(quad.x-.5)*species.x;
    local.xz+=vec2(dir.y,-dir.x)*climb*orientation.z;
    local.xz+=breeze.xy*quad.y*quad.y*wave;
    local.y+=climb;
    leafUV=(vec2(mod(species.y,4.),floor(species.y/4.))+vec2(quad.x,1.-quad.y))/vec2(4.,3.);
    ink=vec4(vec3(species.z),0.);
  }
  gl_Position=vp*vec4(origin+local*${METRE},1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 local;
in vec4 ink;
in vec2 leafUV;
out vec4 outColor;
uniform sampler2D lightMap;
uniform sampler2D streets;
uniform sampler2D crowns;
uniform sampler2D paper;
uniform bool paving;
uniform bool dusk;
uniform bool leaves;
uniform float datum;
uniform vec3 eye;
void main(){
  vec2 uv=local.xz/${SPAN}.+.5;
  float y=local.y+datum;
  vec2 sun=uv+y*vec2(.65,-.55)/${SPAN}.;
  float obstruction=texture(lightMap,sun).r*85.-y;
  float shade=smoothstep(.35,1.3,obstruction);
  vec4 pigment=ink;
  vec2 wash=texture(paper,local.xz*.016).rg-.5;
  vec2 fibre=texture(paper,(local.xz+local.y*.52)*.19).rg-.5;
  if(leaves){
    vec4 leaf=texture(crowns,leafUV);
    if(leaf.a<.32)discard;
    pigment.rgb*=leaf.rgb;
    pigment.a=smoothstep(.29,.64,leaf.a);
    shade*=.52;
  }else if(!paving){
    vec3 n=normalize(cross(dFdx(local),dFdy(local)));
    pigment.rgb*=.79+.27*max(0.,dot(n,normalize(vec3(-.65,1.,.55))));
    pigment.rgb*=1.+.23*fibre.x+.12*wash.x;
  }else{
    vec2 off=(wash*.95+fibre*.23)*smoothstep(15.,25.,length(local.xz))/${SPAN}.;
    pigment=texture(streets,uv+off);
    if(pigment.a<.02)discard;
    pigment.rgb*=1.+wash.y*.45+fibre.x*.44+fibre.y*.19;
  }
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  vec3 day=pigment.rgb*mix(vec3(1.13,1.055,.925),vec3(.52,.63,.77),shade);
  vec3 col=day;
  if(dusk){
    float lamp=texture(lightMap,uv).g;
    col=pigment.rgb*vec3(.28,.39,.56)+vec3(.018,.04,.063);
    col+=vec3(.84,.375,.073)*lamp*max(.0,1.-max(0.,local.y)*.105);
    if(!paving&&!leaves)col=mix(col,vec3(1.,.72,.315),ink.a);
  }
  float depth=dot(local.xz,-eye.xz);
  float veil=smoothstep(8.,108.,depth+wash.y*14.);
  col=mix(col,dusk?vec3(.17,.28,.36):vec3(.82,.83,.68),veil*.52);
  outColor=vec4(col+(grain-.5)*.045,paving||leaves?pigment.a:1.);
}`;

function program(gl: WebGL2RenderingContext) {
  const p = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? 'District shader');
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) ?? 'District program');
  return p;
}

// A transparent paint layer hugs the relief. The same transform is used by
// the house foundations, the kitchen gardens and the shadow/light maps.
function paintStreets(plan: District, low: boolean) {
  const paper = document.createElement('canvas');
  const n = (paper.width = paper.height = low ? 512 : 1024);
  const ctx = paper.getContext('2d')!;
  ctx.translate(n / 2, n / 2);
  ctx.scale(n / SPAN, n / SPAN);
  const random = (i: number, j: number) => rand(plan.key, 'paper', i, j) / 4294967296;
  // The paths wear through a wash of moss, silt and low ground cover.
  ctx.fillStyle = '#66784c';
  ctx.fillRect(-SPAN / 2, -SPAN / 2, SPAN, SPAN);
  for (let i = 0; i < 870; i++) {
    const x = (random(i, 63) - 0.5) * SPAN,
      z = (random(i, 64) - 0.5) * SPAN;
    ctx.fillStyle = ['#354f386b', '#a1a64b45', '#c3a76138', '#31564877'][i % 4];
    ctx.beginPath();
    ctx.ellipse(x, z, 2 + random(i, 65) * 10, 1 + random(i, 66) * 4, random(i, 67) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Thin contour strips of barley and wet rice on the margins of the yards.
  if (plan.count > 0)
    for (let k = 0; k < 34; k++) {
      const a = 6.28 * random(k, 41),
        radius = 33 + random(k, 42) * 63;
      const x = radius * Math.cos(a),
        z = radius * Math.sin(a);
      if (plan.lots.some((p) => Math.hypot(x - p.x, z - p.z) < 15)) continue;
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(plan.angle + (random(k, 43) - 0.5) * 0.8);
      const hue = ['#829549', '#bca34f', '#658f64', '#748f46', '#81a390'][k % 5];
      for (let i = 0; i < 4; i++) {
        const dz = i * 4;
        ctx.fillStyle = hue;
        ctx.strokeStyle = '#5c6537';
        ctx.lineWidth = 0.47;
        ctx.beginPath();
        ctx.moveTo(-14 + 1.6 * i, dz);
        ctx.quadraticCurveTo(-3, dz - 3, 12 - i * 0.8, dz + 1);
        ctx.lineTo(11 - i * 0.8, dz + 5);
        ctx.quadraticCurveTo(-3, dz + 1, -13 + 1.6 * i, dz + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 0.31;
        ctx.strokeStyle = '#fff5a867';
        for (let j = 1; j <= 3; j++) {
          ctx.beginPath();
          ctx.moveTo(-12 + i * 1.6, dz + j);
          ctx.quadraticCurveTo(-3, dz - 3 + j, 10 - i * 0.8, dz + 1 + j);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  for (const p of plan.lots) {
    const radius = p.width * 1.04;
    const shade = ctx.createRadialGradient(p.x, p.z, 1, p.x, p.z, radius);
    shade.addColorStop(0, '#a49468');
    shade.addColorStop(0.55, '#99835b9e');
    shade.addColorStop(1, '#87734a00');
    ctx.fillStyle = shade;
    ctx.fillRect(p.x - radius, p.z - radius, radius * 2, radius * 2);
  }
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const lane of plan.lanes) {
    ctx.beginPath();
    const pts = lane.points;
    ctx.moveTo(pts[0].x, pts[0].z);
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i],
        q = pts[i + 1];
      ctx.quadraticCurveTo(p.x, p.z, 0.8 * p.x + 0.2 * q.x, 0.8 * p.z + 0.2 * q.z);
    }
    ctx.lineTo(pts.at(-1)!.x, pts.at(-1)!.z);
    for (const [width, col] of [
      [1.8, '#533f281f'],
      [1.15, '#907951'],
      [0.93, '#ae986e'],
      [0.4, '#c4ac809e'],
    ] as const) {
      ctx.lineWidth = lane.width * width;
      ctx.strokeStyle = col;
      ctx.stroke();
    }
  }
  for (const p of plan.lots) {
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(p.rotation);
    ctx.fillStyle = '#70594099';
    ctx.fillRect(-p.width * 0.55, -p.depth * 0.59, p.width * 1.1, p.depth * 1.33);
    if (p.role === 'house') {
      ctx.fillStyle = '#c2ab7b';
      ctx.fillRect(-p.width * 0.28, p.depth * 0.5, p.width * 0.55, 4);
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = j % 2 ? '#627348' : '#71834b';
        ctx.fillRect(-p.width / 2, p.depth * 0.55 + j * 0.75, 2, 0.52);
      }
    }
    ctx.restore();
  }
  if (plan.court) {
    ctx.save();
    ctx.rotate(plan.angle);
    ctx.fillStyle = '#877e6c';
    ctx.fillRect(-18.9, -14, 37.8, 29);
    for (let j = 0; j < 24; j++)
      for (let i = 0; i < 20; i++) {
        const x = -19 + i * 1.9,
          z = -14 + j * 1.2;
        ctx.fillStyle = ['#b8ab92', '#c8b99b', '#c4b598', '#b5a68e'][Math.floor(random(i, j) * 4)];
        ctx.fillRect(x + 0.04, z + 0.04, 1.82, 1.12);
      }
    ctx.strokeStyle = '#715d48';
    ctx.lineWidth = 0.25;
    ctx.strokeRect(-8, 1, 16, 11);
    ctx.strokeStyle = '#d3bd90';
    ctx.lineWidth = 0.17;
    ctx.beginPath();
    ctx.arc(0, 6.5, 4, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#657047';
      ctx.fillRect(9 * side - 1, 2, 2, 9);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createRadialGradient(0, 0, 81, 0, 0, 114);
  fade.addColorStop(0, 'black');
  fade.addColorStop(1, 'transparent');
  ctx.fillStyle = fade;
  ctx.fillRect(-SPAN / 2, -SPAN / 2, SPAN, SPAN);
  ctx.restore();
  // Broken ink and grain keep large smooth yards from reading as plastic.
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9400; i++) {
    ctx.fillStyle = i % 2 ? '#463e342a' : '#ffe6b72e';
    ctx.fillRect((random(i, 2) - 0.5) * 205, (random(i, 3) - 0.5) * 205, 0.25 + random(i, 4) * 1.3, 0.28);
  }
  return paper;
}

function paving(ground: Ground) {
  const grid = 42;
  const data = new Float32Array(grid * grid * 6 * 4);
  let off = 0;
  const node = (i: number, j: number) => {
    const x = (i / grid - 0.5) * SPAN,
      z = (j / grid - 0.5) * SPAN;
    data[off++] = x;
    data[off++] = ground(x, z);
    data[off++] = z;
    off++;
  };
  for (let i = 0; i < grid; i++)
    for (let j = 0; j < grid; j++) {
      node(i, j);
      node(i + 1, j);
      node(i, j + 1);
      node(i + 1, j);
      node(i + 1, j + 1);
      node(i, j + 1);
    }
  return data;
}

function upload(gl: WebGL2RenderingContext, data: Float32Array) {
  const vao = gl.createVertexArray(),
    buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
  gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.bindVertexArray(null);
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 4);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
    },
  };
}
function canopy(gl: WebGL2RenderingContext, trees: Float32Array) {
  const vao = gl.createVertexArray(),
    buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, trees, gl.STATIC_DRAW);
  for (const index of [0, 2]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, index * 6);
    gl.vertexAttribDivisor(index, 1);
  }
  gl.bindVertexArray(null);
  return {
    draw() {
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, trees.length / 6);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(buffer);
    },
  };
}
function texture(gl: WebGL2RenderingContext) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}
function makeTown(
  gl: WebGL2RenderingContext,
  l: Landscape,
  s: ProjectedSettlement,
  near: boolean,
  low: boolean,
) {
  const id = s.county;
  const { x: u, y: v } = centre(l.geo, id);
  const t = l.world.terrain;
  const { base, ground } = heightAt(t.sampleElevation, t.seaLevel, 0.115, u, v);
  const exits = l.world.geopolitics.routes
    .filter((r) => r.a === id || r.b === id)
    .map((r) => {
      const offset = Math.min(5, r.points.length - 1);
      const p = r.points[r.a === id ? offset : r.points.length - 1 - offset];
      return { x: p.x - u, z: p.y - v };
    });
  const plan = district(l.geo.seed, s, exits);
  const arch = architecture(plan, ground, near, low);
  const streets = upload(gl, paving(ground)),
    homes = upload(gl, arch.vertices);
  const trees = canopy(gl, arch.instances);
  const light = texture(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, arch.size, arch.size, 0, gl.RG, gl.UNSIGNED_BYTE, arch.mask);
  const ink = texture(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintStreets(plan, low));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return {
    base,
    u,
    v,
    ink,
    light,
    streets,
    homes,
    trees,
    rise: arch.rise,
    dispose() {
      streets.dispose();
      homes.dispose();
      trees.dispose();
      gl.deleteTexture(light);
      gl.deleteTexture(ink);
    },
  };
}

export class DistrictRenderer {
  private gl: WebGL2RenderingContext;
  private shader: WebGLProgram;
  private cache = new Map<string, ReturnType<typeof makeTown>>();
  private low: boolean;
  private crowns?: WebGLTexture;
  active = -1;
  constructor(gl: WebGL2RenderingContext, low: boolean) {
    this.gl = gl;
    this.shader = program(gl);
    this.low = low;
  }
  draw(l: Landscape, p: MapProjection, c: MapCamera, night: boolean, wind: number, time: number) {
    const gl = this.gl;
    this.active = -1;
    if (c.distance > 0.27 || gl.isContextLost()) return;
    let closest: ProjectedSettlement | undefined,
      distance = 0.047 + c.distance * 0.24;
    for (const s of p.settlements) {
      if (!(p.knowledge[s.county] >= 2)) continue;
      const at = centre(l.geo, s.county);
      const d = Math.hypot(at.x * 2 - 1 - c.targetX, at.y * 2 - 1 - c.targetZ);
      if (d < distance) {
        distance = d;
        closest = s;
      }
    }
    if (!closest) return;
    this.active = closest.county;
    const near = c.distance < 0.076;
    const key = [
      l.geo.seed,
      l.geo.generator,
      closest.id,
      closest.county,
      closest.kind,
      footprint(closest),
      l.visibility,
      near,
    ].join('/');
    let town = this.cache.get(key);
    if (!town) {
      if (this.cache.size >= 2) {
        const first = this.cache.keys().next().value!;
        this.cache.get(first)!.dispose();
        this.cache.delete(first);
      }
      town = makeTown(gl, l, closest, near, this.low);
      this.cache.set(key, town);
    }
    if (!this.crowns) {
      this.crowns = texture(gl)!;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, brushTrees());
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }
    const loc = (name: string) => gl.getUniformLocation(this.shader, name);
    gl.useProgram(this.shader);
    gl.uniformMatrix4fv(loc('vp'), false, c.viewProj);
    gl.uniform3f(loc('origin'), town.u * 2 - 1, town.base, town.v * 2 - 1);
    gl.uniform1i(loc('dusk'), Number(night));
    // ATLAS adds its wind offset to noise UVs. Features travel toward -UV.
    gl.uniform3f(loc('breeze'), -Math.cos(0.42) * wind, -Math.sin(0.42) * wind, time);
    gl.uniform1f(loc('datum'), town.rise);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, town.light);
    gl.uniform1i(loc('lightMap'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, town.ink);
    gl.uniform1i(loc('streets'), 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.crowns);
    gl.uniform1i(loc('crowns'), 2);
    // ATLAS binds its seamless, mipmapped four-channel noise to unit 5.
    gl.uniform1i(loc('paper'), 5);
    gl.uniform3f(loc('eye'), Math.sin(c.yaw), 0, Math.cos(c.yaw));
    gl.uniform1i(loc('leaves'), 0);
    gl.uniform1i(loc('paving'), 1);
    town.streets.draw();
    gl.disable(gl.BLEND);
    gl.uniform1i(loc('paving'), 0);
    town.homes.draw();
    gl.uniform1i(loc('leaves'), 1);
    gl.uniform3f(
      loc('orientation'),
      Math.cos(c.yaw),
      -Math.sin(c.yaw),
      Math.max(0.05, 0.75 - Math.cos(c.pitch)),
    );
    gl.enable(gl.BLEND);
    town.trees.draw();
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
  clear() {
    for (const t of this.cache.values()) t.dispose();
    this.cache.clear();
    this.active = -1;
  }
  dispose() {
    this.clear();
    if (this.crowns) this.gl.deleteTexture(this.crowns);
    this.gl.deleteProgram(this.shader);
  }
}
