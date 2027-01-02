// Draws one object on a felt table under one hard lamp, in a fragment shader.
// An object is a distance field: no model files and no 3D library (docs/adr/0001-webgl-for-the-film.md).

/** Orbit angle (radians), camera height, camera distance, focal length. */
export type Shot = [angle: number, height: number, distance: number, focal: number];

export interface SceneObject {
  id: string;
  /** GLSL that defines `vec2 map(vec3 p)` (distance, material) and `vec4 mt(float material, vec3 p)` (colour, shine). */
  glsl: string;
  /** Height the camera looks at. */
  lookAt: number;
  /** Moment of the object's own motion where the film freezes. */
  stop: number;
  /** The two close cuts. */
  close: [Shot, Shot];
  /** The third cut and the poster. */
  wide: Shot;
}

/** The three inks of a frozen poster. */
export interface Inks { ground: string; shadow: string; paper: string }

export interface View {
  time: number;
  camera: Shot;
  zoom: number;
  /** Where the object sits, in units of half the canvas's shorter side. */
  offset: [number, number];
  inks: Inks;
  /** 0 is the lit film, 1 is the printed poster. */
  freeze?: number;
  /** Share of the usual resolution for the running film, lowered on a slow device. */
  scale?: number;
  /** Share of the canvas's height, from the top, that shows; the rest is under the words and not drawn. */
  clip?: number;
  /** Darkness outside the torch, 0 to 1, and the torch's centre in clip space. */
  torch?: { darkness: number; at: [number, number] };
}

export type Readiness = 'compiling' | 'ready' | 'failed';

export interface Renderer {
  /** Starts compiling on first call. Never blocks where the browser can compile in parallel. */
  prepare(object: SceneObject): Readiness;
  draw(object: SceneObject, view: View): void;
  /** Gets the object's first draw, which some drivers stall on, out of the way unseen. False while it compiles. */
  warm(object: SceneObject): boolean;
}

const VERTEX = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}';

