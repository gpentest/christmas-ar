import * as THREE from 'three';
import { GRADE_GLSL } from './FaceSkin.js';
import { lightUniforms } from './Strands.js';

export const VIEW_H = 10; // la scène fait toujours 10 unités de haut

/** Rendu : caméra orthographique (comme conseillé dans le guide), un seul canvas qui contient vidéo + 3D + effets. */
export class SceneManager {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    if (!gl) throw Object.assign(new Error('WebGL2 indisponible'), { code: 'webgl' });
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'inconnu';
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(this.gpuName);
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = true; this.renderer.setClearColor(0x07140f, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-8, 8, 5, -5, .1, 120); this.camera.position.z = 60;
    this.head = new THREE.Group(); this.scene.add(this.head);
    this.view = { w: 16, h: 9, visibleW: 16, visibleH: VIEW_H, aspect: 16 / 9 };
    this.source = { width: 1280, height: 720 };
    this.pixelRatio = 1; this.maxPixels = 1600 * 900;
    this.bgTexture = null; this.bgSize = [16, 9];
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; this.blank = blank;
    this.bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        uVideo: { value: blank }, uCover: { value: new THREE.Vector2(1, 1) }, uMask: { value: blank }, uUseMask: { value: 0 }, uAlphaMask: { value: 0 },
        uBg: { value: blank }, uBgCover: { value: new THREE.Vector2(1, 1) }, uBgOn: { value: 0 }, uBgBlur: { value: 1.6 }, uLinear: { value: 0 }, uGrinch: { value: 0 }, uJoy: { value: 0 }, uFlash: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uVideo, uMask, uBg; uniform vec2 uCover, uBgCover, uTexel; uniform float uUseMask, uAlphaMask, uBgOn, uBgBlur, uLinear; varying vec2 vUv;
        ${GRADE_GLSL}
        void main(){
          vec2 q = (vUv-.5)*uCover+.5; vec4 v = texture2D(uVideo, q); vec3 c = v.rgb; if (uLinear > .5) c = pow(max(c,0.), vec3(1./2.2));
          if (uAlphaMask > .5) { // mannequin : toile de fond peinte par le shader
            vec2 k = vUv-vec2(.5,.56); vec3 back = mix(vec3(.115,.30,.225), vec3(.022,.078,.058), smoothstep(0.,.75,length(k*vec2(1.15,1.)))); c = mix(back, c, v.a);
          }
          if (uBgOn > .001) {
            float m = v.a;
            if (uUseMask > .5) {
              m = 0.; for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++) m += texture2D(uMask, vec2(q.x, 1.-q.y) + vec2(float(i),float(j))*uTexel*.8).r; m = smoothstep(.35,.78,m/9.);
            } else if (uAlphaMask < .5) m = 1.;
            vec2 b = (vUv-.5)*uBgCover+.5; b.x = 1.-b.x; // la vue est affichée en miroir : le décor reste à l'endroit
            vec3 d = vec3(0.); float w = 0.;
            for (int i=-1;i<=1;i++) for (int j=-1;j<=1;j++){ d += textureLod(uBg, b + vec2(float(i),float(j))*.0016*uBgBlur, uBgBlur).rgb; w += 1.; }
            c = mix(c, mix(d/w, c, m), uBgOn);
          }
          c = grade(c); vec2 e = vUv-.5; c *= 1. - dot(e,e)*(.18+.5*uGrinch);
          gl_FragColor = vec4(c,1.);
        }`,
    }));
    this.bg.frustumCulled = false; this.bg.renderOrder = -100; this.scene.add(this.bg); this.u = this.bg.material.uniforms;
    this.resize();
  }
  setSource(texture, width, height, { linear = false, alpha = false } = {}) {
    this.videoTexture = texture; this.source = { width, height };
    this.u.uVideo.value = texture; this.u.uLinear.value = linear ? 1 : 0; this.u.uAlphaMask.value = alpha ? 1 : 0; this.layout();
  }
  setBackground(tex, size) { if (tex) { this.u.uBg.value = tex; this.bgSize = size; this.layout(); } this.bgTarget = tex ? 1 : 0; }
  resize(w = innerWidth, h = innerHeight) {
    this.css = [w, h]; const dpr = Math.min(devicePixelRatio || 1, this.pixelRatio, Math.sqrt(this.maxPixels / (w * h)));
    this.renderer.setPixelRatio(Math.max(.4, dpr)); this.renderer.setSize(w, h, false); this.layout();
  }
  /** Même calcul que object-fit: cover. */
  layout() {
    const [w, h] = this.css || [16, 9], a = w / h, s = this.source.width / this.source.height, v = this.view;
    v.aspect = a; v.visibleW = VIEW_H * a;
    if (s > a) { v.h = VIEW_H; v.w = VIEW_H * s; } else { v.w = VIEW_H * a; v.h = v.w / s; }
    this.u.uCover.value.set(v.visibleW / v.w, VIEW_H / v.h);
    const b = this.bgSize[0] / this.bgSize[1]; this.u.uBgCover.value.set(b > a ? a / b : 1, b > a ? 1 : b / a);
    Object.assign(this.camera, { left: -v.visibleW / 2, right: v.visibleW / 2, top: VIEW_H / 2, bottom: -VIEW_H / 2 }); this.camera.updateProjectionMatrix();
    const px = this.renderer.getDrawingBufferSize(this._sz ||= new THREE.Vector2()); lightUniforms.uPx.value = VIEW_H / px.y; this.pxH = px.y;
  }
  setPose(pose) { this.head.position.copy(pose.position); this.head.quaternion.copy(pose.quaternion); this.head.scale.setScalar(pose.scale); }
  render() { this.u.uBgOn.value += ((this.bgTarget || 0) - this.u.uBgOn.value) * .15; this.renderer.render(this.scene, this.camera); }
  /** Rendu haute résolution pour la photo, renvoyé dans un canvas 2D indépendant. */
  capture(height) {
    const [w, h] = this.css, H = height, W = Math.round(H * w / h), out = document.createElement('canvas'); out.width = W; out.height = H;
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.layout(); this.u.uBgOn.value = this.bgTarget || 0;
    this.renderer.render(this.scene, this.camera); out.getContext('2d').drawImage(this.renderer.domElement, 0, 0); this.resize(w, h);
    return out;
  }
}
