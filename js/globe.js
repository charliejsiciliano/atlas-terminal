// Globe renderer. Plain WebGL2 for the sphere, borders, arcs and dots,
// plus a 2D canvas on top for labels, circles and pins.
import { BAND_FS, Meteors, SKY, galaxies, setGalaxies } from './sky.js';
const RAD = Math.PI / 180, F = 1 / Math.tan(15 * RAD);
export const MIN_ALT = 0.06, MAX_ALT = 9;

export function xyz(lon, lat, r = 1) {
  const a = lon * RAD, b = lat * RAD, c = Math.cos(b);
  return [r * c * Math.sin(a), r * Math.sin(b), r * c * Math.cos(a)];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const wrap = l => ((l + 540) % 360 + 360) % 360 - 180;

const GLOBE_VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }`;

const GLOBE_FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform vec3 R,U,D,sun; uniform vec2 off; uniform float dist,asp,f,theme,surfMix,fillOn,alt,px,glowK,borders,dayNight,lights,css;
uniform sampler2D day,night,ids,glow,surf,lut;
uniform float hover,sel;
const float PI=3.14159265, RD=PI/180.;
${SKY}
// a country in several groups wears all their colors as stripes: row 0 of the color table is its color, rows 1 to 7 the extra ones
float ST=0.,SW=1.;
vec4 ink(int id){ vec4 c=texelFetch(lut,ivec2(id,0),0); int n=1; for(;n<8;n++) if(texelFetch(lut,ivec2(id,n),0).a<=0.) break; if(n==1) return c;
  float f=ST-floor(ST/float(n))*float(n); int i=min(int(f),n-1); return mix(texelFetch(lut,ivec2(id,i),0),texelFetch(lut,ivec2(id,(i+1)%n),0),smoothstep(1.-SW,1.,f-float(i))); }
vec4 fillAt(ivec2 t){ ivec2 s=textureSize(ids,0); t.x=(t.x+s.x)%s.x; t.y=clamp(t.y,0,s.y-1); int id=int(texelFetch(ids,t,0).r*255.+.5); vec4 c=ink(id);
  if(id>0){ if(abs(float(id)-hover)<.5) c=vec4(mix(c.rgb,vec3(1.),c.a>.0?.22:1.),max(c.a,.17)); else if(abs(float(id)-sel)<.5) c=vec4(mix(c.rgb,vec3(1.),c.a>.0?.14:1.),max(c.a,.10)); }
  return vec4(c.rgb*c.a,c.a); }
vec4 tint(int id){ vec4 c=ink(id); if(id>0){ if(abs(float(id)-hover)<.5) c=vec4(mix(c.rgb,vec3(1.),c.a>.0?.22:1.),max(c.a,.17)); else if(abs(float(id)-sel)<.5) c=vec4(mix(c.rgb,vec3(1.),c.a>.0?.14:1.),max(c.a,.10)); } return vec4(c.rgb*c.a,c.a); }
// up close, each pixel takes the country with the most weight around it, which turns square map pixels into smooth coastlines
vec4 crisp(ivec2 t, vec2 f, float k){ ivec2 z=textureSize(ids,0); vec2 g=1.-f; vec4 X=vec4(g.x*g.x*g.x,4.-6.*f.x*f.x+3.*f.x*f.x*f.x,4.-6.*g.x*g.x+3.*g.x*g.x*g.x,f.x*f.x*f.x)/6., Y=vec4(g.y*g.y*g.y,4.-6.*f.y*f.y+3.*f.y*f.y*f.y,4.-6.*g.y*g.y+3.*g.y*g.y*g.y,f.y*f.y*f.y)/6.;
  int I[5]=int[5](-1,-1,-1,-1,-1); float w[5]=float[5](0.,0.,0.,0.,0.);
  for(int j=0;j<4;j++) for(int i=0;i<4;i++){ ivec2 q=t+ivec2(i-1,j-1); q.x=(q.x+z.x)%z.x; q.y=clamp(q.y,0,z.y-1); int id=int(texelFetch(ids,q,0).r*255.+.5); float u=X[i]*Y[j]; for(int n=0;n<5;n++){ if(I[n]==id||I[n]<0){ I[n]=id; w[n]+=u; break; } } }
  int a=0,b=-1; for(int n=1;n<5;n++) if(w[n]>w[a]) a=n; for(int n=0;n<5;n++) if(n!=a&&I[n]>=0&&(b<0||w[n]>w[b])) b=n;
  vec4 A=tint(I[a]); if(b<0) return A; return mix(tint(I[b]),A,.5+.5*clamp((w[a]-w[b])/k,0.,1.)); }
// smooth (B-spline) lookup so city lights stay soft up close
float soft(sampler2D t, vec2 uv){ vec2 s=vec2(textureSize(t,0)), p=uv*s-.5, f=fract(p); p=p-f+.5; vec2 f2=f*f,f3=f2*f, w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3, g0=w0+w1, g1=w2+w3, h0=w1/g0-1., h1=w3/g1+1.;
  return g0.y*(g0.x*textureLod(t,(p+vec2(h0.x,h0.y))/s,0.).r+g1.x*textureLod(t,(p+vec2(h1.x,h0.y))/s,0.).r)+g1.y*(g0.x*textureLod(t,(p+vec2(h0.x,h1.y))/s,0.).r+g1.x*textureLod(t,(p+vec2(h1.x,h1.y))/s,0.).r); }
void main(){
  vec3 C=D*dist; vec2 q=v-off; vec3 rd=normalize(R*q.x*asp/f+U*q.y/f-D);
  float b=dot(C,rd), c=dot(C,C)-1., disc=b*b-c;
  float imp=sqrt(max(dot(C,C)-b*b,0.));
  vec3 atm=mix(vec3(.30,.58,1.),vec3(1.,.56,.12),theme);
  if(disc<0.){
    vec3 cp=normalize(C-rd*b); float s=dot(cp,sun); float lit=mix(.30,1.,smoothstep(-.35,.35,s)); lit=mix(.30,lit,dayNight*(1.-theme));
    float g=exp(-(imp-1.)*26.)*.62+exp(-(imp-1.)*7.)*.13;
    vec3 st=space(rd,vec2(v.x*asp,v.y),asp,css*px*f/alt)*(1.-exp(-(imp-1.)*30.)*.8); st=mix(st,dot(st,vec3(.3,.5,.2))*vec3(1.,.70,.36)*.8,theme);
    vec3 col=st+atm*g*lit*mix(1.,.40,theme)+(h1(vec3(gl_FragCoord.xy,1.))-.5)/255.;
    o=vec4(col,1.); return; }
  vec3 P=C+rd*(-b-sqrt(disc)); vec3 N=normalize(P);
  float lon=atan(N.x,N.z), lat=asin(clamp(N.y,-1.,1.));
  vec2 uv=vec2(lon/(2.*PI)+.5,.5-lat/PI);
  float n2=max(N.x*N.x+N.z*N.z,1e-6), cn=sqrt(n2); vec3 nx=dFdx(N), ny=dFdy(N); vec2 dx=vec2((N.z*nx.x-N.x*nx.z)/n2/(2.*PI),-nx.y/cn/PI), dy=vec2((N.z*ny.x-N.x*ny.z)/n2/(2.*PI),-ny.y/cn/PI);
  float s=dot(N,sun);
  ivec2 sz=textureSize(ids,0); vec2 tp=uv*vec2(sz)-.5; ivec2 t=ivec2(floor(tp)); vec2 fr=fract(tp);
  fr=clamp((fr-.5)*max(1.,min(4.,1./(px*float(sz.y)/PI)))+.5,0.,1.);
  float wd=exp2(floor(log2(px/RD*css*11.)+.5)); ST=(lon*.7+lat)/RD/wd; SW=min(1.,(abs(dx.x*252.-dx.y*180.)+abs(dy.x*252.-dy.y*180.))/wd*1.2);
  float mag=PI/float(sz.y)/max(px,1e-9); vec4 fl=mag>1.3?crisp(t,fract(tp),min(1.,1.7/mag)):mix(mix(fillAt(t),fillAt(t+ivec2(1,0)),fr.x),mix(fillAt(t+ivec2(0,1)),fillAt(t+ivec2(1,1)),fr.x),fr.y);
  float land=texelFetch(ids,ivec2((t.x+sz.x)%sz.x,clamp(t.y,0,sz.y-1)),0).r>0.?1.:0.;
  float g=textureGrad(glow,uv,dx,dy).r; float mu=max(dot(N,-rd),0.);
  vec3 col;
  if(theme<.5){
    vec3 da=textureGrad(day,uv,dx,dy).rgb; float ni=textureGrad(night,uv,dx,dy).r;
    float wide=textureLod(night,uv,4.).r;
    float dm=mix(1.,smoothstep(-.14,.16,s),dayNight);
    vec3 lit=da*mix(1.05,.30+.95*pow(max(s,0.),.7),dayNight);
    vec3 rf=reflect(-sun,N); lit+=(1.-land)*vec3(1.,.93,.8)*pow(max(dot(rf,-rd),0.),38.)*.22*dayNight;
    lit+=vec3(.55,.22,.05)*exp(-pow((s-.02)*14.,2.))*.16*dayNight;
    float cl=(1.-smoothstep(.18,1.4,alt)); if(cl>.02){ float so=soft(night,uv); ni=mix(ni,so*so*(3.-2.*so)*.35+so*.55,cl); } float up=(1.-smoothstep(.85,1.7,alt)), li=lights*(1.-up); ni*=li; vec3 dark=da*mix(vec3(.045,.066,.115)*mix(1.,3.2,cl),vec3(.34,.40,.52),up)+vec3(.0035,.006,.013);
    dark+=vec3(1.,.74,.42)*ni*mix(1.75,.95,cl)+vec3(1.,.55,.22)*wide*mix(.55,.12,cl)*(1.-up);
    col=mix(dark,lit,dm);
  } else {
    col=mix(vec3(.004),vec3(.030,.028,.025),land);
    vec2 gr=abs(fract(vec2(lon,lat)/PI*12.-.5)-.5)/max(fwidth(vec2(sin(lon),lat)/PI*12.)*vec2(1.,1.),1e-5);
    float gl=1.-min(min(gr.x,gr.y),1.); if(abs(lat)>1.4) gl=0.; col+=vec3(1.,.56,.12)*gl*.055;
  }
  if(surfMix>0.){ vec3 su=textureGrad(surf,uv,dx,dy).rgb; col=mix(col,su*(.82+.18*mu),surfMix*mix(1.,.9,theme)); }
  if(fillOn>0.) col*=mix(mix(.38,.62,surfMix),1.,land*.0);
  col=col*(1.-fl.a)+fl.rgb*(.80+.24*mu);
  float gk=glowK*borders; vec3 bc=mix(vec3(.42,.72,1.),vec3(1.,.60,.14),theme);
  col+=bc*g*gk*mix(1.,mix(1.,.0,land),min(max(fillOn,surfMix),1.));
  col+=atm*pow(1.-mu,3.2)*mix(.62,.20,theme)*mix(1.,mix(.35,1.,smoothstep(-.3,.3,s)),dayNight*(1.-theme));
  float edge=smoothstep(0.,1.,(1.-imp)/max(fwidth(imp),1e-6)); 
  o=vec4(mix(atm*.6,col,edge),1.);
}`;

