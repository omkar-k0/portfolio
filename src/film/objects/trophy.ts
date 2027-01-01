// A trophy that turns on its base.
import type { SceneObject } from '../renderer';

export const trophy: SceneObject = {
  id: 'trophy',
  lookAt: 0.9,
  stop: 0.7,
  close: [[0.6, 1.6, 1.8, 1.9], [-0.6, 0.3, 2.2, 1.6]],
  wide: [0.35, 1.12, 5.3, 3.29],
  glsl: `vec2 map(vec3 p){p.xz*=r2(T*.7);vec2 r=vec2(bx(p-vec3(0,.16,0),vec3(.40,.16,.40),.03),2.);r=mi(r,vec2(min(cy(p-vec3(0,.36,0),.27,.05,.03),cp(p,vec3(0,.36,0),vec3(0,.78,0),.065)),1.));r=mi(r,vec2(length(p-vec3(0,.58,0))-.12,1.));
 float w=.26+.36*pow(clamp((p.y-.74)/.95,0.,1.),.55),l=length(p.xz);float d=max(max(l-w,-(l-w+.05)),max(p.y-1.72,.76-p.y));d=min(d,cy(p-vec3(0,.80,0),.27,.035,.02));r=mi(r,vec2(d*.62,1.));
 vec3 q=p-vec3(0,1.36,0);q.x=abs(q.x)-.62;q=q.xzy;r=mi(r,vec2(to(q*vec3(1.25,1.,1.),.27,.045)*.8,1.));return mi(r,vec2(bx(p-vec3(0,.17,.40),vec3(.24,.07,.02),.01),3.));}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.70,.68,.62,1.):m<2.5?vec4(.07,.05,.04,.8):vec4(.85,.58,.15,1.);}`,
};
