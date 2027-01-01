// A china plate that a hammer breaks and that mends again, on a 2-second loop.
import type { SceneObject } from '../renderer';

export const plate: SceneObject = {
  id: 'plate',
  lookAt: 0.34,
  stop: 1.3,
  close: [[1.2, 0.35, 2.0, 1.9], [-0.6, 2.6, 2.2, 1.6]],
  wide: [0.55, 2.75, 4.4, 3.0],
  // zz is the crack line; the two halves part along it while the hammer rests.
  glsl: `float zz(float z){return .15*(abs(fract(z*1.3+.2)-.5)*4.-1.)+.05*(abs(fract(z*4.1)-.5)*4.-1.);}
vec2 map(vec3 p){float h=fract(T*.5),g=smoothstep(.5,.58,h)*(1.-smoothstep(.93,1.,h)),l=h<.5?1.-pow(h*2.,4.):smoothstep(.52,.95,h);
 vec3 q=p-vec3(0,.10+.05*g,0);float s=sign(q.x-zz(q.z));q.x-=s*g*.17;q.xy*=r2(s*g*.13);float e=s*(q.x-zz(q.z));
 float d=min(cy(q,1.12,.05,.03),to(q-vec3(0,.05,0),1.06,.07));d=max(d,(.012*g-e)*.6);vec2 r=vec2(d,1.);
 q=p-vec3(.1,.52+l*.75,.1);q.xy*=r2(-.35*l);r=mi(r,vec2(min(cy(q,.19,.27,.04),cy(q-vec3(0,.1,0),.14,.33,.03)),2.));return mi(r,vec2(cp(q,vec3(.1,.08,0),vec3(1.75,.16,.35),.065),3.));}
vec4 mt(float m,vec3 p){if(m<1.5){float r=length(p.xz);return vec4(mix(vec3(.9,.84,.7),vec3(.08,.20,.42),step(abs(r-.78),.035)+step(abs(r-.70),.012)),.7);}return m<2.5?vec4(.34,.35,.37,1.):vec4(.50,.26,.09,.3);}`,
};
