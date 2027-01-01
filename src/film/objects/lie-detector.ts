// A lie detector whose needle jumps as the paper runs under it.
import type { SceneObject } from '../renderer';

export const lieDetector: SceneObject = {
  id: 'lie-detector',
  lookAt: 0.5,
  stop: 1.15,
  close: [[0.75, 1.1, 1.8, 2.1], [-0.5, 1.9, 2.1, 1.9]],
  wide: [0.45, 1.72, 4.8, 3.22],
  glsl: `float ec(float u){u=fract(u);return .10*exp(-pow((u-.3)/.03,2.))-.62*exp(-pow((u-.42)/.02,2.))+.34*exp(-pow((u-.48)/.02,2.))-.13*exp(-pow((u-.66)/.045,2.));}
vec2 map(vec3 p){vec2 r=vec2(bx(p-vec3(0,.34,0),vec3(1.32,.30,.80),.07),1.);r=mi(r,vec2(bx(p-vec3(0,.645,0),vec3(1.26,.012,.56),.01),2.));
 float z=.55*ec(.62-T*.5)+.03*sin(T*31.);r=mi(r,vec2(min(cp(p,vec3(.55,.98,-.72),vec3(.55,.70,z+.06),.028),cp(p,vec3(.55,.6,-.74),vec3(.55,1.02,-.74),.07)),3.));
 vec3 q=p-vec3(0,.32,.82);q.x=abs(q.x-.05)-.45;q=q.xzy;r=mi(r,vec2(min(cy(q,.15,.07,.02),cy(q-vec3(.5,0,0),.10,.07,.02)),4.));return r;}
vec4 mt(float m,vec3 p){if(m<1.5)return vec4(.12,.30,.24,.6);if(m<2.5){vec3 c=vec3(.90,.84,.66);c*=1.-.25*step(.93,fract(p.x*7.+T*3.5))-.2*step(.93,fract(p.z*9.));float k=0.;if(p.x<.56){k=smoothstep(.035,.02,abs(p.z-.55*ec((p.x-.55)*.55+.62-T*.5)-.03*sin(T*31.)*step(.5,p.x))/sqrt(1.+0.));}return vec4(mix(c,vec3(.75,.06,.03),k),.1);}return m<3.5?vec4(.6,.6,.58,1.):vec4(.85,.60,.16,.9);}`,
};
