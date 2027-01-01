// A phone on a stand, its screen showing a fingerprint.
import type { SceneObject } from '../renderer';

export const phone: SceneObject = {
  id: 'phone',
  lookAt: 0.95,
  stop: 3,
  close: [[0.1, 1.1, 1.5, 1.9], [-0.9, 0.35, 2.3, 1.6]],
  wide: [0.42, 1.03, 5, 3.18],
  glsl: `mat2 W(){return r2(.5*sin(T*.8));}
vec3 L(vec3 p){p-=vec3(0,1.0,0);p.xz*=W();p.yz*=r2(-.22);return p;}
vec2 map(vec3 p){vec3 q=L(p);vec2 r=vec2(bx(q,vec3(.52,.98,.065),.06),1.);r=mi(r,vec2(bx(q-vec3(0,0,.03),vec3(.47,.92,.045),.04),2.));return mi(r,vec2(bx(p-vec3(0,.05,-.22),vec3(.42,.05,.34),.04),3.));}
vec4 mt(float m,vec3 p){if(m<1.5)return vec4(.40,.40,.42,1.);if(m>2.5)return vec4(.42,.20,.07,.3);vec2 q=L(p).xy-vec2(.0,-.06);float l=length(q*vec2(1.25,q.y>0.?1.:.72))+.02*sin(q.x*9.+q.y*7.),k=smoothstep(.1,.4,sin(l*62.-T*5.))*step(l,.42);return vec4(mix(vec3(.02,.05,.06),vec3(1.1,.72,.16),k),k>.5?-1.:.9);}`,
};