const PROJ = `
uniform vec3 R,U,D; uniform vec2 off,view; uniform float dist,asp,f;
vec4 proj(vec3 P){ float w=dist-dot(P,D); return vec4(f/asp*dot(P,R)+off.x*w, f*dot(P,U)+off.y*w, 0., w); }
float vis(vec3 P){ vec3 C=D*dist, d=P-C; float L=length(d); d/=L; float b=-dot(C,d); if(b>L-1e-4) return 1.; float m=dot(C,C)-b*b; return m<.99985?0.:1.; }`;

const LINE_VS = `#version 300 es
precision highp float;
in vec2 q; in vec3 a; in vec3 b; in vec2 tt; in vec2 iv; out float t; out float e; out float k; out float al; out float ax; flat out float len;
uniform float width,year,cap;${PROJ}
void main(){ vec4 A=proj(a), B=proj(b); if(A.w<.02||B.w<.02){ gl_Position=vec4(2.,2.,2.,1.); return; } vec2 sa=A.xy/A.w*view, sb=B.xy/B.w*view; vec2 d=sb-sa; float L=length(d); d=L>1e-4?d/L:vec2(1.,0.); vec2 n=vec2(-d.y,d.x);
  vec4 P=q.x<.5?A:B; float x=(q.x*2.-1.)*cap*(width+1.); vec2 s=(q.x<.5?sa:sb)+n*q.y*(width+1.)+d*x; ax=q.x*L+x; len=L; t=mix(tt.x,tt.y,q.x); e=q.y*(width+1.); k=vis(q.x<.5?a:b); al=1.; if(year>0.){ if(year<iv.x||year>=iv.y+1.){ gl_Position=vec4(2.,2.,2.,1.); al=0.; return; } al=1.+1.6*exp(-(year-iv.x)*.45); } gl_Position=vec4(s/view*P.w,0.,P.w); }`;
