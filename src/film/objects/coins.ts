// Stacks of coins, each lower than the last, and one coin in the air.
import type { SceneObject } from '../renderer';

export const coins: SceneObject = {
  id: 'coins',
  lookAt: 0.72,
  stop: 2.35,
  close: [[-0.7, 1.1, 1.9, 1.9], [0.9, 0.35, 2.1, 1.7]],
  wide: [0.38, 1.25, 5, 3.22],
  glsl: `vec2 map(vec3 p){float n=clamp(floor(p.x/.58+.5),-2.,2.);vec2 r=vec2(9.,1.);for(float k=-1.;k<2.;k++){float i=clamp(n+k,-2.,2.),H=.18+.145*(2.-i)*(1.-.10*sin(T*1.7+i));vec3 q=p-vec3(i*.58,H,0);float g=.012*smoothstep(.28,.5,abs(fract(p.y/.075)-.5));r=mi(r,vec2((cy(q,.255,H,.015)+g)*.9,1.));}
 float f=fract(T*.55);vec3 q=p-vec3(1.16,.5+4.2*f*(1.-f),.0);q.xy*=r2(T*9.);return mi(r,vec2(cy(q,.25,.035,.015),2.));}
vec4 mt(float m,vec3 p){return vec4(.86,.56,.13,1.);}`,
};
