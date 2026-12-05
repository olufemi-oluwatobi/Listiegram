// The holo foil: a thin-film shader on one shared WebGL2 canvas. Every card (on screen or in an export)
// asks it for a frame at its own size and draws that frame as its background. No WebGL → a conic gradient.

const FRAG = `#version 300 es
precision highp float; uniform vec4 u; uniform float mode; in vec2 uv; out vec4 o;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),w=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),w.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),w.x),w.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int k=0;k<5;k++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
 vec2 p=vec2(uv.x*u.w,uv.y),m=vec2(u.y*u.w,u.z);
 float crease=fbm(p*vec2(3.,6.)+u.x*.03);
 float film=dot(p-m,normalize(vec2(.6,1.)))*1.6+crease*.9+u.x*.04;
 vec3 col;
 if(mode<.5){
   col=.55+.45*cos(6.2831*(film+vec3(0.,.33,.67)));
   col=mix(col,vec3(.86,.88,.95),.22);
 } else {
   float c=.5+.5*cos(6.2831*film*.8);
   c=pow(c,1.4);
   col=mix(vec3(.30,.31,.36),vec3(.98,.98,1.),c);
   col+=.06*cos(6.2831*(film*.5+vec3(0.,.33,.67)));
 }
 col*=.86+.14*(.5+.5*sin((p.x*.7+p.y)*240.+crease*12.));
 col+=exp(-pow(length(p-m)*2.2,2.))*.35;
 vec2 g=floor(p*260.); col+=step(.992,hash(g+floor(u.x*2.)))*hash(g*1.3)*.6;
 col*=.8+.2*fbm(p*14.);
 o=vec4(clamp(col,0.,1.),1.);
}`;
const VERT = `#version 300 es
out vec2 uv; void main(){vec2 p=vec2[3](vec2(-1,-3),vec2(-1,1),vec2(3,1))[gl_VertexID];uv=p*vec2(.5,-.5)+.5;gl_Position=vec4(p,0,1);}`;

type Draw = (w: number, h: number, t: number, mode: 0 | 1) => HTMLCanvasElement;
let draw: Draw | null | undefined;

function make(): Draw | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) return null;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const lu = gl.getUniformLocation(pr, 'u'), lm = gl.getUniformLocation(pr, 'mode');
    const fn: Draw = (w, h, t, mode) => {
      // the foil is soft; half the resolution is plenty and keeps exports fast
      const cw = Math.max(64, Math.round(w / 2)), ch = Math.max(64, Math.round(h / 2));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      gl.useProgram(pr);
      gl.uniform4f(lu, t, 0.32 + 0.18 * Math.sin(t * 0.35), 0.3 + 0.12 * Math.cos(t * 0.27), w / h);
      gl.uniform1f(lm, mode);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return canvas;
    };
    // make sure it really drew colour (a software or blocked context can draw black)
    const c = fn(128, 228, 1, 0);
    const px = new Uint8Array(4);
    gl.readPixels(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (px[0]! + px[1]! + px[2]! < 60) return null;
    return fn;
  } catch { return null; }
}

/** A foil frame at this size and time, or null when WebGL is not there (then use foilFallback). */
export function foilFrame(w: number, h: number, t: number, mode: 0 | 1): HTMLCanvasElement | null {
  if (draw === undefined) draw = make();
  return draw ? draw(w, h, t, mode) : null;
}

export function foilFallback(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, mode: 0 | 1) {
  const g = typeof ctx.createConicGradient === 'function' ? ctx.createConicGradient(3.5 + t * 0.05, w * 0.35, h * 0.4) : (ctx as CanvasRenderingContext2D).createLinearGradient(0, 0, w, h);
  const stops = mode === 0 ? ['#ff9ad5', '#ffd59a', '#c9ff9e', '#8fe9ff', '#b9a4ff', '#ff9ad5'] : ['#f7f7fa', '#9a9aa8', '#ececf2', '#6d6d7a', '#d9d9e2', '#f7f7fa'];
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