// `Z` is always 0. It keeps loop bounds unknown at compile time, so the driver does not unroll them and stall.
const fragment = (object: string) => `#version 300 es
precision highp float;out vec4 o;uniform vec2 R,off,tp;uniform float T,fz,tor,fl,px;uniform int Z;uniform vec3 ro,ta,acc,ink,pap;
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cy(vec3 p,float r,float h,float e){vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+e;return min(max(d.x,d.y),0.)+length(max(d,0.))-e;}
float cp(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,e=b-a;return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.))-r;}
float to(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}
float el(vec3 p,vec3 r){float k=length(p/r);return k*(k-1.)/length(p/(r*r));}
vec2 mi(vec2 a,vec2 b){return a.x<b.x?a:b;}
${object}
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
const vec3 K=vec3(-2.3,4.0,2.6);
float shd(vec3 p){vec3 l=K-p;float D=length(l),s=1.,t=.05;l/=D;for(int i=Z;i<22+Z;i++){float d=map(p+l*t).x;s=min(s,11.*d/t);t+=clamp(d,.04,.35);if(s<.02||t>3.4)break;}return smoothstep(0.,1.,s);}
void main(){
 vec2 s=(gl_FragCoord.xy*2.-R)/min(R.x,R.y)-off;vec3 f=normalize(ta-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f),rd=normalize(f*fl+r*s.x+u*s.y);
 float tf=rd.y<-.001?-ro.y/rd.y:1e3,t=0.,m=0.,near=1e3;vec3 oc=ro-vec3(0,.95,0);float b=dot(oc,rd),c=dot(oc,oc)-4.6,h=b*b-c;
 if(h>0.){h=sqrt(h);t=max(0.,-b-h);float te=min(tf,-b+h);for(int i=Z;i<80+Z;i++){vec2 d=map(ro+rd*t);near=min(near,d.x/t);if(d.x<.0012*t){m=d.y;break;}t+=d.x*.86;if(t>te)break;}}
 vec3 col,p,n;float lit=1.,sh=1.,fr=0.;vec4 mat;
 if(m>0.){p=ro+rd*t;n=vec3(0);for(int i=Z;i<4;i++){vec3 e=2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.;n+=e*map(p+e*.0016).x;}n=normalize(n);mat=mt(m,p);if(mat.w>=0.){float gr=ns(p.xy*9.+p.z*7.)*.6+ns(p.zy*31.+p.x*23.)*.4;mat.rgb*=.62+.62*gr;mat.w*=.55+.75*gr;}}
 else if(tf<26.){p=ro+rd*tf;n=vec3(0,1,0);float g=ns(p.xz*70.)*.5+ns(p.xz*190.)*.5;mat=vec4(vec3(.020,.066,.046)*(.5+1.*g)*(.55+.75*ns(p.xz*2.3+7.)),0.);}
 vec3 smoke=mix(vec3(.030,.022,.016),vec3(.15,.082,.032),exp(-pow(abs(s.x+off.x*.3+.25-s.y*.25)*1.1,2.))*smoothstep(-.6,1.,s.y)*(.6+.5*ns(s*2.2+vec2(T*.12,0))));
 if(m>0.||tf<26.){vec3 l=K-p;float D=length(l);l/=D;float df=max(dot(n,l),0.);sh=shd(p+n*.006);lit=df*sh;float pool=exp(-dot(p.xz+vec2(.35,-.1),p.xz+vec2(.35,-.1))*(m>0.?.05:.13));vec3 v=-rd,hv=normalize(l+v);float sp=pow(max(dot(n,hv),0.),mix(18.,90.,clamp(mat.w,0.,1.)))*sh*max(mat.w,0.);
  float ad=map(p+(m>0.?n*.14:vec3(0,.05,0))).x,ao=clamp(m>0.?.45+.55*ad/.14:.25+ad*1.6,0.,1.);
  vec3 env=mix(vec3(.05,.06,.045),vec3(.55,.34,.14),smoothstep(.1,.9,reflect(rd,n).y))*max(mat.w,0.)*.55;fr=pow(max(dot(n,normalize(vec3(2.6,1.3,-2.8))),0.),2.5)*(m>0.?1.:0.);
  col=mat.rgb*(vec3(1.,.83,.58)*lit*3.5*pool+vec3(.040,.058,.046)*ao)+vec3(1.,.86,.62)*sp*1.9+env*ao*(mat.rgb+.15)+fr*vec3(1.,.26,.07)*1.25*ao;if(mat.w<0.)col=mat.rgb*(.55+.9*lit);if(m<=0.)col=mix(col,smoke,smoothstep(5.,17.,tf));}
 else col=smoke;
 // the torch
 if(tor>0.){vec2 q=(gl_FragCoord.xy/R*2.-1.-tp)*vec2(R.x/R.y,1.);float d=length(q);float k=smoothstep(.50,.24,d)*(.85+.15*smoothstep(.30,.24,abs(d-.12)));col*=mix(1.,.035+1.5*k,tor);col+=vec3(.20,.15,.08)*k*.10*tor;}
 col*=1.-.32*pow(length(gl_FragCoord.xy/R*2.-1.)*.72,3.);col=col*1.25/(1.+col*.62);col=pow(max(col,0.),vec3(.4545));float lu=dot(col,vec3(.3,.59,.11));
 col=mix(vec3(lu),col,.80);col=mix(col,col*col*(3.-2.*col),.85);col=col*vec3(1.05,1.,.90)+vec3(-.004,.010,.004)*(1.-lu);col+=(hs(gl_FragCoord.xy+fract(T*7.)*91.)-.5)*.055;
 if(fz>0.){ // the freeze: a cut-out print in flat ink
  vec2 g=r2(.52)*gl_FragCoord.xy/(px*6.5);float dt=length(fract(g)-.5);vec3 z=acc;
  if(m>0.){float k=mat.w<0.?1.:clamp(lit*.95+.12,0.,1.);vec3 base=mix(vec3(dot(mat.rgb,vec3(.33))),mat.rgb,1.25);base=pow(clamp(base*1.55,0.,1.),vec3(.4545));base=floor(base*6.+.5)/6.;if(mat.w<0.)base=pow(clamp(mat.rgb,0.,1.),vec3(.4545));z=k>.62?mix(base,pap,.28):k>.20?base:mix(base*.42,ink,.55);if(k<=.62&&mat.w>=0.)z=mix(z,ink,step(dt,.62*sqrt(clamp(.78-k,0.,1.))*.72));if(dot(n,normalize(normalize(K-p)-rd))>.975&&sh>.5&&mat.w>.4)z=pap;}
  else{float ln=near*fl*min(R.x,R.y)*.5;if(ln<px*7.)z=pap;else if(tf<26.)z=mix(acc,ink,step(dt,.60*sqrt(clamp(1.-sh,0.,1.))));}
  col=mix(col,z,fz);}
 o=vec4(col,1.);}`;

