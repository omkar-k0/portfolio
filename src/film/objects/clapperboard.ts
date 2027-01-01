// A clapperboard that claps.
import type { SceneObject } from '../renderer';

export const clapperboard: SceneObject = {
  id: 'clapperboard',
  lookAt: 0.98,
  stop: 2,
  close: [[-0.7, 1.5, 1.8, 1.9], [0.5, 0.5, 2.2, 1.7]],
  wide: [0.34, 1.3, 5, 2.67],
  glsl: `vec2 map(vec3 p){p.xz*=r2(.16);p.y-=.03;p.yz*=r2(-.08);float h=fract(T*.6),a=.62*(h<.4?smoothstep(0.,.35,h):1.-smoothstep(.4,.46,h));vec2 r=vec2(bx(p-vec3(0,.62,0),vec3(1.1,.60,.045),.02),1.);r=mi(r,vec2(bx(p-vec3(0,1.34,0),vec3(1.1,.10,.05),.01),2.));vec3 q=p-vec3(-1.08,1.45,0);q.xy*=r2(-a);r=mi(r,vec2(bx(q-vec3(1.08,.11,0),vec3(1.1,.10,.05),.01),3.));return mi(r,vec2(cy((p-vec3(-1.02,1.42,0)).xzy,.10,.07,.01),4.));}
vec4 mt(float m,vec3 p){p.xz*=r2(.16);p.y-=.03;if(m<1.5){float l=step(abs(abs(p.y-.56)-.20),.008)+step(abs(p.x+.1),.008)*step(.76,p.y)+step(abs(p.x-.5),.008)*step(.76,p.y);float w=step(abs(p.y-.55),.07)*step(abs(p.x+.25),.62)*step(.35,fract(p.x*5.));return vec4(mix(vec3(.045,.045,.05),vec3(.85,.80,.66),min(l+w,1.)),.5);}if(m>3.5)return vec4(.6,.6,.6,1.);return vec4(mix(vec3(.05),vec3(.90,.84,.68),step(.5,fract(p.x*2.2+(m<2.5?p.y:-p.y)*2.2))),.5);}`,
};