const LINE_FS = `#version 300 es
precision highp float; in float t,e,k,al,ax; flat in float len; out vec4 o; uniform vec4 color; uniform float width,flow,time,cap;
void main(){ if(k<.5) discard; float r=cap>0.?length(vec2(max(max(-ax,ax-len),0.),e)):abs(e); float a=clamp(width*.5+.5-r*.5,0.,1.); vec3 c=color.rgb; if(flow>0.){ float p=fract(t*flow-time); float h=smoothstep(.55,1.,p); a*=.28+.95*h; c=mix(c,vec3(1.),h*.45);} c=mix(c,vec3(1.),clamp((al-1.)*.55,0.,.8)); a=min(a*al,1.); o=vec4(c*a*color.a,a*color.a); }`;

const PT_VS = `#version 300 es
precision highp float; in vec3 a; in vec4 c; in float s; out vec4 vc; uniform float scale,rim;${PROJ}
void main(){ vec4 P=proj(a); gl_Position=P; vc=c; gl_PointSize=(s+rim*2.6)*scale; if(vis(a)<.5) gl_Position=vec4(2.,2.,2.,1.); }`;
const PT_FS = `#version 300 es
precision highp float; in vec4 vc; out vec4 o; uniform float rim; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=(1.-smoothstep(.76,1.,r))*mix(vc.a,1.,rim*.6); vec3 c=mix(vc.rgb,vec3(.01,.03,.06),rim*smoothstep(.5,.64,r)); o=vec4(c*a,a); }`;

