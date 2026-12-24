// The sky behind the globe: stars, a faint Milky Way, a few distant galaxies and a shooting star now and then.
// It is part of the globe picture, so it shows up in saved pictures and videos too.
const RAD = Math.PI / 180, F = 1 / Math.tan(15 * RAD), N = 20;

// Runs once at the start: paints the Milky Way's soft glow into a picture. Alpha holds how thick the stars are.
export const BAND_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; const float PI=3.14159265;
float h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fb(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+7.1; a*=.5; } return s/.97; }
void main(){ float lon=v.x*PI+.7, lat=v.y*PI*.5; vec3 d=vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon));
  const float T=.62; vec3 pole=vec3(0.,cos(T),-sin(T)), e1=vec3(1.,0.,0.), e2=cross(pole,e1); // tipped, so it crosses the view on a slant
  float s=dot(d,pole)+(fb(d*2.6+3.)-.5)*.14; if(abs(s)>.6){ o=vec4(0.); return; }
  float a=atan(dot(d,e1),dot(d,e2))-.22, core=exp(-a*a/.22)*exp(-s*s/.008), band=exp(-s*s/.0055)*.85+exp(-s*s/.04)*.15;
  float cloud=smoothstep(.28,.78,fb(d*11.+1.7)), dust=smoothstep(.42,.60,fb(d*vec3(11.,17.,11.)+20.))*exp(-s*s/.0022), fine=fb(d*42.);
  float I=band*(.20+1.*cloud)*(.5+1.*fine)*(1.-.86*dust)+core*.32*(.4+.6*cloud)*(1.-.8*dust);
  vec3 c=mix(vec3(.52,.64,.95),vec3(.90,.86,.88),clamp(core*.9+cloud*.15,0.,1.))*I;
  o=vec4(sqrt(clamp(c*.55,0.,1.)),clamp(band*(.35+.9*cloud)*(1.-.8*dust)+core*.5,0.,1.)); }`;

// goes inside the globe's own shader
export const SKY = `
uniform sampler2D sky; uniform vec4 ga[${N}], gb[${N}], met; uniform vec4 metc; uniform int gn;
float h1(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 layer(vec3 d,float s,float rare,float seed,float rad){ vec3 q=d*s,i=floor(q),g=fract(q)-.5; float h=h1(i+seed); if(h<rare) return vec3(0.);
  float r=length(g-(vec3(h1(i+1.),h1(i+2.),h1(i+3.))-.5)*.5), b=(h-rare)/(1.-rare), t=h1(i+5.); vec3 c=t<.72?mix(vec3(.66,.77,1.),vec3(.95,.96,1.),t/.72):mix(vec3(1.,.93,.80),vec3(1.,.72,.48),(t-.72)/.28);
  return c*((1.-smoothstep(0.,rad,r))*(.22+.78*b*b)); }
vec3 space(vec3 d,vec2 p,float asp,float css){
  vec4 w=textureLod(sky,vec2(atan(d.x,d.z)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5),0.); float k=w.a;
  vec3 c=w.rgb*w.rgb*.36;
  c+=layer(d,52.,.975,3.,.11)*1.7+layer(d,95.,.962,0.,.16)*1.25+layer(d,170.,mix(.960,.87,k),7.,.22)*.85+layer(d,250.,mix(.955,.72,k),11.,.30)*.55;
  for(int i=0;i<${N};i++){ if(i>=gn) break; float m=dot(d,ga[i].xyz), z=ga[i].w; if(m<1.-z*z*8.) continue; // a small spiral or a smudge
    vec3 T=normalize(cross(ga[i].xyz,vec3(0.,1.,0.))), B=cross(T,ga[i].xyz); vec2 u=vec2(dot(d,T),dot(d,B))/z; float a=gb[i].x; u=mat2(cos(a),-sin(a),sin(a),cos(a))*u; u.y/=gb[i].y;
    float r=length(u), arm=.5+.5*cos(2.*atan(u.y,u.x)-6.*log(r+.12)), e=exp(-r*1.9)*(1.-smoothstep(2.2,3.6,r)); 
    c+=(vec3(1.,.86,.68)*exp(-r*r*9.)*.62+mix(vec3(1.,.84,.68)*.30,mix(vec3(1.,.88,.76),vec3(.55,.70,1.),smoothstep(.2,1.1,r))*(.10+.62*arm*arm),gb[i].z)*e)*gb[i].w; }
  if(metc.w>0.){ vec2 a=met.xy, e=met.zw-a, q=p-a; float t=clamp(dot(q,e)/max(dot(e,e),1e-6),0.,1.), r=length(q-e*t)/css, wd=mix(metc.x,.35,t); // a shooting star: bright head, thinning tail
    float f=(1.-t)*(1.-t); c+=(mix(vec3(1.),vec3(.62,.80,1.),min(1.,t*2.5))*exp(-r*r/(wd*wd))*f+vec3(.45,metc.y,1.)*exp(-length(q)/css*.28)*.20)*metc.w; }
  return c; }`;

const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function setGalaxies(gl, u, [a, b], D, asp) { // only the ones that could be in view
  const wide = Math.cos(Math.min(3, Math.atan(Math.hypot(asp, 1) * 1.2 / F) + .2)), A = [], B = []; for (let i = 0; i < N; i++) if (-(a[i * 4] * D[0] + a[i * 4 + 1] * D[1] + a[i * 4 + 2] * D[2]) > wide) { A.push(...a.subarray(i * 4, i * 4 + 4)); B.push(...b.subarray(i * 4, i * 4 + 4)); }
  gl.uniform1i(u.gn, A.length / 4); if (A.length) { gl.uniform4fv(u['ga[0]'], A); gl.uniform4fv(u['gb[0]'], B); }
}
export function galaxies() { // spread around the part of the sky the camera points at. The same ones every time
  const r = seeded(4021), a = [], b = [];
  for (let i = 0; i < N; i++) { const lon = i * 137.5 + r() * 26, lat = (r() * 2 - 1) * 40, z = (.42 + r() * r() * .75) * RAD, c = Math.cos(lat * RAD); a.push(c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD), z); const spiral = r() < .68; b.push(r() * 6.28, spiral ? .28 + r() * .6 : .2 + r() * .55, spiral ? 1 : 0, .55 + r() * .4); }
  return [new Float32Array(a), new Float32Array(b)];
}

const calm = matchMedia('(prefers-reduced-motion: reduce)'), wait = () => 5000 + Math.random() * 10000;
export class Meteors { // one every 5 to 15 seconds, only in the open space around the globe
  constructor() { this.next = 0; this.m = null; }
  due(now, g) { // true while one is crossing, so the globe keeps drawing
    if (!this.next) this.next = now + 6000; if (this.m) { if (now < this.m.t0 + this.m.ms + 60) return true; this.m = null; this.next = now + wait(); return true; }
    if (now < this.next) return false; this.m = calm.matches || g.fix?.still ? null : this.plan(now, g); if (!this.m) this.next = now + 2500; return !!this.m;
  }
  plan(now, g) {
    const asp = g.w / g.h, q = F / Math.sqrt(g.dist * g.dist - 1) + .03, cx = g.ox * asp, cy = g.oy, x1 = asp * (1 + 2 * Math.min(0, g.tox)), y0 = -1 + 2 * Math.max(0, g.fix ? 0 : g.toy), R = Math.random; // keeps clear of an open panel
    for (let i = 0; i < 60; i++) {
      const x = -asp + R() * (x1 + asp), y = y0 + R() * (1.05 - y0), a = (R() < .5 ? 1 : -1) * (20 + R() * 50) * RAD, L = .28 + R() * .42, dx = Math.sin(a) * L * 1.25, dy = -Math.cos(a) * L; let ok = true;
      for (let k = 0; k <= 4 && ok; k++) { const u = x + dx * k / 4, v = y + dy * k / 4; if (Math.hypot(u - cx, v - cy) < q || (k > 1 && (Math.abs(u) > asp || u > x1 || v < y0))) ok = false; }
      if (ok) { const big = R() < .16; return { t0: now, ms: 650 + L * 900 * (.8 + R() * .5), x, y, dx, dy, w: big ? 2.1 : 1.1 + R() * .5, green: big ? .95 : .72, k: big ? 1 : .55 + R() * .35 }; }
    } return null;
  }
  set(gl, u, now, g) {
    const m = this.m, t = m && !g.fix?.still ? (now - m.t0) / m.ms : 2; if (t < 0 || t > 1) return gl.uniform4f(u.metc, 1, 1, 1, 0);
    const e = t * (1.6 - .6 * t), b = Math.max(0, e - .62), f = Math.min(1, t * 6) * Math.min(1, (1 - t) * 2.6); gl.uniform4f(u.met, m.x + m.dx * e, m.y + m.dy * e, m.x + m.dx * b, m.y + m.dy * b); gl.uniform4f(u.metc, m.w, m.green, 1, m.k * f);
  }
}
