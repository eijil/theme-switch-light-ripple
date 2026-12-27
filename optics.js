export const colors = {
  aurora: ['#0e36ff', '#7d12ff', '#03f2ff', '#ff167d'],
  sunset: ['#e74730', '#f11856', '#ffb221', '#ff6833'],
  lagoon: ['#075bde', '#008f92', '#15ffad', '#4ddfff'],
  white: ['#aaaaaa', '#cecece', '#ffffff', '#eeeeee'],
  nebula: ['#3724ff', '#9024fc', '#a295ff', '#ff42db'],
}
// Signs point inward from the named edge or corner in WebGL coordinates.
export const directions = {
  bottom: [0, 1],
  top: [0, -1],
  left: [1, 0],
  right: [-1, 0],
  'top-left': [1, -1],
  'top-right': [-1, -1],
  'bottom-left': [1, 1],
  'bottom-right': [-1, 1],
}
const vertex = `
attribute vec2 pos;
varying vec2 screenUV;
void main(){
  gl_Position=vec4(pos,0.,1.);
  screenUV=pos*.5+.5;
}`
const fragment = `
precision highp float;
varying vec2 screenUV;
uniform sampler2D beforePage,afterPage;
uniform vec2 viewportSize,travel,origin;
uniform bool fromClick;
uniform float progress,particles,day,springStrength;
uniform bool ripple,whiteLight,edgeLight;
uniform int legacy;
uniform vec3 colorA,colorB,colorC,colorD;

float gauss(float d,float width){float x=d/width;return exp(-x*x);}
float hash(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float noise(vec2 q){
 vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
float dust(vec2 p,float cell,float seed,float t){
  vec2 q=(p-vec2(5.,90.+seed*4.)*t)/cell;
  vec2 tile=floor(q);
  float z=hash(tile+seed);
  vec2 xy=(fract(q)-.12-.76*vec2(hash(tile+1.),hash(tile+23.)))*cell;
  float l=length(xy)/(.38+.84*z*z);
  float glint=.64+.36*sin(15.*t+52.*z);
  return z*z*z*z*glint*(1.3*gauss(l,1.)+.17*gauss(l,2.8));
}
// Measure local contrast on the original snapshot, before theme blending
// cancels opposite edges. All taps follow the same lens as the actual page.
float edgeLuma(vec2 at){
  return dot(texture2D(beforePage,at).rgb,vec3(.25,.62,.13));
}
vec2 contour(vec2 at){
  vec2 stepPx=1./viewportSize;
  vec2 dx=vec2(stepPx.x,0.),dy=vec2(0.,stepPx.y);
  float mid=edgeLuma(at);
  vec4 delta=abs(vec4(edgeLuma(at+dx),edgeLuma(at-dx),
                      edgeLuma(at+dy),edgeLuma(at-dy))-mid);
  float nearDiff=max(max(delta.x,delta.y),max(delta.z,delta.w));
  // Thin borders are low contrast. Lift these without brightening flat fills.
  float line=.41*smoothstep(.017,.105,nearDiff)+.59*smoothstep(.105,.72,nearDiff);
  // Reuse the same four neighbors for a softer secondary reflection.
  float fringe=dot(delta,vec4(.25));
  return vec2(line,smoothstep(.025,.45,fringe));
}
float rebound(float t,float delay){
  float load=smoothstep(.035,.315,t-delay);
  float elapsed=max(t-.315-delay,0.);
  float phase=22.*elapsed;
  float spring=exp(-10.5*elapsed)*(cos(phase)+(10.5/22.)*sin(phase));
  return load*spring*(1.-smoothstep(.17,.27,elapsed));
}
vec3 glass(sampler2D tex,vec2 xy,float blur){
  vec3 mid=texture2D(tex,xy).rgb;
  if(blur>.08){
    vec2 dx=vec2(blur/viewportSize.x,0.),dy=vec2(0.,blur/viewportSize.y);
    mid=mid*.2+.125*(texture2D(tex,xy+dx).rgb+texture2D(tex,xy-dx).rgb+
      texture2D(tex,xy+dy).rgb+texture2D(tex,xy-dy).rgb)
      +.075*(texture2D(tex,xy+dx+dy).rgb+texture2D(tex,xy+dx-dy).rgb+
      texture2D(tex,xy-dx+dy).rgb+texture2D(tex,xy-dx-dy).rgb);
  }
  return mid;
}

// Broad, overlapping light sources move independently of the ripple's silhouette.
// Sample in the interior as well as the wake, so the color flows through the light.
vec3 aurora(vec2 q, float t){
  float phase=(t-.32)*8.;
  float u=q.x+.054*sin(phase+q.y*3.2)+.03*sin(q.y*5.7-phase);
  float v=q.y+.22*sin(q.x*13.+phase)+.09*cos(23.*q.x-1.4*phase);
  vec3 blue=colorA, violet=colorB, aqua=colorC, rose=colorD;
  float pool=.5+.5*sin(9.*u-2.3*v+phase);
  vec3 hue=mix(blue,violet,pool);
  float cyan=gauss(u+.145-.053*sin(phase),.159)*gauss(v-.1,.76);
  cyan+=.77*gauss(u-.29+.07*cos(phase),.11)*gauss(v+.15,.51);
  float pink=gauss(u-.078-.058*cos(phase),.131)*gauss(v-.16,.57);
  pink+=.69*gauss(u+.32+.02*sin(phase),.104)*gauss(v+.38,.55);
  hue=mix(hue,aqua,clamp(cyan*1.15,0.,1.));
  hue=mix(hue,rose,clamp(pink*1.12,0.,1.));
  return hue;
}

void main(){
  // Rotate in CSS pixels so local +Y runs from the source to its opposite.
  // Project both viewport extents onto each axis, including on square screens.
  vec2 inward=normalize(travel*viewportSize);
  vec2 along=vec2(inward.y,-inward.x);
  mat2 axes=mat2(along,inward);
  vec2 size=vec2(dot(abs(along),viewportSize),dot(abs(inward),viewportSize));
  vec2 uv=((screenUV-.5)*viewportSize)*axes/size+.5;
  float t=progress;
  float unit=clamp(min(size.x/920.,size.y/730.),.54,1.6);
  vec2 p=(uv-vec2(.5,0.))*size;
  float x=uv.x-.5, y=p.y/unit;
  float gather=smoothstep(.0,.32,t);
  float release=smoothstep(.265,.39,t);
  float flash=gauss(t-.32,.113);
  float charge=gather*(1.-smoothstep(.33,.66,t));
  float dim=smoothstep(.0,.18,t)*(1.-smoothstep(.38,.89,t));

  float pull=charge*gauss(x,.35-.13*gather)*gauss(y,166.);
  float zone,reveal,shimmer;
  vec3 crestColor;
  vec2 loc;
  float sparkle=0.;
  float front=0.;
  float lightGate=1.;
  float b=0.,c=0.,d=0.,back=0.,wave=0.;
  if(fromClick){
    // Work in physical page distances to keep a point source symmetric
    // on wide and tall screens. The farthest corner sets the travel time.
    vec2 q=(screenUV-origin)*viewportSize/unit;
    float r=length(q);
    vec2 radial=q/max(r,1.);
    float farR=length(max(origin,1.-origin)*viewportSize)/unit;
    // Press into the pointer first. The lens spreads as the spring releases.
    float advance=smoothstep(.22,.95,t);
    float radius=mix(-.085,1.24,advance)*farR;
    vec2 normal=radial*smoothstep(0.,64.,r);
    float motion=release*(1.-smoothstep(.59,.90,t));
    // A low, irregular ripple breaks up the edge without a hard iris.
    b=q.x*.014+q.y*.008+5.5*t;
    c=q.y*.02-q.x*.006-6.8*t;
    float drift=(19.*sin(b)+10.*cos(c))*smoothstep(0.,130.,r);
    d=r-radius-(ripple?drift:0.);
    front=-d/farR;
    // Leave the press area clear. Only the travelling wave carries light.
    lightGate=smoothstep(22.,105.,r)*smoothstep(18.,115.,radius);
    back=d+65.+9.*sin(c);
    float spread=smoothstep(.0,.48,t);
    float width=mix(14.,(ripple?.16:.20)*farR,spread);
    reveal=release*(1.-smoothstep(-width,width,d));
    shimmer=1.-smoothstep(.42,.82,t);
    wave=ripple?motion*(.32+.33*(.5+.5*cos(b+.5*sin(c)))):0.;
    zone=gauss(d,mix(12.,ripple?88.:.135*farR,spread))*motion;
    dim=.40*zone;
    float bend=-11.*zone;
    if(ripple){
      float lens=gauss(d-31.,41.)-gauss(d+30.,38.);
      float wake=gauss(back-17.,32.)-gauss(back+33.,36.);
      bend=motion*(11.*lens+4.8*wake);
    }else{
      sparkle=zone*shimmer*.56;
    }
    // Sampling farther from the pointer pulls the displayed content inward.
    float local=1.-smoothstep(0.,290.,r);
    float tug=13.*local*rebound(t,.10*r/farR)*springStrength;
    vec2 edge=smoothstep(vec2(0.),vec2(.038),min(screenUV,1.-screenUV));
    loc=screenUV+normal*(bend+tug)*unit*edge.x*edge.y/viewportSize;
    crestColor=aurora(vec2((q.x+.47*q.y)/780.,d/206.),t);
    // Reuse the edge lighting in a compact frame centered on the actual tap.
    x=q.x/520.;
    y=q.y*1.26;
    pull=0.;
    p=(q-radial*(smoothstep(0.,.68,t)*54.*smoothstep(0.,85.,r)))*unit;
  }else if(legacy>0){
    // Explicit 1.0.1 effect names remain usable by existing callers.
    b=14.*x+5.5*t-1.1;
    c=23.*x-8.*t;
    float energy=release*(1.-smoothstep(.60,.91,t));
    float sweep=smoothstep(.28,.93,t);
    if(legacy==1){
      // Two folds separate from the center like a silk curtain.
      float v=uv.y;
      float fold=sin(v*5.3+6.*t)*.044+sin(v*10.-5.*t)*.014;
      float axis=x-fold*energy;
      float side=smoothstep(-.054,.054,axis)*2.-1.;
      float distanceX=sqrt(axis*axis+.00085)+.18*v+.024*sin(9.*v+2.*t);
      d=(distanceX-mix(-.11,.88,sweep))*size.x/unit;
      back=d+68.+21.*cos(7.*v+5.*t);
      vec2 normal=vec2(side,.19*cos(v*8.-t*6.));
      float fabric=gauss(d,113.)*sin(d*.052+.42*sin(v*7.));
      vec2 tug=normal*(14.*fabric+5.*gauss(back,44.));
      loc=uv+unit*energy*(tug+vec2(0.,pull*10.))/size;
      reveal=release*(1.-smoothstep(-75.,51.,d));
      wave=energy*(.8+.2*sin(12.*v+8.*t));
      zone=gauss(d,72.)*wave;
      shimmer=1.-smoothstep(.53,.88,t);
      crestColor=aurora(vec2(.55-v*.93+side*.16,d/155.),t);
    }else if(legacy==2){
      // A pinwheel of three soft lobes follows a twisting lens.
      vec2 center=(uv-vec2(.5,.48))*size/unit;
      float r=length(center);
      float farR=length(size*vec2(.50,.52))/unit;
      float theta=atan(center.y,center.x+.0001);
      float angle=3.*theta+.016*r-11.*t;
      float swirl=sin(angle)*min(r*.32,76.);
      d=r+swirl-mix(-104.,farR+212.,sweep);
      back=d+78.+24.*sin(angle+2.);
      float rot=energy*(.24*gauss(d,158.)+.079*gauss(r,290.));
      vec2 bent=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*center;
      bent*=1.-energy*.052*gauss(d,75.);
      loc=uv+(bent-center+vec2(0.,pull*11.))*unit/size;
      reveal=release*(1.-smoothstep(-65.,53.,d));
      wave=energy*(.76+.24*cos(angle+1.));
      zone=gauss(d,83.)*energy;
      shimmer=1.-smoothstep(.53,.85,t);
      crestColor=aurora(vec2(.37*cos(theta+2.*t),d/160.+.29*sin(theta)),t);
    }else if(legacy==3){
      // A turbulent cloud dissolves into drifting grains of light.
      vec2 q=p/unit;
      vec2 cloud=q/150.-vec2(t*.45,t*1.9);
      float broad=noise(cloud)+.5*noise(cloud*2.6+3.8)+.22*noise(cloud*6.7);
      vec2 fine=mat2(.8,-.6,.6,.8)*cloud;
      float grain=.62*noise(fine*52.)+.38*noise(cloud*87.)-.5;
      float level=uv.y*.62+.22*abs(x)+.43*(broad-.85);
      float field=(level-mix(-.6,1.34,sweep));
      d=field*537.;
      back=d+62.;
      wave=energy;
      zone=gauss(d,96.)*energy;
      vec2 eddy=vec2(noise(cloud+8.7)-.5,noise(cloud+46.7)-.5);
      loc=uv+unit*(zone*(eddy*49.+vec2(0.,19.))+vec2(0.,pull*10.))/size;
      reveal=release*(1.-smoothstep(-.15,.16,field+grain*.078));
      sparkle=gauss(field+.079*grain,.038)*zone;
      shimmer=1.-smoothstep(.59,.88,t);
      crestColor=aurora(vec2(x+.19*eddy.x,eddy.y+d/235.),t);
    }
    reveal=mix(reveal,1.,smoothstep(.86,.965,t));
    vec2 edge=smoothstep(vec2(0.),vec2(.045),min(screenUV,1.-screenUV));
    loc=mix(uv,loc,edge.x*edge.y);
  }else if(!ripple){
    float energy=release*(1.-smoothstep(.60,.91,t));
    // One continuous lens glides upward. The reveal depends only on height,
    // so the light can broaden without creating a crest or a trailing echo.
    float lift=smoothstep(.19,.97,t);
    float offset=uv.y-mix(-.14,1.26,lift);
    front=-offset;
    float width=mix(.15,.245,smoothstep(.3,.73,t));
    float beam=gauss(x,mix(.23,.55,smoothstep(.28,.59,t)));
    reveal=release*(1.-smoothstep(-width,width,offset));
    zone=gauss(offset,width*.89)*energy;
    // Positive sample offsets displace the rendered content downwards.
    // Ease out the vertical lens near the foot to avoid doubling the rebound.
    vec2 magnify=vec2(-x*18.,-13.*smoothstep(.02,.46,uv.y))*zone*(.72+.28*beam);
    magnify*=1.-smoothstep(.76,.925,uv.y);
    loc=uv+magnify*unit/size;
    shimmer=1.-smoothstep(.42,.70,t);
    sparkle=zone*beam*shimmer;
    vec3 base=mix(colorA,colorB,smoothstep(-.31,.26,x));
    vec3 sky=mix(base,colorC,.85*gauss(x+.14-.05*lift,.155));
    crestColor=mix(sky,colorD,.8*gauss(x-.095-.14*lift,.16));
    // Keep the very first and last frames aligned, including on narrow screens.
    reveal=mix(reveal,1.,smoothstep(.86,.965,t));
    vec2 edge=smoothstep(vec2(0.),vec2(.045),min(screenUV,1.-screenUV));
    loc=mix(uv,loc,edge.x*edge.y);
  }else{
    float h=size.y/unit;
    // One travelling swell. Its small harmonic moves with it so the
    // silhouette keeps its shape instead of beating against a second wave.
    float rise=smoothstep(.27,.955,t)*1.15;
    float flow=smoothstep(.26,.87,t);
    float a=7.6*x+1.95-2.25*flow;
    b=2.*a+.82;
    c=11.*x-3.6*flow+.38;
    float amplitude=clamp(h*.057,28.,50.);
    float swell=amplitude*(sin(a)+.22*sin(b));
    float slope=7.6*amplitude*(cos(a)+.44*cos(b));
    float reach=mix(.16,.62,smoothstep(.29,.57,t));
    float lateral=x+.025-.065*flow;
    float patch=gauss(lateral,reach);
    float start=smoothstep(.27,.435,t);
    float bow=mix(78.,24.,smoothstep(.33,.63,t));
    float crest=h*rise-10.+swell*start-bow*(1.-patch);
    float gradient=(slope*start-2.*bow*lateral*patch/(reach*reach))*unit/size.x;
    vec2 n=normalize(vec2(-gradient,1.));
    d=y-crest;
    // The reflection separates near the trough and grazes the crest.
    back=d+29.+17.*sin(a+.6)+7.*cos(c);
    wave=release*(1.-smoothstep(.47,.82,t))*patch;
    float lens=gauss(d-30.,42.)-gauss(d+33.,37.);
    float wake=gauss(back-13.,31.)-gauss(back+38.,36.);
    float bend=.75*wave*(17.*lens+4.*wake);
    zone=gauss(d,78.)*wave;
    vec2 warp=unit*n*bend;
    loc=uv+warp/size;

    // A wider, staggered blend follows the reflections. Pixels already revealed stay in the new theme.
    float diffuse=smoothstep(.44,.71,t);
    float spread=mix(64.,h*.31,diffuse);
    float drift=(d+10.)*(1.-diffuse)+(y-h*rise-.38*swell)*diffuse;
    reveal=release*(1.-smoothstep(-52.-.32*spread,.56*spread,drift-h*.19*diffuse));
    front=(h*.07*diffuse-drift)/h;
    shimmer=1.-smoothstep(.21,.59,rise);
    crestColor=aurora(vec2(x,(d+20.)/143.),t);
  }
  // Only transform the displacement back. Sample both page textures upright.
  if(!fromClick){
    vec2 offset=axes*((loc-uv)*size);
    if(ripple && legacy==0 && travel.x*travel.y!=0.){
      vec2 edge=smoothstep(vec2(0.),vec2(18.),min(screenUV,1.-screenUV)*viewportSize);
      offset*=edge.x*edge.y;
    }
    // Apply the same spring after either lens, with identical edge damping.
    if(legacy==0 && springStrength>0.){
      // The foot of the page stretches down into the light. A gradual
      // release starts as the glow lifts, slightly later higher up the page.
      float foot=1.-smoothstep(.0,.56,uv.y);
      float stretch=rebound(t,.105*uv.y);
      float weight=foot*(.54+.46*gauss(x,.32));
      float depth=clamp(size.y*.019,9.,17.)*mix(.78,1.,smoothstep(370.,920.,size.x));
      vec2 edge=smoothstep(vec2(0.),vec2(.045),min(screenUV,1.-screenUV));
      vec2 stretchPx=vec2(x*.32,1.)*weight*depth*stretch*springStrength;
      offset+=axes*stretchPx*(edge.x*edge.y);
    }
    loc=screenUV+offset/viewportSize;
  }
  float blur=fromClick ? unit*(dim*.45+zone*.70)*lightGate : unit*(dim*.97+pull*3.25+zone*.85);
  vec3 col;
  if(reveal>.999)col=glass(afterPage,loc,blur*.53);
  else if(reveal<.001)col=glass(beforePage,loc,blur);
  else col=mix(glass(beforePage,loc,blur),glass(afterPage,loc,blur*.53),reveal);
  // Keep the upper part of the transition neutral as the colored reflections fade.
  vec3 source=aurora(vec2(x,y/190.),t);
  vec3 ambient=whiteLight?vec3(.65):vec3(.5,.62,.95);
  vec3 tint=mix(ambient,crestColor,shimmer);
  float mixing=4.*reveal*(1.-reveal);
  col=mix(col,col*(.61+.39*tint),mixing*.62);
  col*=1.-dim*mix(.245,.27,day)*(1.-.78*reveal);
  col=mix(col,tint*.12,dim*.075*(1.-reveal));

  // A small white-hot center, with room around it for the moving colors.
  vec3 pearl=mix(tint,vec3(1.),.75);
  vec3 light=vec3(0.);
  float density=zone*.38;
  if(!fromClick){
    // Move the source in from beyond the edge, independently of the spring.
    // Ease back to the original light footprint as the wave takes over.
    float entry=legacy==0?smoothstep(0.,.35,t):1.;
    float sourceY=(y+58.*(1.-entry))/mix(.26,1.,entry);
    float glow=gauss(x,.305)*gauss(sourceY,184.)*charge;
    // Keep the extra exposure at the source. The leading edge and the
    // handoff to the live page retain their original brightness.
    float flare=flash*charge;
    float core=gauss(x,.16-.085*gather+.081*flash)*gauss(sourceY,34.+39.*flash);
    light=source*glow*(whiteLight?1.23+day*.14:1.84+day*.12);
    float halo=gauss(x,.248)*gauss(sourceY,121.)*flare;
    light+=mix(source,vec3(1.),.27)*halo*(whiteLight?.95:.72);
    light+=vec3(1.)*flare*gauss(x,.224)*gauss(sourceY,28.)*1.55;
    light+=source*charge*.67*gauss(x,.31)*gauss(sourceY-36.-(ripple?10.*sin(7.6*x+1.95-2.25*smoothstep(.26,.87,t)):0.),45.);
    col=mix(col,col*(.55+.45*source),glow*.57);
    light+=mix(source,vec3(1.),.69)*(charge+flare*1.76)*core;
    light+=vec3(1.)*gauss(x,.126)*gauss(sourceY,26.)*charge*2.;
    light+=source*gauss(x,.34)*gauss(sourceY,8.)*flare*.85;

    density=charge*gauss(x,.26)*gauss(y-65.*entry,mix(9.,128.,entry));
  }
  if(ripple && !fromClick && legacy==0){
    // A soft colored shoulder, a tapered specular tip, and a dimmer wake.
    float sheen=wave*shimmer;
    float glint=.5+.5*cos(c-.65*sin(b));
    float tip=glint*glint;
    float inner=d+5.+6.*(1.-glint)+2.5*sin(b);
    vec3 silver=mix(crestColor,vec3(1.),.79);
    light+=sheen*crestColor*(.79*gauss(d,61.)+.36*gauss(d+8.,19.)
          +.23*gauss(back,13.)*(1.-tip));
    light+=sheen*silver*((.09+.76*tip)*gauss(d,1.45+2.3*glint)
          +.32*glint*gauss(inner,1.15)+.21*(1.-glint)*gauss(back,1.9));
    col*=1.-sheen*(.058*gauss(d-23.,18.)+.036*gauss(back+13.,15.));
    density+=sheen*.19*gauss(d+28.,95.);
  }else if(ripple||legacy>0){
    // Short broken reflections fade independently from the longer-lived refraction.
    float sheen=wave*shimmer*(legacy==3?.47:1.);
    float glint=.5+.5*sin(b+.7*sin(c)+3.*t);
    float strand=d+9.+8.*sin(c*.65+3.*t);
    light+=sheen*crestColor*(1.03*gauss(d,70.)+.42*gauss(back,38.));
    light+=sheen*pearl*((.12+.81*glint*glint)*gauss(d,3.+7.*glint)
          +.23*gauss(strand,2.7)*glint+.12*gauss(back,6.)*(1.-glint));
    col*=1.-sheen*(.064*gauss(d-45.,26.)+.048*gauss(back-20.,17.));
    density+=sheen*.19*gauss(d+28.,95.);
    if(legacy==3)density+=1.6*sparkle+.35*zone;
  }else{
    if(fromClick)light+=sparkle*crestColor*.82;
    else light+=sparkle*(crestColor*.88+pearl*.14*gauss(x,.24));
    density+=sparkle*.42;
  }
  if(density>.005&&particles>.0){
    vec2 dustUV=p/unit;
    if(fromClick)dustUV.y+=126.*t;
    float specks=dust(dustUV,15.,3.,t)+dust(dustUV,22.,11.,t);
    light+=pearl*specks*density*2.2;
  }
  // Tilt the highlight across the front so long horizontal strokes light up
  // in sequence. The click variant follows a curved, expanding front.
  if(edgeLight && legacy==0 && abs(front)<.40 && release>.001 && t<.91){
    vec2 radialPx=(screenUV-origin)*viewportSize;
    float crossPx=fromClick ? dot(radialPx,vec2(.86,.51)) : p.x;
    float u=crossPx/clamp(unit,.78,1.3);
    float slant=.125*sin(u*.0065)+.022*sin(u*.014+.65);
    float phase=front-slant;
    float wake=gauss(phase-.046,.095);
    float head=gauss(phase,.033);
    float pass=release*(1.-smoothstep(.79,.91,t))*lightGate;
    if(wake+head>.014 && pass>.001){
      vec2 edge=contour(loc);
      float glint=.5+.5*cos(.032*u+progress*23.+phase*9.);
      float rim=edge.x*(.45*wake+head*(.59+.67*glint))*pass;
      float bloom=edge.y*(.18*wake+.13*head)*pass;
      vec3 hue=mix(crestColor,source,.38);
      vec3 gleam=mix(hue,vec3(1.),.15+.58*head*glint);
      // A colored reflection stays visible even against the light theme.
      col=mix(col,hue,min(.55,rim*.48+bloom*.23));
      light+=gleam*rim*1.67+hue*bloom;
    }
  }
  col=1.-(1.-col)*exp(-light*lightGate);
  col+=(hash(gl_FragCoord.xy)-.5)*dim*.009;
  gl_FragColor=vec4(col,1.);
}`