export class Globe {
  constructor(glCanvas, overlay) {
    this.cv = glCanvas; this.ov = overlay; this.c2 = overlay.getContext('2d');
    const gl = this.gl = glCanvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.lon = -40; this.lat = 22; this.alt = 3.4; this.ox = 0; this.oy = 0; this.tox = 0; this.toy = 0;
    this.vx = 0; this.vy = 0; this.spin = true; this.tween = null; this.dirty = true;
    this.theme = 0; this.lights = 1; this.borders = 1; this.dayNight = 1; this.surf = null; this.surfMix = 0; this.fillOn = 0; this.hover = 0; this.sel = 0;
    this.lines = new Map(); this.points = new Map(); this.painters = []; this.pulse = false; this.lastTouch = 0; this.quality = 1;
    this.on = {}; this.time = 0; this.lock = /[?&]hq/.test(location.search);
    this.pg = this.prog(GLOBE_VS, GLOBE_FS); this.pl = this.prog(LINE_VS, LINE_FS); this.pp = this.prog(PT_VS, PT_FS);
    this.meteors = new Meteors(); this.gx = galaxies(); this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.lq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.lq); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.vq = gl.createVertexArray(); gl.bindVertexArray(this.vq); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); const l = gl.getAttribLocation(this.pg.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const blank = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); return t; };
    this.tex = { day: blank(), night: blank(), ids: blank(), glow: blank(), surf: blank(), lut: gl.createTexture() };
    this.tex.sky = this.band(); this.lut = new Uint8Array(256 * 4 * 8); this.setLut();
    this.resize(); this.bind(); this.setSun();
    new ResizeObserver(() => this.resize()).observe(glCanvas);
    const loop = t => { this.frame(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  band() { // paints the Milky Way once, to look up from then on
    const gl = this.gl, w = 2048, h = 1024, t = gl.createTexture(), f = gl.createFramebuffer(), p = this.prog(GLOBE_VS, BAND_FS); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(p.p); const a = gl.getAttribLocation(p.p, 'p'), v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteVertexArray(v); gl.deleteProgram(p.p); return t;
  }
  // The country map holds a country number in every pixel, so it has to arrive exact. iPhones dither decoded
  // images, which turned some pixels into the next country on the list. So it ships as plain bytes, not a picture.
  async loadIds(url) {
    if (!('DecompressionStream' in window)) return this.loadTex('ids', 'tex/ids.png', { gray: 1, nearest: 1 });
    const r = await fetch(url); if (!r.ok) throw Error(url); const px = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const gl = this.gl, t = gl.createTexture(), h = Math.sqrt(px.length / 2); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, h * 2, h, 0, gl.RED, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const old = this.tex.ids; this.tex.ids = t; if (old) gl.deleteTexture(old); this.dirty = true; return true;
  }
  async loadTex(slot, url, opt = {}) {
    const gl = this.gl, blob = await (await fetch(url)).blob();
    const im = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (im.width > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return false;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (opt.gray) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, im);
    if (opt.nearest) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
    else { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const ax = gl.getExtension('EXT_texture_filter_anisotropic'); if (ax) gl.texParameterf(gl.TEXTURE_2D, ax.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    im.close?.(); const old = this.tex[slot]; this.tex[slot] = t; if (old) gl.deleteTexture(old); this.dirty = true; return true;
  }
  setLut() { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.lut); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); this.dirty = true; }
  setSun(d = new Date()) { // position of the sun right now
    const n = (d - Date.UTC(2000, 0, 1, 12)) / 864e5, g = (357.529 + .98560028 * n) * RAD, L = 280.459 + .98564736 * n, lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, ep = 23.437 * RAD;
    const dec = Math.asin(Math.sin(ep) * Math.sin(lam)) / RAD, ra = Math.atan2(Math.cos(ep) * Math.sin(lam), Math.cos(lam)) / RAD, gmst = (18.697374558 + 24.06570982441908 * n) % 24;
    this.sunLL = [wrap(ra - gmst * 15), dec]; this.sun = xyz(...this.sunLL); this.dirty = true;
  }
  resize() {
    const X = this.fix, r = X ? { width: X.w, height: X.h } : this.cv.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); // fix: a set size, while a picture or video is being made
    const dpr = X ? X.dpr : Math.min(devicePixelRatio || 1, 2); this.dpr = dpr;
    const q = X ? 1 : this.quality; this.cv.width = Math.round(this.w * dpr * q); this.cv.height = Math.round(this.h * dpr * q);
    this.ov.width = Math.round(this.w * dpr); this.ov.height = Math.round(this.h * dpr); this.dirty = true;
  }
  basis() {
    const a = this.lon * RAD, b = this.lat * RAD; this.D = xyz(this.lon, this.lat); this.R = [Math.cos(a), 0, -Math.sin(a)];
    this.U = [-Math.sin(b) * Math.sin(a), Math.cos(b), -Math.sin(b) * Math.cos(a)]; this.dist = 1 + this.alt;
  }
  size(fix) { this.fix = fix || null; this.ox = this.oy = this.tox = this.toy = 0; this.resize(); this.basis(); } // null goes back to filling the window
  shot() { this.basis(); this.draw(); this.paint(); } // draw now, so the canvas can be copied right after
  get rim2d() { return [(this.ox + 1) / 2 * this.w, (1 - this.oy) / 2 * this.h, F * this.h / 2 / Math.sqrt(this.dist * this.dist - 1)]; } // the globe's outline on screen
  // degrees of latitude per screen pixel at the center, inverted
  get ppd() { return this.h / 2 * F / this.alt * RAD; }
  homeAlt() { const m = Math.min(this.w * .94, this.h * .80) / 2, k = F * this.h / 2 / m; return Math.sqrt(k * k + 1) - 1; }
  project(P) { const w = this.dist - dot(P, this.D); return [((F * this.h / this.w * dot(P, this.R) / w + this.ox) + 1) / 2 * this.w, (1 - (F * dot(P, this.U) / w + this.oy)) / 2 * this.h, w]; }
  seen(P) { const r2 = dot(P, P); if (r2 < 1.0005) return dot(P, this.D) > 1 / this.dist + .004; const C = this.D.map(v => v * this.dist), d = P.map((v, i) => v - C[i]), L = Math.sqrt(dot(d, d)), b = -dot(C, d) / L; return b > L || dot(C, C) - b * b > .9998; }
  unproject(x, y) {
    const qx = x / this.w * 2 - 1 - this.ox, qy = 1 - y / this.h * 2 - this.oy, a = this.w / this.h;
    let d = [0, 1, 2].map(i => this.R[i] * qx * a / F + this.U[i] * qy / F - this.D[i]); const L = Math.sqrt(dot(d, d)); d = d.map(v => v / L);
    const C = this.D.map(v => v * this.dist), b = dot(C, d), disc = b * b - (dot(C, C) - 1); if (disc < 0) return null;
    const t = -b - Math.sqrt(disc), P = C.map((v, i) => v + d[i] * t); return [Math.atan2(P[0], P[2]) / RAD, Math.asin(Math.max(-1, Math.min(1, P[1]))) / RAD];
  }
  flyTo(lon, lat, alt = this.alt, ms = 1300) {
    this.spin = false; this.vx = this.vy = 0; const s = [this.lon, this.lat, this.alt], dl = wrap(lon - this.lon), far = Math.min(1, Math.hypot(dl, lat - this.lat) / 90), hop = Math.max(s[2], alt) < 1.4 ? far * 1.1 : 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1;
    this.tween = { t0: performance.now(), ms, f: e => { this.lon = wrap(s[0] + dl * e); this.lat = s[1] + (lat - s[1]) * e; this.alt = Math.exp(Math.log(s[2]) * (1 - e) + Math.log(alt) * e) + hop * Math.sin(Math.PI * e); } };
  }
  setOffset(px, py) { this.tox = px / this.w * 2; this.toy = py / this.h * 2; this.dirty = true; }
  addLines(id, segs, o = {}) { // o.spans: [from,to] years per line, shown when o.year() is inside // segs: arrays of [lon,lat,r?] or flat [lon,lat,lon,lat]
    const gl = this.gl, out = [], span = []; let si = -1;
    for (const s of segs) { si++;
      const pts = []; if (typeof s[0] === 'number') for (let i = 0; i < s.length; i += 2) pts.push(xyz(s[i], s[i + 1], o.r || 1)); else for (const p of s) pts.push(p.length === 3 && o.raw ? p : xyz(p[0], p[1], p[2] || o.r || 1));
      if (o.spans) for (let i = 0; i < pts.length - 1; i++) span.push(...o.spans[si]); const n = pts.length - 1, ph = o.phase ? Math.random() : 0; for (let i = 0; i < n; i++) { if (o.dash && i % 2) continue; out.push(...pts[i], ...pts[i + 1], i / n + ph, (i + 1) / n + ph); }
    }
    this.removeLines(id); const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lq); let l = gl.getAttribLocation(this.pl.p, 'q'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    for (const [n, c, off] of [['a', 3, 0], ['b', 3, 12], ['tt', 2, 24]]) { l = gl.getAttribLocation(this.pl.p, n); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(l, 1); }
    let sb = null; if (o.spans) { sb = gl.createBuffer(); l = gl.getAttribLocation(this.pl.p, 'iv'); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(span), gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null); this.lines.set(id, { sb, year: o.year, vao, buf, n: out.length / 8, color: o.color || [1, 1, 1, 1], width: o.width || 1, flow: o.flow || 0, z: o.z || 0, show: true }); this.dirty = true;
  }
  removeLines(id) { const l = this.lines.get(id); if (l) { this.gl.deleteBuffer(l.buf); if (l.sb) this.gl.deleteBuffer(l.sb); this.gl.deleteVertexArray(l.vao); this.lines.delete(id); this.dirty = true; } }
  addPoints(id, arr) { // [lon,lat,[r,g,b,a],size]
    const gl = this.gl, d = new Float32Array(arr.length * 8); arr.forEach((p, i) => { d.set(xyz(p[0], p[1], 1.0003), i * 8); d.set(p[2], i * 8 + 3); d[i * 8 + 7] = p[3]; });
    this.removePoints(id); const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (const [n, c, off] of [['a', 3, 0], ['c', 4, 12], ['s', 1, 28]]) { const l = gl.getAttribLocation(this.pp.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, off); }
    gl.bindVertexArray(null); this.points.set(id, { vao, buf, n: arr.length }); this.dirty = true;
  }
  removePoints(id) { const l = this.points.get(id); if (l) { this.gl.deleteBuffer(l.buf); this.gl.deleteVertexArray(l.vao); this.points.delete(id); this.dirty = true; } }
  cam(u) { const gl = this.gl; gl.uniform3fv(u.R, this.R); gl.uniform3fv(u.U, this.U); gl.uniform3fv(u.D, this.D); gl.uniform2f(u.off, this.ox, this.oy); gl.uniform1f(u.dist, this.dist); gl.uniform1f(u.asp, this.w / this.h); gl.uniform1f(u.f, F); if (u.view) gl.uniform2f(u.view, this.cv.width / 2, this.cv.height / 2); }
  frame(now) {
    if (this.gone) return;
    const dt = Math.min(60, now - (this.pt || now)); this.pt = now; let moving = false;
    if (this.tween) { const T = this.tween; let e = (now - T.t0) / T.ms; if (e >= 1) { e = 1; this.tween = null; } T.f(e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2); moving = true; }
    else if (this.spin && !this.drag) { this.lon = wrap(this.lon + dt * .0028); moving = true; }
    else if (!this.drag && (Math.abs(this.vx) + Math.abs(this.vy) > .0004)) { this.lon = wrap(this.lon + this.vx * dt); this.lat = Math.max(-88, Math.min(88, this.lat + this.vy * dt)); const k = Math.pow(.9955, dt); this.vx *= k; this.vy *= k; moving = true; }
    for (const [a, b] of [['ox', 'tox'], ['oy', 'toy']]) { const d = this[b] - this[a]; if (Math.abs(d) > .0004) { this[a] += d * Math.min(1, dt * .009); moving = true; } }
    if (this.meteors.due(now, this)) this.dirty = true; let flow = false; for (const l of this.lines.values()) if (l.flow && l.show) flow = true;
    if (!moving && !this.dirty && !flow && !this.pulse && !this.drag) return;
    if (!moving && !this.dirty && !this.drag && now - (this.pf || 0) < 30) return; this.pf = now;
    if (moving) { this.on.move?.(); const c = this.cost = (this.cost ?? 16) * .92 + dt * .08; if (c > 42 && !this.lock && !this.fix && this.quality > .55 && now > 6000) { this.quality -= .15; this.cost = 16; this.resize(); } }
    this.dirty = false; this.time = now / 1000; this.basis(); this.draw(); this.paint();
  }
  draw() {
    const gl = this.gl, { u } = this.pg; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.disable(gl.BLEND); gl.useProgram(this.pg.p); this.cam(u);
    gl.uniform3fv(u.sun, this.sun); gl.uniform1f(u.theme, this.theme); gl.uniform1f(u.lights, this.lights); gl.uniform1f(u.surfMix, this.surfMix); gl.uniform1f(u.fillOn, this.fillOn); gl.uniform1f(u.borders, this.borders); gl.uniform1f(u.dayNight, this.dayNight);
    gl.uniform1f(u.alt, this.alt); gl.uniform1f(u.css, this.dpr * (this.fix ? 1 : this.quality)); gl.uniform1f(u.px, this.alt * 2 / F / this.cv.height); gl.uniform1f(u.glowK, (this.theme ? .55 : .34) * Math.max(.10, Math.min(1, (this.alt - .1) / 1.6)));
    gl.uniform1f(u.hover, this.hover); gl.uniform1f(u.sel, this.sel);
    this.meteors.set(gl, u, performance.now(), this); setGalaxies(gl, u, this.gx, this.D, this.w / this.h);
    ['day', 'night', 'ids', 'glow', 'surf', 'lut', 'sky'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]); gl.uniform1i(u[k], i); });
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(this.vq); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.pl.p); this.cam(this.pl.u); const s = this.dpr * (this.fix ? 1 : this.quality);
    for (const l of [...this.lines.values()].sort((a, b) => a.z - b.z)) { if (!l.show || !l.n) continue; const c = typeof l.color === 'function' ? l.color(this) : l.color; if (c[3] <= 0) continue; gl.uniform4fv(this.pl.u.color, c); gl.uniform1f(this.pl.u.width, (typeof l.width === 'function' ? l.width(this) : l.width) * s); gl.uniform1f(this.pl.u.flow, l.flow); gl.uniform1f(this.pl.u.cap, !l.flow && c[3] > .7 ? 1 : 0); gl.uniform1f(this.pl.u.year, l.year ? l.year() : 0); gl.uniform1f(this.pl.u.time, (this.time * .45) % 1); gl.bindVertexArray(l.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (this.points.size) { gl.useProgram(this.pp.p); this.cam(this.pp.u); gl.uniform1f(this.pp.u.scale, s * Math.max(.75, Math.min(2.1, Math.pow(this.ppd / 8, .32)))); gl.uniform1f(this.pp.u.rim, this.rim || 0); for (const p of this.points.values()) { gl.bindVertexArray(p.vao); gl.drawArrays(gl.POINTS, 0, p.n); } }
    gl.bindVertexArray(null);
  }
  paint() { const c = this.c2; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h); for (const p of this.painters) p(c, this); }
  touch() { this.spin = false; this.tween = null; this.lastTouch = performance.now(); }
  zoomAt(x, y, k) {
    this.basis(); const a = this.unproject(x, y); this.alt = Math.max(MIN_ALT, Math.min(MAX_ALT, this.alt * k)); this.basis(); const b = a && this.unproject(x, y);
    if (b && this.alt < 2.6) { const g = Math.min(1, (2.6 - this.alt) / .8); this.lon = wrap(this.lon + wrap(a[0] - b[0]) * g); this.lat = Math.max(-88, Math.min(88, this.lat + (a[1] - b[1]) * g)); } this.dirty = true; this.on.move?.();
  }
  bind() {
    const el = this.ov, ps = new Map(); let moved = 0, last = null, pinch = 0;
    const pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pan = (dx, dy) => { const k = 1 / Math.min(this.ppd, this.ppd * this.alt / (this.alt + .0)); const cap = 1 / Math.max(this.ppd, 1.2); const d = Math.min(k, cap); this.lon = wrap(this.lon - dx * d / Math.max(.25, Math.cos(this.lat * RAD))); this.lat = Math.max(-88, Math.min(88, this.lat + dy * d)); return d; };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ps.set(e.pointerId, pos(e)); this.touch(); this.vx = this.vy = 0; this.drag = true; if (ps.size === 1) { moved = 0; last = [...pos(e), performance.now()]; } else { moved = 99; const [a, b] = [...ps.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    el.addEventListener('pointermove', e => {
      const p = pos(e); if (!ps.has(e.pointerId)) { this.on.hover?.(p[0], p[1], e); return; }
      const o = ps.get(e.pointerId), dx = p[0] - o[0], dy = p[1] - o[1]; ps.set(e.pointerId, p);
      if (ps.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 4) { const d = pan(dx, dy), t = performance.now(), dt = Math.max(8, t - last[2]); this.vx = this.vx * .6 - dx * d / dt / Math.max(.25, Math.cos(this.lat * RAD)) * .4; this.vy = this.vy * .6 + dy * d / dt * .4; last = [...p, t]; el.style.cursor = 'grabbing'; } }
      else { const [a, b] = [...ps.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); pan(dx / 2, dy / 2); if (pinch && n) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pinch / n); pinch = n; }
      this.dirty = true;
    });
    const up = e => { if (!ps.has(e.pointerId)) return; const p = pos(e); ps.delete(e.pointerId); this.lastTouch = performance.now(); if (!ps.size) { this.drag = false; el.style.cursor = ''; if (last && performance.now() - last[2] > 70) this.vx = this.vy = 0; if (moved <= 4 && e.type === 'pointerup') this.on.click?.(p[0], p[1], e); } this.dirty = true; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => this.on.leave?.());
    el.addEventListener('wheel', e => { e.preventDefault(); this.touch(); const p = pos(e); this.zoomAt(p[0], p[1], Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * (e.ctrlKey ? .012 : .0026))); }, { passive: false });
    el.addEventListener('keydown', e => { const s = 40 / Math.max(this.ppd, 1.5); const m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) { e.preventDefault(); this.flyTo(this.lon + m[0], Math.max(-85, Math.min(85, this.lat + m[1])), this.alt, 260); } else if ('+=-'.includes(e.key)) { this.touch(); this.zoomAt(this.w / 2 * (1 + this.ox), this.h / 2 * (1 - this.oy), e.key === '-' ? 1.25 : .8); } });
  }
}

// great-circle arc lifted off the surface
export function arc(a, b, lift = .35, n = 48) {
  const A = xyz(a[0], a[1]), B = xyz(b[0], b[1]), w = Math.acos(Math.max(-1, Math.min(1, dot(A, B)))), out = []; if (w < 1e-4) return out;
  for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(w), k1 = Math.sin((1 - t) * w) / s, k2 = Math.sin(t * w) / s, r = 1.001 + Math.sin(Math.PI * t) * lift * Math.min(1, w / 1.6); out.push([0, 1, 2].map(j => (A[j] * k1 + B[j] * k2) * r)); }
  return out;
}
// great-circle path that hugs the surface through several stops
export function path(stops, r = 1.001) {
  const out = []; for (let i = 0; i < stops.length - 1; i++) { const seg = arc(stops[i], stops[i + 1], 0, 14); if (i) seg.shift(); out.push(...seg.map(p => p.map(v => v / 1.001 * r))); } return out;
}
