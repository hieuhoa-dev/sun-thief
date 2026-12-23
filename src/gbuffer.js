// Deferred "ink-plate" renderer: geometry never decides how it looks. It writes albedo,
// normal/depth and light into three plates, and post.js develops them in any art style.
import * as THREE from 'three';
export const ID = { SKY: 0, CLOUD: 1, ROCK: 2, HERO: 3, BODY: 4, MASK: 5, GLOW: 6, BRASS: 7, BIRD: 8, WIND: 9, LEAF: 10 };

export const G = { // shared by every material
  uSun: { value: new THREE.Vector3(0, .3, -1) }, uOrb: { value: new THREE.Vector3() }, uOrbI: { value: 1 }, uOrbR: { value: 14 },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 1 },
  uPanel: { value: -1 }, uPanelB: { value: new THREE.Vector4(.33, .67, .16, 0) }, uRes: { value: new THREE.Vector2() },
  uT: { value: 0 }, uT12: { value: 0 },
};
export const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;
export const PANEL = /* glsl */`
uniform vec4 uPanelB;
int panelAt(vec2 uv){ float x=uv.x+(uv.y-.5)*uPanelB.z; return x<uPanelB.x?0:(x<uPanelB.y?1:2); }
`;

export function gmat({ color = '#ffffff', id = 0, emi = 0, vcol = false, side = THREE.FrontSide, uniforms = {}, decl = '', vdecl = '', local = '', world = '', surface = '', depthWrite = true, depthTest = true } = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side, vertexColors: vcol, depthWrite, depthTest,
    uniforms: { ...G, uColor: { value: new THREE.Color(color) }, uId: { value: id }, uEmi: { value: emi }, ...uniforms },
    vertexShader: /* glsl */`
      uniform float uT,uT12; out vec3 vN,vW,vC,vP; out vec2 vUv; out float vZ; ${vdecl}
      void main(){
        vec3 p=position,n=normal; vUv=uv; vC=vec3(1.); vP=position;
        #ifdef USE_COLOR
          vC=color;
        #endif
        mat4 M=modelMatrix;
        #ifdef USE_INSTANCING
          M=modelMatrix*instanceMatrix;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC*=instanceColor;
        #endif
        ${local}
        vec4 w=M*vec4(p,1.); mat3 m3=mat3(M);
        vec3 s2=vec3(dot(m3[0],m3[0]),dot(m3[1],m3[1]),dot(m3[2],m3[2]))+1e-9;
        vec3 N=normalize(m3*(n/s2)+1e-9);
        ${world}
        vW=w.xyz; vN=N; vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: /* glsl */`
      precision highp float; precision highp sampler2DShadow;
      layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oL;
      in vec3 vN,vW,vC,vP; in vec2 vUv; in float vZ;
      uniform vec3 uColor,uSun,uOrb; uniform float uId,uEmi,uOrbI,uOrbR,uT,uT12,uShadowOn; uniform int uPanel; uniform vec2 uRes;
      uniform sampler2D uShadow; uniform mat4 uShadowM;
      ${NOISE}${PANEL}${decl}
      float shadow(vec3 p,vec3 n){
        if(uShadowOn<.5) return 1.;
        vec4 q=uShadowM*vec4(p+n*.35,1.); vec3 c=q.xyz*.5+.5;
        if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))) return 1.;
        float s=0.; vec2 e=vec2(1./2048.);
        for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*1.4; s+=step(c.z-.0012,texture(uShadow,c.xy+o*e).r); }
        return s*.25;
      }
      void main(){
        if(uPanel>=0 && panelAt(gl_FragCoord.xy/uRes)!=uPanel) discard;
        vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
        vec3 alb=uColor*vC; float emi=uEmi,id=uId,z=vZ,Lmul=1.,spec=0.; bool lit=true;
        ${surface}
        float L=1.,g=0.;
        if(lit){
          L=dot(N,uSun)*.5+.5; float s=shadow(vW,N); L=min(L*Lmul,mix(.34,1.,s));
          vec3 d=uOrb-vW; float r=length(d); g=uOrbI/(1.+r*r/(uOrbR*uOrbR))*clamp(dot(N,d/r)*.6+.4,0.,1.);
        }
        oA=vec4(alb,1.); oN=vec4(normalize(mat3(viewMatrix)*N),z); oL=vec4(L,clamp(g,0.,1.),emi,id/15.);
      }`,
  });
}

export class Plates {
  constructor(w, h) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { count: 3, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false });
    this.rt.textures[1].type = THREE.HalfFloatType;
    this.rt.textures[0].minFilter = this.rt.textures[0].magFilter = THREE.LinearFilter;
    const S = 2048; // sun shadow, only for "caster" layer 1
    this.shadow = new THREE.WebGLRenderTarget(S, S, { depthTexture: new THREE.DepthTexture(S, S, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lc = new THREE.OrthographicCamera(-95, 95, 95, -95, 1, 700); this.lc.layers.set(1);
    this.over = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    G.uShadow.value = this.shadow.depthTexture;
  }
  size(w, h) { this.rt.setSize(w, h); G.uRes.value.set(w, h); }
  drawShadow(r, scene, focus, sun) {
    this.lc.position.copy(focus).addScaledVector(sun, 330); this.lc.up.set(0, 1, .01); this.lc.lookAt(focus); this.lc.updateMatrixWorld();
    G.uShadowM.value.multiplyMatrices(this.lc.projectionMatrix, this.lc.matrixWorldInverse);
    scene.overrideMaterial = this.over; r.setRenderTarget(this.shadow); r.clear(); r.render(scene, this.lc); scene.overrideMaterial = null;
  }
}
