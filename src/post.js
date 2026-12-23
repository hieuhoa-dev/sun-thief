// The "print shop": one set of plates, six ways to develop it.
import * as THREE from 'three';
import { NOISE, PANEL } from './gbuffer.js';
export const STYLE = { POSTER: 0, INK: 1, RISO: 2, CHART: 3, PAINT: 4, FLASH: 5, VOID: 6 };

const FS = /* glsl */`
precision highp float; layout(location=0) out vec4 o;
uniform sampler2D tA,tN,tL,tB; uniform vec2 uRes; uniform float uT,uT12,uPx; uniform mat4 uCamW; uniform vec2 uProj; uniform vec3 uCamP;
uniform int uRole,uPIdx; uniform float uW; uniform int uWT; uniform vec2 uWC; uniform float uWSeed;
uniform vec3 uShade,uFog,uRim,uLine,uOrbC; uniform float uFogD,uFogM;
uniform float uSpeed; uniform vec2 uVP; uniform vec2 uOrbS; uniform float uOrbV,uSunBurst,uFlashInv,uGlow;
uniform int uPanels; uniform vec3 uPanelIn; 
${NOISE}${PANEL}
struct S{vec3 a;vec3 n;float z;float L;float g;float e;int id;};
S get(vec2 uv){ S s; uv=clamp(uv,vec2(.0005),vec2(.9995)); s.a=texture(tA,uv).rgb; vec4 n=texture(tN,uv); s.n=n.xyz; s.z=n.w; vec4 l=texture(tL,uv); s.L=l.r; s.g=l.g; s.e=l.b; s.id=int(l.a*15.+.5); return s; }
float halo(vec2 uv,float r){ float m=0.; for(int i=0;i<10;i++){ float a=float(i)*.6283; float id=texture(tL,uv+vec2(cos(a),sin(a))*r/uRes).a*15.; if(abs(id-3.)<.4||abs(id-6.)<.4) m=1.; } return m; }
float seed12(){ return floor(uT*12.); }
// silhouettes from the 2nd derivative of 1/z (planes stay clean), creases from normals
vec2 edges(vec2 uv,float w){
  vec2 px=w/uRes; vec4 c=texture(tN,uv); float ic=1./c.w; float id=texture(tL,uv).a; float sil=0.,cr=0.,mz=c.w; if(abs(id-.6)<.02||abs(id-.4)<.02||abs(id-.533)<.02) return vec2(0.);
  for(int i=0;i<4;i++){ vec2 d=i==0?vec2(1,0):i==1?vec2(0,1):i==2?vec2(.7,.7):vec2(.7,-.7); d*=px;
    vec4 a=texture(tN,uv+d),b=texture(tN,uv-d); float A=texture(tL,uv+d).a,B=texture(tL,uv-d).a; if(abs(A-.6)<.02){a=c;A=id;} if(abs(B-.6)<.02){b=c;B=id;} float ia=1./a.w,ib=1./b.w; mz=min(mz,min(a.w,b.w));
    sil=max(sil,abs(ia+ib-2.*ic)/max(max(ia,ib),ic)); 
    float da=abs(A-id)+abs(B-id); sil=max(sil,step(.03,da)*.5);
    cr=max(cr,1.-dot(a.xyz,b.xyz)); }
  return vec2(smoothstep(.05,.16,sil),smoothstep(.45,.95,cr))*vec2(1.,smoothstep(420.,60.,mz));
}
vec2 boil(vec2 uv,float f,float a){ float s=seed12()*7.13; vec2 q=uv*uRes/uPx*f; return uv+(vec2(vn(q+s),vn(q+s+41.))-.5)*a*uPx/uRes; }
float grainBrush(vec2 uv,float ang){ vec2 q=uv*uRes/uPx; float c=cos(ang),s=sin(ang); q=mat2(c,-s,s,c)*q; return vn(q*vec2(.012,.11)+7.)*.6+vn(q*vec2(.03,.34))*.4; }
float paper(vec2 uv){ vec2 q=uv*uRes/uPx; return vn(q*.55)*.5+vn(q*1.3+9.)*.5; }
vec3 sat(vec3 c,float k){ return mix(vec3(dot(c,vec3(.3,.59,.11))),c,k); }

// ---- shared cel colour
vec3 cel(S g,vec2 uv,float br){
  if(g.id==0) return g.a;
  vec3 c=g.a; if(g.id!=6&&g.id!=9){
    float t=g.L+(br-.5)*.13; float k1=smoothstep(.52,.545,t),k2=smoothstep(.80,.83,t);
    vec3 sh=c*uShade; if(g.id==1) sh=mix(sh,uShade,.35);
    c=mix(sh,c,k1); c=mix(c,min(mix(c,uRim,.22)*1.07,vec3(1.)),k2);
    c=mix(c,sh*.86,smoothstep(.24,.2,t)*.6);
    float gl=floor(clamp(g.g+(br-.5)*.1,0.,1.)*4.+.25)/4.; c+=(g.a*.75+.25)*uOrbC*gl*.9;
    float rim=smoothstep(.62,.8,1.-abs(g.n.z))*step(.52,g.L); c=mix(c,uRim,rim*(g.id==1?.45:.3));
    c=mix(c,g.a*1.1,g.e);
  }
  float f=(1.-exp(-g.z/uFogD))*uFogM; f=mix(f,floor(f*6.+br)/6.,.6); if(g.id==6||g.id==3) f*=.35; return mix(c,uFog,clamp(f,0.,1.));
}
float streaks(vec2 uv,float dens,float r0){ // comic speed lines about the vanishing point
  vec2 d=(uv-uVP)*vec2(uRes.x/uRes.y,1.); float r=length(d),a=atan(d.y,d.x); float k=0.;
  for(int i=0;i<2;i++){ float n=floor(dens*max(1.,2.6*length(uVP-.5))*(i==0?1.:2.3)); float c=a/6.2832*n,q=floor(c); float h=h21(vec2(q,seed12()+float(i)*9.)); float w=(.10+.32*h21(vec2(q,3.+seed12())))*smoothstep(r0*.6,1.6,r); 
    k=max(k,step(.62,h)*smoothstep(w,w*.75,abs(fract(c)-.5))*smoothstep(r0+h*.35,r0+.35+h*.4,r)); } return k; }

vec3 poster(vec2 uv){
  vec2 q=boil(uv,.03,1.6); S g=get(q); float br=grainBrush(uv,.5); vec3 c=cel(g,uv,br);
  if(g.id==0){ c+=(br-.5)*.045; }
  float zf=clamp(60./g.z,.25,1.); vec2 e=edges(q,uPx*(.7+1.1*zf)*(.55+.9*vn(uv*uRes/uPx*.02))); 
  vec3 ln=mix(uLine,uFog*.6,1.-exp(-g.z/uFogD)); float el=max(e.x*mix(.35,.95,zf),e.y*.6*zf); if(g.id==0) el*=zf; c=mix(c,ln*mix(vec3(.6),vec3(1.),g.a),el);
  c+=texture(tB,uv).rgb*uGlow; c=mix(c,vec3(1.,.97,.88),streaks(uv,46.,.55)*uSpeed*.75);
  c*=.95+.09*paper(uv); return c; }

vec3 ink(vec2 uv){
  vec2 q=boil(uv,.022,3.4); S g=get(q); vec2 p=uv*uRes/uPx; float pa=paper(uv); vec3 pap=vec3(.955,.95,.925)-.05*pa; vec3 blk=vec3(.07,.055,.09);
  float lum=dot(g.a,vec3(.35,.5,.15)); float br=grainBrush(uv,.9); float far=1.-exp(-g.z/260.);
  float v; if(g.id==0){ float w=fbm(uv*vec2(3.2,5.)+3.); v=1.-.30*smoothstep(.45,.75,w)*smoothstep(.2,1.,uv.y); }
  else { float t=g.L+(br-.5)*.2; v=mix(.18,1.,smoothstep(.40,.44,t)); v=mix(v,.62,(1.-smoothstep(.60,.64,t))*step(.42,t)); if(g.id==1) v=mix(v,1.,.55); else v*=mix(.42,1.,smoothstep(.12,.62,lum)); v=mix(v,1.,far*.8); }
  // dry brush solids, hatch in the mids
  float solid=smoothstep(.30,.24,v+(br-.5)*.28); float h1=abs(fract((p.x+p.y*1.1)/7.+vn(p*.02)*.7)-.5)*2.,h2=abs(fract((p.x*1.1-p.y)/7.+vn(p*.02+5.)*.7)-.5)*2.;
  float ht=smoothstep(.88,.62,v); float hat=step(1.-ht*.42,h1); hat=max(hat,step(1.-smoothstep(.55,.3,v)*.4,h2)); if(g.id==0) hat=0.;
  vec3 c=mix(pap,pap*vec3(.70,.71,.76),g.id==0?1.-v:smoothstep(.95,.4,v)*.35); c=mix(c,blk,clamp(solid+hat*.86,0.,1.));
  if(g.id==3){ S h=g; h.L=min(1.,g.L+.2); c=cel(h,uv,br); }                                  // the thief keeps his colour
  if(g.id==6) c=g.e<.1?blk:mix(vec3(.96,.30,.10),vec3(1.,.80,.22),step(.8,g.a.g)); 
  if(g.id==5||g.id==4){ float r=smoothstep(.25,.45,g.a.r-g.a.g)*smoothstep(.5,.3,g.a.b); c=mix(c,mix(vec3(.52,.06,.07),vec3(.89,.16,.10),step(.5,g.L)),r); }
  float zf=clamp(70./g.z,.15,1.); float nz=vn(p*.035+seed12()*3.); vec2 e=edges(q,uPx*(1.+2.6*zf)*(.35+1.2*nz)); c=mix(c,blk,max(e.x*mix(.4,1.,zf),e.y*.85*zf)*smoothstep(.05,.3,nz+.2));
  if(g.id!=3&&g.id!=6&&g.id!=7) c=mix(c,vec3(.985,.98,.96),halo(q,uPx*4.2));
  float od=length((uv-uOrbS)*vec2(uRes.x/uRes.y,1.)); if(g.id!=3&&g.id!=6) c=mix(c,c*vec3(1.,.62,.36),smoothstep(.17,.05,od+.03*nz)*uOrbV*.75);
  float sp=step(.985,vn(p*.09+30.))*step(.6,vn(p*.011+70.)); c=mix(c,blk,sp*.8);
  c=mix(c,blk,streaks(uv,70.,.5)*uSpeed*.9); return c; }

vec3 risoBase(vec2 uv,out S g){ g=get(uv); vec3 c=cel(g,uv,.5); if(g.id==0) c=floor(c*7.+.5)/7.; return c; }
float dots(vec2 p,float ang,float s,float v){ float c=cos(ang),k=sin(ang); p=mat2(c,-k,k,c)*p/s; vec2 f=fract(p)-.5; float r=sqrt(clamp(v,0.,1.))*.74; return smoothstep(r+.09,r-.09,length(f)); }
vec3 riso(vec2 uv){
  vec2 p=uv*uRes/uPx; vec2 px=uPx/uRes; S g,g2; vec2 q=boil(uv,.02,1.5);
  vec3 a=risoBase(q,g), b=risoBase(q+vec2(3.2,-1.6)*px,g2), c3=risoBase(q+vec2(-2.4,2.6)*px,g2);
  float P=1.-b.g,B=1.-a.r,Y=1.-c3.b; float K=min(P,B)*.35; P=pow(clamp(P,0.,1.),1.15); B=pow(clamp(B,0.,1.),1.05); Y=pow(clamp(Y,0.,1.),.9);
  float n=.93+.12*vn(p*.9); 
  float dp=mix(dots(p,.26,6.5,P),step(.5,P),smoothstep(.72,.86,P)),db=mix(dots(p,1.31,6.5,B),1.,smoothstep(.80,.92,B)),dy=mix(dots(p,.0,6.5,Y),1.,smoothstep(.55,.7,Y));
  vec3 c=vec3(.975,.955,.915); c*=mix(vec3(1),vec3(1.,.87,.13),dy*n*.95); c*=mix(vec3(1),vec3(1.,.27,.50),dp*n*.92); c*=mix(vec3(1),vec3(.05,.40,.74),db*n*.93);
  float zf=clamp(70./g.z,.2,1.); vec2 e=edges(q+vec2(1.2,.8)*px,uPx*(1.+1.8*zf)); c=mix(c,vec3(.10,.09,.33),max(e.x*mix(.45,1.,zf),e.y*.8*zf)*.95);
  if(g.id==6) c=mix(c,vec3(1.,.90,.22),.75); else if(g.id!=3&&g.id!=7) c=mix(c,vec3(.985,.97,.93),halo(q,uPx*3.6));
  c=mix(c,vec3(.98,.96,.91),streaks(uv,40.,.5)*uSpeed*.95); c*=.96+.08*vn(p*1.7); return c; }

float iso(float v,float w){ float f=fract(v),d=min(f,1.-f)/max(fwidth(v),1e-4); return smoothstep(w+.6,w-.4,d)*smoothstep(.75,.35,fwidth(v)); }
vec3 chart(vec2 uv){ // engraved star atlas: gold hairlines on midnight
  S g=get(uv); vec2 p=uv*uRes/uPx,ndc=uv*2.-1.; vec3 vr=vec3(ndc.x/uProj.x,ndc.y/uProj.y,-1.); vec3 rd=normalize(mat3(uCamW)*vr); vec3 wp=uCamP+mat3(uCamW)*vr*g.z;
  vec3 gold=vec3(.98,.80,.42),ivory=vec3(.95,.94,.88); vec3 bg=mix(vec3(.018,.035,.115),vec3(.045,.085,.23),smoothstep(1.1,.1,length(uv-.5)))*(.9+.25*fbm(uv*4.)); vec3 c=bg; float vis=exp(-g.z/420.);
  if(g.id==0){
    float az=atan(rd.x,-rd.z),el=asin(clamp(rd.y,-1.,1.)); float gr=max(iso(az*24./6.2832,.55),iso(el*24./6.2832,.55)); c+=gold*gr*.17; c+=gold*iso(el*4./6.2832+.125,.8)*.25;
    vec2 cell=vec2(az*9.,el*10.); vec2 i0=floor(cell); float ln=0.,st=0.;
    vec2 pts[9]; int k=0; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 i=i0+vec2(x,y); pts[k]=i+.15+.7*h22(i); float d=length((cell-pts[k])*vec2(cos(el),1.)); float m=pow(h21(i+5.),4.); float r=.02+.05*m; float tw=.7+.3*sin(uT*5.+m*60.);
      vec2 dd=abs(cell-pts[k]); float star=smoothstep(r,r*.4,d)+smoothstep(.012,.0,min(dd.x,dd.y))*smoothstep(r*5.,0.,d)*step(.25,m); st=max(st,star*tw); k++; }
    for(int j=0;j<9;j++) if(j!=4&&h21(i0+float(j)*1.7)>.80){ vec2 a=pts[4],b=pts[j],pa=cell-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); ln=max(ln,smoothstep(.014,.004,length(pa-ba*h))*step(.09,h)*step(h,.91)); }
    c+=ivory*st+gold*ln*.42; float mw=fbm(vec2(az*3.-el*2.,el*5.+az)); vec2 dp=floor(p/2.2); c+=ivory*step(.985-.10*smoothstep(.5,.75,mw),h21(dp))*.4;
  } else if(g.id==3||g.id==6){ c=cel(g,uv,.5); if(g.id==3) c=mix(c*.8,c,g.g+.3); c=mix(c,gold,edges(uv,uPx*1.1).x*.9); }
  else {
    vec3 tint=g.id==4||g.id==5?ivory:gold; c=bg*mix(.35,.9,g.L);
    if(g.id==1){ float ct=max(iso(wp.y/3.4,.5),iso(wp.y/17.,.95)); c+=tint*ct*.55*vis*mix(.3,1.,g.L); }
    else if(g.id==4||g.id==5){ float t=g.L*.75+.12; float lum=dot(g.a,vec3(.35,.5,.15)); c=mix(bg*.45,g.a*vec3(.55,.6,.8)*.55,.55); float hh=abs(fract((p.x*.6+p.y)/4.2)-.5)*2.; c=c*1.5+tint*step(1.-t*lum*.95,hh)*.42; }
    else { c+=tint*(.10+.26*step(.5,g.L)+.25*step(.78,g.L)); if(g.id==8) c=ivory*.95; }
    float hk=abs(fract((p.x-p.y)/5.)-.5)*2.; if(g.id==2||g.id==1) c+=tint*step(.80,hk)*smoothstep(.66,.85,g.L)*.16*vis;
    vec3 warm=mix(g.a,vec3(1.),.2)*vec3(1.,.72,.34); c+=warm*floor(g.g*5.+.3)/5.*.95;
    vec2 e=edges(uv,uPx*1.05); c=mix(c,tint*(.45+.55*vis),max(e.x,e.y*.65*vis)*(g.id==1?.35+.6*vis:.95));
  }
  c+=texture(tB,uv).rgb*vec3(1.,.8,.5)*uGlow*1.2; c=mix(c,gold,streaks(uv,60.,.6)*uSpeed*.55); 
  vec2 b=abs(uv-.5)*2.; return c*mix(1.,.72,smoothstep(.7,1.2,length(b))); }

vec3 strokeCol(vec2 uv,out S g){ g=get(uv); return cel(g,uv,.5)+texture(tB,uv).rgb*uGlow*.6; }
vec3 paintBase(vec2 uv,out S g){ g=get(uv); vec3 c=cel(g,uv,.5); vec2 e=edges(uv,uPx*1.6); c=mix(c,c*vec3(.42,.36,.55),e.x*.5*step(1.,float(g.id))); return c+texture(tB,uv).rgb*uGlow*.6; }
vec3 paint(vec2 uv){ // impasto: three passes of loaded strokes, each sampling one colour
  vec2 p=uv*uRes/uPx; S g0; vec3 col=paintBase(uv,g0)*.96; float hgt=.4; float fr=floor(uT*8.);
  for(int l=0;l<3;l++){ float s=l==0?40.:(l==1?21.:11.); vec2 id0=floor(p/s); float best=-1.; vec3 bc=vec3(0); float bh=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 i=id0+vec2(x,y); vec2 h=h22(i+float(l)*37.+(l==2?fr*3.:floor(fr*.5))*vec2(1.7,.9)*(l==0?0.:1.)); float pr=h21(i*1.3+float(l)*11.); if(pr<best) continue;
      vec2 ctr=(i+h)*s; vec2 cu=ctr*uPx/uRes; S g; vec3 k=strokeCol(cu,g); if(l==2&&g.id==0&&pr<.72) continue; if(l==0&&(g.id==3||g.id==5||g.id==6)) continue;
      float an; if(g.id==0){ vec2 q=(cu-uOrbS)*vec2(uRes.x/uRes.y,1.); an=atan(q.y,q.x)+1.57+.9*sin(length(q)*9.-uT*.8)+(vn(cu*5.+uT*.05)-.5)*2.6; } else { an=atan(g.n.y,g.n.x)+1.57+(h.x-.5)*.7; if(g.id==1) an+=(vn(cu*9.)-.5)*1.4; }
      vec2 d=p-ctr; float c=cos(an),sn=sin(an); d=vec2(c*d.x+sn*d.y,-sn*d.x+c*d.y); vec2 hf=vec2(.86,.27)*s; float br=vn(vec2(d.x*.05,d.y*(l==2?1.4:.75))+h*50.); 
      float a=smoothstep(1.,.86,max(abs(d.x)/hf.x+(br-.5)*.5,abs(d.y)/hf.y)); if(a<.5) continue;
      best=pr; bc=k*(.91+.18*h.y)+(h.x-.5)*vec3(.055,.0,-.06); bc=mix(bc,bc*(.84+.32*br),.7); bh=br*(1.-abs(d.y)/hf.y*.6); }
    if(best>=0.){ col=bc; hgt=bh; } }
  if(g0.id==3||g0.id==5||g0.id==6||g0.id==8) col=mix(col,paintBase(uv,g0),.68); else if(g0.id==4||g0.id==7) col=mix(col,paintBase(uv,g0),.42); col*=.93+.17*hgt; col=mix(col,vec3(1.,.97,.86),streaks(uv,30.,.6)*uSpeed*.5); return col; }

vec3 flash(vec2 uv){ // two-tone impact frame
  S g=get(boil(uv,.05,5.)); vec2 e=edges(uv,uPx*1.8); float v=g.id==0?1.:step(.5,g.L); if(g.id==4) v*=.0; if(g.id==3||g.id==6) v=0.; v=mix(v,1.-v,max(e.x,e.y)); vec2 d=(uv-uVP)*vec2(uRes.x/uRes.y,1.); float r=length(d),a=atan(d.y,d.x); float sp=step(.52,h21(vec2(floor(a*30.),seed12())))*step(.32+.3*h21(vec2(floor(a*30.),2.)),r); v=mix(v,1.-v,sp*step(float(g.id),1.5));
  if(uFlashInv>.5) v=1.-v; vec3 c=mix(vec3(.06,.03,.12),vec3(1.,.985,.95),v); if(g.id==6) c=vec3(1.,.25,.12); return c; }
vec3 voidS(vec2 uv){ S g=get(uv); vec3 c=vec3(.012,.010,.03)*(1.+paper(uv)); if(g.id==6) c=g.a; c+=texture(tB,uv).rgb*uGlow; vec2 d=(uv-uOrbS)*vec2(uRes.x/uRes.y,1.); float r=length(d); if(g.id!=0&&g.id!=6) c+=g.a*vec3(1.,.66,.36)*floor(g.g*7.+.5)/7.*2.6; return c; }

// one program per art style; the others are compiled out
vec3 dev(vec2 uv){
#if STYLE==0
  return poster(uv);
#elif STYLE==1
  return ink(uv);
#elif STYLE==2
  return riso(uv);
#elif STYLE==3
  return chart(uv);
#elif STYLE==4
  return paint(uv);
#elif STYLE==5
  return flash(uv);
#else
  return voidS(uv);
#endif
}

void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float asp=uRes.x/uRes.y; vec3 c; bool solid=false;
  if(uPanels>0){
    float x=uv.x+(uv.y-.5)*uPanelB.z; int p=panelAt(uv); if(p!=uPIdx) discard; float pin=p==0?uPanelIn.x:(p==1?uPanelIn.y:uPanelIn.z);
    float edge=min(abs(x-uPanelB.x),abs(x-uPanelB.y))*uRes.x/uPx; float cov=p==1?1.-uv.y:uv.y;
    if(pin<=0.||cov>=pin||edge<=5.){ solid=true; c=vec3(.07,.05,.12); }
  } else if(uRole>0){ // a wipe is two passes that share one torn edge
    vec2 d=(uv-uWC)*vec2(asp,1.); float f,b; vec3 bc; float s=uWSeed;
    if(uWT==0){ float a=atan(d.y,d.x); float sp=pow(vn(vec2(a*3.2,s)),2.)*.8+fbm(d*5.+s)*.35; f=length(d)/(1.+sp*1.1)-uW*uW*2.2-uW*.12; b=.035*(1.+2.*vn(uv*30.)); bc=vec3(.07,.05,.09); }       // ink blot
    else { float t=uv.x+(uv.y-.5)*.35+(fbm(uv*vec2(7.,13.)+s)-.45)*.12+(vn(uv*110.)-.5)*.012; f=t-(uW*1.5-.25); b=.022+.03*vn(uv*vec2(20.,44.)+s); bc=vec3(.98,.965,.93)-.07*vn(uv*300.); }             // torn paper
    bool isB=f<-b; if(isB!=(uRole==2)) discard; if(!isB&&f<0.){ solid=true; c=bc; }
  }
  if(!solid) c=dev(uv);
  if(uSunBurst>0.){ vec2 d=(uv-uOrbS)*vec2(asp,1.); float r=length(d),a=atan(d.y,d.x); float ry=step(.5,fract(a/6.2832*18.+uT*.12+.03*sin(r*20.))); float k=smoothstep(uSunBurst*2.6,uSunBurst*2.6-.5,r); c=mix(c,mix(vec3(1.,.80,.30),vec3(1.,.96,.78),ry),k*smoothstep(0.,.15,uSunBurst)*(1.-smoothstep(.55,1.,uSunBurst))); }
  o=vec4(clamp(c,0.,1.),1.); }`;

