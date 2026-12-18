// Linear colour and device depth are sampled together so mist stops at each surface.
export const winterFragment = /* glsl */ `
uniform sampler2D colour, depthMap;
uniform mat4 unproject, world;
uniform vec3 sun;
uniform vec2 pixel;
uniform float ground, haze, mist, time, unknown, scale;
varying vec2 tex;

float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float billow(vec2 p){
  return noise(p)*.60+noise(p*2.24+8.1)*.28+noise(p*5.1)*.12;
}
vec3 film(vec3 c){
  c=max(c,vec3(0.));
  return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
void main(){
  float depth=texture2D(depthMap,tex).r;
  vec4 eye=unproject*vec4(tex*2.-1.,depth*2.-1.,1.);
  vec3 ray=mat3(world)*normalize(eye.xyz);
  float dist=length(eye.xyz)/max(eye.w,.000001);
  vec3 origin=world[3].xyz;
  float wet=smoothstep(.012,.30,mist);
  float intensity=clamp(haze*.87+wet*.5,0.,1.);
  float alignment=max(dot(ray,sun),0.);
  float disc=1.-smoothstep(.015,.019,length(ray-sun));
  float glow=pow(alignment,16.);
  float core=pow(alignment,220.);
  vec3 amber=vec3(1.,.51,.22);
  vec3 dusk=mix(vec3(.58,.61,.64),vec3(.50,.345,.26),haze);
  vec3 air=mix(dusk,vec3(.36,.46,.59),wet*.88);
  air=mix(air,vec3(.45,.49,.53),unknown);
  vec3 scatter=air+amber*(.24*glow+.39*core)*(1.-.3*wet);
  vec3 c;
  if(depth>.9999998){
    float up=clamp(ray.y,0.,1.);
    vec3 blue=mix(vec3(.075,.235,.46),vec3(.21,.29,.40),intensity);
    blue=mix(blue,vec3(.31,.34,.39),unknown);
    vec2 clouds=ray.xz/max(.09,up+.09)*vec2(2.1,4.8)+vec2(time*.003,0.);
    float veil=smoothstep(.43,.76,billow(clouds+billow(clouds*.56)));
    float elevation=1.-exp(-up*(3.5-1.6*intensity));
    c=mix(scatter,blue,elevation);
    c=mix(c,vec3(.88,.74,.64)+glow*amber,veil*.41*elevation);
    c+=amber*(.28*glow+.86*core+1.2*pow(alignment,1200.));
    c+=vec3(6.,4.1,2.1)*disc*(1.-.68*wet);
  } else {
    c=texture2D(colour,tex).rgb;
    // Approximate the path through a shallow, drifting inversion. The sampled
    // air volume stays fixed in world space when the camera turns or rises.
    float len=min(dist,90.*scale);
    float column=0.;
    if(mist>.009 || haze>.08){
      vec2 drift=vec2(.044,-.014)*time;
      for(int i=0;i<4;i++){
        vec3 p=origin+ray*len*((float(i)+.5)*.25);
        float patchiness=noise(p.xz*.49+drift+p.y*.19);
        float layer=exp(-max(0.,p.y-ground)*1.45);
        column+=.25*layer*(.42+1.45*patchiness);
      }
    }
    float extinction=(.0018+.064*haze*haze+mist*.53+unknown*.025)
                    +column*(.043*haze+mist*.68);
    float optical=max(0.,dist-.25)*extinction/scale;
    optical*=mix(.30,1.,smoothstep(0.,8.,dist/scale));
    float trans=exp(-optical);
    // Forward scattering along the solar direction, occluded by the scene.
    vec3 local=scatter+amber*(.29*core+.08*glow)*column;
    c=mix(local,c,trans);
  }
  // Soft shafts through gaps in the canopy. Reject samples off the viewport.
  vec3 light=transpose(mat3(world))*sun;
  if(light.z<-.05 && alignment>.67 && dist>.2){
    vec2 end=.5-.5*light.xy/(light.z*vec2(unproject[0][0],unproject[1][1]));
    float beam=0.;
    float jitter=hash(floor(gl_FragCoord.xy));
    for(int i=0;i<9;i++){
      vec2 q=mix(tex,end,.73*(float(i)+jitter)/9.);
      if(all(greaterThan(q,vec2(0.))) && all(lessThan(q,vec2(1.))))
        beam+=step(.9999998,texture2D(depthMap,q).r);
    }
    c+=amber*beam*.024*pow(alignment,10.)*(.4+intensity)*smoothstep(.2,2.,dist);
  }
  c=film(c*.94);
  c=mix(c,vec3(dot(c,vec3(.213,.715,.072))),.08+unknown*.5);
  c+=vec3(.008,.015,.024)*(1.-c);
  vec2 f=tex-.5;
  c*=1.-.38*dot(f,f);
  c+=(hash(tex/pixel)-.5)*.003;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export const dustVertex = /* glsl */ `
uniform float time, strength, density, resolution;
varying float opacity, light, blur;
uniform vec3 sun;
void main(){
  float seed=fract(position.x*13.47+position.y*8.3);
  vec3 flow=vec3(.052*time,.025*sin(time*.53+position.z*9.)-.007*time,.014*time);
  flow.x+=.045*sin(time*.49+position.y*9.);
  vec3 d=mod(position+flow-cameraPosition+2.5,5.)-2.5;
  vec4 eye=viewMatrix*vec4(cameraPosition+d,1.);
  gl_Position=projectionMatrix*eye;
  float z=max(.08,-eye.z);
  blur=1.-smoothstep(.25,.87,z);
  gl_PointSize=clamp(resolution*(.0032+.0052*seed+.005*blur)/z,1.6,15.);
  light=clamp(seed*.72+.6*pow(max(0.,dot(normalize(d),sun)),6.),0.,1.);
  opacity=(1.-smoothstep(1.35,2.48,length(d)))*smoothstep(.10,.36,z)
         *(.43+.57*strength)*(1.-.68*blur)*exp(-z*density);
}`;
export const dustFragment = /* glsl */ `
uniform sampler2D depthMap;
uniform vec2 pixel;
varying float opacity, light, blur;
void main(){
  if(gl_FragCoord.z>texture2D(depthMap,gl_FragCoord.xy*pixel).x) discard;
  float r=length(gl_PointCoord-.5)*2.;
  float a=mix(exp(-r*r*4.8),1.-smoothstep(.46,1.,r),blur);
  vec3 c=mix(vec3(.21,.19,.17),vec3(1.,.96,.78),smoothstep(.56,.77,light));
  gl_FragColor=vec4(c,a*opacity);
}`;