export function createOptics(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
  })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program, sh)
    gl.deleteShader(sh)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  )
  const id = gl.getAttribLocation(program, 'pos')
  gl.enableVertexAttribArray(id)
  gl.vertexAttribPointer(id, 2, gl.FLOAT, false, 0, 0)
  const loc = (k) => gl.getUniformLocation(program, k)
  const progress = loc('progress')
  const textures = ['beforePage', 'afterPage'].map((key, i) => {
    gl.uniform1i(loc(key), i)
    return gl.createTexture()
  })
  function bind(i) {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, textures[i])
  }
  function upload(i, im) {
    bind(i)
    for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE)
    for (const param of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, param, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im)
  }
  return {
    freeze(beforeImg, width, height) {
      gl.uniform1i(loc('legacy'), 0)
      gl.uniform1i(loc('fromClick'), 0)
      gl.uniform2fv(loc('origin'), [0.5, 0.5])
      gl.uniform2fv(loc('travel'), directions.bottom)
      gl.uniform1i(loc('edgeLight'), 0)
      gl.uniform1f(loc('springStrength'), 0)
      gl.uniform1i(loc('whiteLight'), 0)
      gl.uniform1i(loc('ripple'), 0)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.uniform2f(loc('viewportSize'), width, height)
      gl.uniform1f(loc('day'), 0)
      gl.uniform1f(loc('particles'), 0)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      upload(0, beforeImg)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Texture upload failed')
      gl.uniform1f(progress, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    setup(
      images,
      width,
      height,
      isDay,
      particles,
      effect,
      palette,
      direction,
      origin,
      edgeLight,
      springStrength,
    ) {
      const legacy = origin
        ? 0
        : ['curtain', 'vortex', 'dissolve'].indexOf(effect) + 1
      gl.uniform1i(loc('legacy'), legacy)
      gl.uniform1i(loc('fromClick'), origin ? 1 : 0)
      gl.uniform2fv(loc('origin'), origin ?? [0.5, 0.5])
      const travel = Object.hasOwn(directions, direction)
        ? directions[direction]
        : directions.bottom
      gl.uniform2fv(loc('travel'), travel)
      gl.uniform1i(loc('edgeLight'), +edgeLight)
      gl.uniform1f(
        loc('springStrength'),
        Number.isFinite(springStrength)
          ? Math.max(0, Math.min(2, springStrength))
          : 1,
      )
      gl.uniform1i(loc('whiteLight'), palette === 'white' ? 1 : 0)
      gl.uniform1i(loc('ripple'), effect === 'ripple' ? 1 : 0)
      const stops = Object.hasOwn(colors, palette)
        ? colors[palette]
        : colors.aurora
      stops.forEach((hex, i) => {
        const rgb = hex
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16) / 255)
        gl.uniform3fv(loc(['colorA', 'colorB', 'colorC', 'colorD'][i]), rgb)
      })
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.uniform2f(loc('viewportSize'), width, height)
      gl.uniform1f(loc('day'), +isDay)
      gl.uniform1f(loc('particles'), +particles)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      images.forEach((im, i) => {
        if (im) upload(i, im)
      })
      if (gl.getError() !== gl.NO_ERROR) throw Error('Texture upload failed')
    },
    draw(t) {
      gl.uniform1f(progress, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    release() {
      textures.forEach((_, i) => {
        bind(i)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          1,
          1,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null,
        )
      })
    },
    dispose() {
      textures.forEach((x) => gl.deleteTexture(x))
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}