const FINAL = /* glsl */`
precision highp float; layout(location=0) out vec4 o; uniform sampler2D t; uniform vec2 uRes; uniform float uT,uFade,uAb,uPx; uniform vec3 uFadeC; ${NOISE}
float l(vec3 c){return dot(c,vec3(.3,.59,.11));}
void main(){ vec2 p=1./uRes,uv=gl_FragCoord.xy*p; vec3 m=texture(t,uv).rgb;
  float a=l(texture(t,uv+vec2(-1,-1)*p).rgb),b=l(texture(t,uv+vec2(1,-1)*p).rgb),c=l(texture(t,uv+vec2(-1,1)*p).rgb),d=l(texture(t,uv+vec2(1,1)*p).rgb),e=l(m);
  float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d))); vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float rd=max((a+b+c+d)*.03,.008); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-6.,6.)*p;
  vec3 A=.5*(texture(t,uv+dir*(-1./6.)).rgb+texture(t,uv+dir/6.).rgb),B=A*.5+.25*(texture(t,uv-dir*.5).rgb+texture(t,uv+dir*.5).rgb); float lb=l(B); vec3 k=(lb<mn||lb>mx)?A:B;
  if(uAb>0.){ vec2 q=(uv-.5)*uAb*.02; k.r=texture(t,uv+q).r; k.b=texture(t,uv-q).b; }
  vec2 v=(uv-.5)*vec2(1.,.9); k*=1.-.42*smoothstep(.42,.86,length(v)); k+=(h21(gl_FragCoord.xy+fract(uT)*91.)-.5)*.035; k=mix(k,uFadeC,uFade); o=vec4(k,1.); }`;
