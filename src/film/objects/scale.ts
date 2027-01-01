// A balance scale that rocks and settles.
import type { SceneObject } from '../renderer';

export const scale: SceneObject = {
  id: 'scale',
  lookAt: 0.95,
  stop: 1,
  close: [[0.8, 1.5, 2, 1.9], [-0.5, 0.6, 2.2, 1.7]],
  wide: [0.32, 1.16, 5.4, 2.9],
  glsl: `vec2 map(vec3 p){float a=.24*sin(T*1.9)*exp(-fract(T*.2)*2.);vec2 r=vec2(min(cy(p-vec3(0,.07,0),.48,.07,.03),cp(p,vec3(0,.1,0),vec3(0,1.72,0),.055)),1.);r=mi(r,vec2(length(p-vec3(0,1.76,0))-.11,1.));vec3 q=p-vec3(0,1.62,0);q.xy*=r2(-a);r=mi(r,vec2(cp(q,vec3(-1.05,0,0),vec3(1.05,0,0),.045),1.));
 float s=p.x<0.?-1.:1.;vec3 e=vec3(s*1.05*cos(a),1.62+s*1.05*sin(a),0);q=p-e;float c=min(cp(q,vec3(0),vec3(.34,-.92,0),.014),min(cp(q,vec3(0),vec3(-.34,-.92,0),.014),cp(q,vec3(0),vec3(0,-.92,.34),.014)));r=mi(r,vec2(c,1.));
 vec3 u=q-vec3(0,-.94,0);r=mi(r,vec2(cy(u,.40,.03,.02),1.));if(s<0.)r=mi(r,vec2(el(u-vec3(0,.15,0),vec3(.27,.13,.16))*.8,2.));else{float g=.010*smoothstep(.28,.5,abs(fract(u.y/.07)-.5));r=mi(r,vec2((cy(u-vec3(0,.17,0),.2,.14,.01)+g)*.9,3.));}return r;}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.66,.40,.12,1.):m<2.5?vec4(.14,.44,.12,.6):vec4(.90,.62,.16,1.);}`,
};
