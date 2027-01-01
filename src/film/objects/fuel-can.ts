// A fuel can that rocks while drops fall beside it.
import type { SceneObject } from '../renderer';

export const fuelCan: SceneObject = {
  id: 'fuel-can',
  lookAt: 0.9,
  stop: 1.55,
  close: [[0.9, 1.5, 1.7, 1.9], [-0.4, 0.3, 2.2, 1.6]],
  wide: [0.4, 1.07, 5, 3.12],
  glsl: `vec2 map(vec3 p){float w=.16*sin(T*2.2)*exp(-fract(T*.35)*1.5);vec3 q=p-vec3(-.62,0,0);q.xy*=r2(w);q.x-=.62;q.y-=.82;float d=bx(q,vec3(.68,.80,.27),.10);vec2 u=q.xy;float c=min(abs(u.x*.76-u.y*.65),abs(u.x*.76+u.y*.65));d=min(d,max(max(c-.06,abs(q.z)-.31),max(abs(u.x)-.48,abs(u.y)-.56)))-.01;vec2 r=vec2(d,1.);
 float h=min(min(cp(q,vec3(-.42,.78,0),vec3(-.34,1.0,0),.05),cp(q,vec3(-.34,1.0,0),vec3(.16,1.0,0),.05)),cp(q,vec3(.16,1.0,0),vec3(.22,.78,0),.05));r=mi(r,vec2(h,1.));r=mi(r,vec2(cp(q,vec3(.46,.78,0),vec3(.62,1.0,0),.12),2.));
 float f=fract(T*.9);vec3 e=p-vec3(1.18,1.62-1.6*f*f,.1);e.y*=.72;return mi(r,vec2(length(e)-.10*(1.-.3*f),3.));}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.62,.07,.035,.9):m<2.5?vec4(.45,.45,.43,1.):vec4(.95,.62,.10,1.);}`,
};