const BLUR = /* glsl */`precision highp float; layout(location=0) out vec4 o; uniform sampler2D t,tL; uniform vec2 uD; uniform int uX; in vec2 vUv;
void main(){ if(uX==1){ vec3 s=vec3(0); for(int i=0;i<4;i++){ vec2 q=vUv+(vec2(i&1,i>>1)-.5)*uD; vec4 l=texture(tL,q); s+=texture(t,q).rgb*l.b*l.b; } o=vec4(s*.25,1.); return; }
 vec3 s=vec3(0); float w=0.; for(int i=-6;i<=6;i++){ float k=exp(-float(i*i)/14.); s+=texture(t,vUv+uD*float(i)).rgb*k; w+=k; } o=vec4(s/w,1.); }`;

export class Print {
  constructor(r) {
    this.r = r; const V = t => ({ value: t });
    this.u = { tA: V(null), tN: V(null), tL: V(null), tB: V(null), uRes: V(new THREE.Vector2()), uT: V(0), uT12: V(0), uPx: V(1), uCamW: V(new THREE.Matrix4()), uProj: V(new THREE.Vector2()), uCamP: V(new THREE.Vector3()), uRole: V(0), uPIdx: V(0), uW: V(0), uWT: V(0), uWC: V(new THREE.Vector2(.5, .5)), uWSeed: V(1), uShade: V(new THREE.Color()), uFog: V(new THREE.Color()), uRim: V(new THREE.Color()), uLine: V(new THREE.Color()), uOrbC: V(new THREE.Color()), uFogD: V(600), uFogM: V(1), uSpeed: V(0), uVP: V(new THREE.Vector2(.5, .5)), uOrbS: V(new THREE.Vector2(.5, .5)), uOrbV: V(0), uSunBurst: V(0), uFlashInv: V(0), uGlow: V(1), uPanels: V(0), uPanelIn: V(new THREE.Vector3()), uPanelB: V(new THREE.Vector4()) };
    const mk = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: fs, depthTest: false, depthWrite: false });
    this.dev = Object.values(STYLE).map(k => mk(`#define STYLE ${k}\n` + FS, this.u)); this.main = this.dev[0]; this.f = { t: V(null), uRes: this.u.uRes, uT: this.u.uT, uFade: V(0), uFadeC: V(new THREE.Color(0, 0, 0)), uAb: V(0), uPx: this.u.uPx }; this.final = mk(FINAL, this.f);
    this.b = { t: V(null), tL: V(null), uD: V(new THREE.Vector2()), uX: V(0) }; this.blur = mk(BLUR, this.b);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.main); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.cam = new THREE.Camera();
    const o = { depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(4, 4, o); this.b1 = new THREE.WebGLRenderTarget(4, 4, o); this.b2 = new THREE.WebGLRenderTarget(4, 4, o);
  }
  size(w, h) { this.u.uRes.value.set(w, h); this.u.uPx.value = h / 720; this.rt.setSize(w, h); this.b1.setSize(w >> 2, h >> 2); this.b2.setSize(w >> 2, h >> 2); }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  // jobs: [style, role, panel]
  render(plates, jobs) {
    const T = plates.rt.textures, u = this.u, b = this.b; u.tA.value = T[0]; u.tN.value = T[1]; u.tL.value = T[2];
    const w = this.b1.width, h = this.b1.height; b.uX.value = 1; b.t.value = T[0]; b.tL.value = T[2]; b.uD.value.set(.5 / w, .5 / h); this.pass(this.blur, this.b1); b.uX.value = 0; b.tL.value = null;
    for (const k of [1, 2.6]) { b.t.value = this.b1.texture; b.uD.value.set(k / w, 0); this.pass(this.blur, this.b2); b.t.value = this.b2.texture; b.uD.value.set(0, k / h); this.pass(this.blur, this.b1); }
    u.tB.value = this.b1.texture; jobs.forEach(([k, role, pi], i) => { u.uRole.value = role; u.uPIdx.value = pi || 0; this.r.autoClear = !i; this.pass(this.dev[k], this.rt); }); this.r.autoClear = true; this.f.t.value = this.rt.texture; this.pass(this.final, null);
  }
}
