// Three meshing cog wheels that turn on their axles.
import type { SceneObject } from '../renderer';

export const gears: SceneObject = {
  id: 'gears',
  lookAt: 0.78,
  stop: 2.2,
  close: [[0.1, 0.9, 1.7, 1.8], [-0.9, 0.6, 2.2, 1.8]],
  wide: [0.35, 1.07, 5, 2.98],
  glsl: `float gr(vec3 p,float r,float n,float a){float l=length(p.xy),t=atan(p.y,p.x)+a,w=r+.065*clamp(cos(t*n)*2.2,-1.,1.);float d=max(l-w,abs(p.z)-.13);d=max(d,.13-l);float sp=abs(l-r*.58)-r*.17;d=max(d,-max(max(sp,-(abs(sin(t*2.5))*l-.07)),-(.0)));return max(d,abs(p.z)-.13);}
vec2 map(vec3 p){p.y-=.80;p.z+=.1;float a=T*1.3;vec2 r=vec2(gr(p-vec3(-.62,0,0),.66,14.,a),1.);r=mi(r,vec2(gr(p-vec3(.44,.27,0),.42,9.,-a*14./9.+.18),2.));r=mi(r,vec2(gr(p-vec3(1.06,-.28,.0),.38,8.,a*14./8.+.25),1.));
 vec3 q=p-vec3(0,-.72,0);r=mi(r,vec2(bx(q,vec3(1.5,.08,.34),.03),3.));return mi(r,vec2(min(cp(p,vec3(-.62,0,-.3),vec3(-.62,0,.25),.1),min(cp(p,vec3(.44,.27,-.3),vec3(.44,.27,.25),.09),cp(p,vec3(1.06,-.28,-.3),vec3(1.06,-.28,.25),.09))),4.));}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.72,.43,.11,1.):m<2.5?vec4(.62,.16,.08,.8):m<3.5?vec4(.16,.09,.05,.2):vec4(.5,.5,.5,1.);}`,
};
