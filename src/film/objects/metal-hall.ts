// A corrugated metal hall whose width and roof change with its dimensions.
import type { SceneObject } from '../renderer';

export const metalHall: SceneObject = {
  id: 'metal-hall',
  lookAt: 0.6,
  stop: 1.4,
  close: [[0.9, 0.5, 2.1, 1.9], [-0.1, 0.35, 2, 1.6]],
  wide: [0.6, 1.63, 5.3, 2.92],
  glsl: `vec2 map(vec3 p){float w=1.02+.22*sin(T*1.1),rf=1.28-abs(p.x)*.42/w;vec3 q=p;float c=.018*sin(p.x*52.)*step(.4,abs(p.z))+.018*sin(p.z*52.)*step(.9*w,abs(p.x));
 float d=max(bx(p-vec3(0,.6,0),vec3(w,.72,.68),.01)-c,(p.y-rf)*.9);float dr=bx(p-vec3(0,.28,.7),vec3(.34,.36,.2),.01);d=max(d,-dr);vec2 r=vec2(d*.85,1.);
 float o=max(max(abs(p.y-rf-.03)-.04,abs(p.x)-w-.14),abs(p.z)-.80);r=mi(r,vec2(o*.85,2.));return mi(r,vec2(bx(p-vec3(0,.3,.5),vec3(.33,.34,.01),.005),3.));}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.56,.55,.50,.9):m<2.5?vec4(.60,.13,.06,.5):vec4(vec3(.85,.55,.13)*(step(.5,fract(p.y*9.))*.5+.5),.3);}`,
};
