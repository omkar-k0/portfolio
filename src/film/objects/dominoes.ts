// A row of dominoes that fall until a red one stays standing.
import type { SceneObject } from '../renderer';

export const dominoes: SceneObject = {
  id: 'dominoes',
  lookAt: 0.42,
  stop: 1.95,
  close: [[-0.9, 0.5, 2.2, 1.9], [0.1, 2.2, 2.3, 1.7]],
  wide: [0.45, 1.16, 4.9, 3.46],
  glsl: `vec2 map(vec3 p){float h=mod(T,4.5);vec2 r=vec2(9.,1.);float n=floor(p.x/.25+.5);for(float k=-3.;k<2.;k++){float i=clamp(n+k,-6.,6.);float a=clamp((h-.25-(i+6.)*.11)*3.2,0.,1.);a=a*a*(i>1.5&&i<2.5?.62:1.16);float red=step(2.5,i)*step(i,3.5);a*=1.-red;if(i>3.5)a=0.;
 vec3 q=p-vec3(i*.25+.05,0,.14*sin(i*.55));q.xy*=r2(a);q-=vec3(-.05,.40,0);r=mi(r,vec2(bx(q,vec3(.052,.40,.21),.03),red>.5?2.:i>3.5?3.:1.));}return r;}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.88,.80,.63,.8):m<2.5?vec4(.76,.07,.03,.9):vec4(.10,.09,.08,.9);}`,
};
