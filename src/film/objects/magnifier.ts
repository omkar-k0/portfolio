// A magnifying glass sliding over a sheet, reading the grade 1,0.
import type { SceneObject } from '../renderer';

export const magnifier: SceneObject = {
  id: 'magnifier',
  lookAt: 0.75,
  stop: 2.9,
  close: [[0.1, 1.1, 1.7, 1.9], [-0.8, 1.9, 2.2, 1.7]],
  wide: [0.28, 1.29, 5, 3.13],
  glsl: `vec3 L(vec3 p){p-=vec3(.25*sin(T*1.1),1.02,.15);p.yz*=r2(-.25);return p;}
vec2 map(vec3 p){vec2 r=vec2(bx(p-vec3(0,.03,0),vec3(1.35,.02,.9),.01),1.);vec3 q=L(p),e=q.xzy;r=mi(r,vec2(to(e,.62,.075),2.));vec2 k=vec2(.66,-.75);r=mi(r,vec2(cp(q,vec3(k*.68,0),vec3(k*.84,0),.05),2.));r=mi(r,vec2(cp(q,vec3(k*.86,0),vec3(k*1.36,0),.095),3.));return mi(r,vec2(cy(e,.60,.02,.01),4.));}
vec4 mt(float m,vec3 p){if(m<1.5){vec3 c=vec3(.88,.82,.66);c*=1.-.6*step(.8,fract(p.z*6.))*step(abs(p.x+.2),.9);return vec4(c,.05);}if(m<2.5)return vec4(.72,.46,.13,1.);if(m<3.5)return vec4(.13,.06,.03,.8);
 vec2 q=L(p).xy;float a=max(abs(q.x+.24)-.055,abs(q.y)-.27);a=min(a,max(abs(q.x+.24+(.27-q.y)*.7)-.05,abs(q.y-.19)-.08));a=min(a,cp(vec3(q,0),vec3(-.03,-.24,0),vec3(-.07,-.34,0),.035));a=min(a,abs(length((q-vec2(.22,0))*vec2(1.25,1.)/1.25)-.165)-.05);return vec4(mix(vec3(.70,.05,.02),vec3(.95,.92,.80),smoothstep(0.,.015,a)),-1.);}`,
};