const UNIFORMS = ['R', 'off', 'tp', 'T', 'fz', 'tor', 'fl', 'px', 'ro', 'ta', 'acc', 'ink', 'pap'] as const;

interface Program {
  program: WebGLProgram;
  state: Readiness;
  at: Partial<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

// The picture is soft and grainy by design, so it is drawn below screen resolution; the frozen poster at no less than 1.
const QUALITY = 0.8;
const MAX_PIXEL_RATIO = 1.25;

/** Null when the browser has no WebGL 2. */
export function createRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programs = new Map<string, Program>();

  // One triangle that covers the canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };

  const compile = (object: SceneObject): Program => {
    const known = programs.get(object.id);
    if (known) return known;
    const program = gl.createProgram()!;
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment(object.glsl)));
    gl.bindAttribLocation(program, 0, 'p');
    gl.linkProgram(program);
    const entry: Program = { program, state: 'compiling', at: {} };
    programs.set(object.id, entry);
    return entry;
  };

  const prepare = (object: SceneObject): Readiness => {
    const entry = compile(object);
    if (entry.state !== 'compiling') return entry.state;
    if (parallel && !gl.getProgramParameter(entry.program, parallel.COMPLETION_STATUS_KHR)) return 'compiling';
    if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS)) {
      console.error(`${object.id}: ${gl.getProgramInfoLog(entry.program)}`);
      return (entry.state = 'failed');
    }
    for (const name of UNIFORMS) entry.at[name] = gl.getUniformLocation(entry.program, name);
    return (entry.state = 'ready');
  };

  const warmed = new Set<string>();
  // A 2 by 2 target off screen, so a warming draw costs next to nothing and never shows.
  let unseen: WebGLFramebuffer | null = null;
  const warm = (object: SceneObject) => {
    if (warmed.has(object.id)) return true;
    const state = prepare(object);
    if (state === 'compiling') return false;
    warmed.add(object.id);
    if (state === 'failed') return true;
    const { program, at } = compile(object);
    if (!unseen) {
      unseen = gl.createFramebuffer();
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 2, 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, unseen);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, unseen);
    gl.viewport(0, 0, 2, 2);
    gl.useProgram(program);
    gl.uniform2f(at.R!, 2, 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  };

  return {
    prepare,
    warm,
    draw(object, view) {
      if (prepare(object) !== 'ready') return;
      warmed.add(object.id);
      const { program, at } = compile(object);
      const freeze = view.freeze ?? 0;
      const ratio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO) * (freeze === 1 ? 1 : QUALITY * (view.scale ?? 1));
      const w = Math.max(2, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(2, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.useProgram(program);
      const [angle, height, distance, focal] = view.camera;
      gl.uniform2f(at.R!, w, h);
      gl.uniform2f(at.off!, ...view.offset);
      gl.uniform2f(at.tp!, ...(view.torch?.at ?? [0, 0]));
      gl.uniform1f(at.T!, view.time);
      gl.uniform1f(at.fz!, freeze);
      gl.uniform1f(at.tor!, view.torch?.darkness ?? 0);
      gl.uniform1f(at.fl!, focal * view.zoom);
      // Halftone dot size, so the print looks the same on any canvas.
      gl.uniform1f(at.px!, Math.max(1, Math.min(w, h) / 900));
      gl.uniform3f(at.ro!, Math.sin(angle) * distance, height, Math.cos(angle) * distance);
      gl.uniform3f(at.ta!, 0, object.lookAt, 0);
      gl.uniform3fv(at.acc!, rgb(view.inks.ground));
      gl.uniform3fv(at.ink!, rgb(view.inks.shadow));
      gl.uniform3fv(at.pap!, rgb(view.inks.paper));
      const shown = Math.ceil(h * (view.clip ?? 1));
      if (shown < h) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, h - shown, w, shown);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // A warming draw is outside this rectangle.
      gl.disable(gl.SCISSOR_TEST);
    },
  };
}
