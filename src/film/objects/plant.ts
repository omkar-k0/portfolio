// A potted plant that sways.
import type { SceneObject } from '../renderer';

export const plant: SceneObject = {
  id: 'plant',
  lookAt: 0.98,
  stop: 2,
  close: [[0.4, 1.6, 1.7, 1.9], [-0.8, 2.7, 2.1, 1.7]],
  wide: [0.4, 1.16, 5.2, 3.29],
  glsl: `float lf(vec3 e,float L,float W){float r=(L*L+W*W)/(2.*W),d=r-W;vec2 p=abs(e.zx);float v=(p.y-L)*d>p.x*L?length(p-vec2(0,L)):length(p+vec2(d,0))-r;vec2 w=vec2(v,abs(e.y)-.016);return min(max(w.x,w.y),0.)+length(max(w,0.))-.018;}
vec2 map(vec3 p){float w=.34+.14*p.y;vec2 r=vec2(max(cy(p-vec3(0,.28,0),w,.28,.03),-cy(p-vec3(0,.56,0),w-.07,.1,.01))*.9,1.);r=mi(r,vec2(cy(p-vec3(0,.56,0),w+.06,.05,.02),1.));r=mi(r,vec2(cy(p-vec3(0,.5,0),.36,.02,.01),3.));
 float s=.10*sin(T*1.6);vec3 q=p;q.x-=s*p.y*p.y*.5;r=mi(r,vec2(cp(q,vec3(0,.4,0),vec3(0,1.75,0),.030),4.));
 for(float i=0.;i<7.;i++){vec3 e=q-vec3(0,.78+i*.155,0);e.xz*=r2(mod(i,2.)*3.14+.55*sin(i*2.1)+.1*sin(T+i));e.xy*=r2(.45+.16*sin(T*1.6+i));float g=1.-i*.07;e.x-=.40*g;e.y+=.25*e.x*e.x;r=mi(r,vec2(lf(e,.42*g,.15*g)*.85,2.));}return r;}
vec4 mt(float m,vec3 p){return m<1.5?vec4(.60,.20,.08,.2):m<2.5?vec4(.16,.42,.11,.7):m<3.5?vec4(.07,.04,.02,0.):vec4(.20,.28,.08,.2);}`,
};
