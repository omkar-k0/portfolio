// A judge's hammer that strikes its block.
import type { SceneObject } from '../renderer';

export const judgeHammer: SceneObject = {
  id: 'hammer',
  lookAt: 0.55,
  stop: 1.68,
  close: [[-0.5, 0.7, 1.9, 1.9], [0.9, 1.9, 2.2, 1.7]],
  wide: [0.3, 1.29, 5, 3.34],
  glsl: `vec2 map(vec3 p){float h=fract(T*.8),l=h<.35?1.-pow(h/.35,3.):smoothstep(.4,1.,h);vec2 r=vec2(min(cy(p-vec3(-.45,.09,0),.56,.09,.03),cy(p-vec3(-.45,.2,0),.46,.05,.02)),1.);
 vec3 q=p-vec3(1.45,.62,.35);q.xz*=r2(.18);q.xy*=r2(-.55*l);r=mi(r,vec2(cp(q,vec3(-1.9,0,0),vec3(.1,-.02,0),.065),1.));r=mi(r,vec2(el(q-vec3(.05,-.02,0),vec3(.2,.09,.09)),1.));q.x+=1.9;r=mi(r,vec2(cy(q,.27,.37,.05),1.));return mi(r,vec2(min(cy(q-vec3(0,.2,0),.285,.035,.01),cy(q+vec3(0,.2,0),.285,.035,.01)),2.));}
vec4 mt(float m,vec3 p){return m<1.5?vec4(vec3(.36,.13,.05)*(.8+.3*sin(p.x*9.+sin(p.y*14.+p.z*9.)*1.5)),.8):vec4(.85,.58,.15,1.);}`,
};
