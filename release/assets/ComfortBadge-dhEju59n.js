import{d as A,c as G,a as I,n as R,e as N,o as B,_ as S,k as q,l as ne,Y as le,v as ie,Z as ce,b as fe}from"./index-B5H1ieBs.js";const de=A({__name:"MilestoneBadge",props:{size:{default:"md"},animated:{type:Boolean,default:!0}},setup(t){const l=t,e=G(()=>{switch(l.size){case"sm":return"h-6 w-6";case"md":return"h-9 w-9";case"lg":return"h-14 w-14";case"xl":return"h-[72px] w-[72px]"}});return(o,r)=>(B(),I("span",{class:R(["milestone-badge inline-flex shrink-0 items-center justify-center",[e.value,t.animated?"is-animated":""]]),"aria-hidden":"true"},[...r[0]||(r[0]=[N('<svg viewBox="0 0 64 64" fill="none" class="badge-svg h-full w-full overflow-visible" data-v-e0ea0e54><g class="rays stroke-primary-300" stroke-width="1.5" stroke-linecap="round" data-v-e0ea0e54><path d="M32 1.5v3.5" data-v-e0ea0e54></path><path d="M15 8.5l2.4 2.4" data-v-e0ea0e54></path><path d="M49 8.5l-2.4 2.4" data-v-e0ea0e54></path><path d="M5 28h3" data-v-e0ea0e54></path><path d="M56 28h3" data-v-e0ea0e54></path></g><path d="M24 40 18 59l8-4 4 7 5-22Z" class="fill-primary-500" data-v-e0ea0e54></path><path d="M40 40 46 59l-8-4-4 7-5-22Z" class="fill-primary-400" data-v-e0ea0e54></path><circle cx="32" cy="28" r="23" class="fill-primary-100 stroke-primary-300" stroke-width="1.5" data-v-e0ea0e54></circle><circle cx="32" cy="28" r="18.5" class="stroke-primary-200" stroke-width="1" stroke-dasharray="1.5 2.6" data-v-e0ea0e54></circle><circle cx="32" cy="28" r="15" class="fill-primary-600" data-v-e0ea0e54></circle><path d="m25 28.5 4.8 4.8L40 23" class="stroke-white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" data-v-e0ea0e54></path><g class="sparkle sparkle-1" data-v-e0ea0e54><path d="M53 8l1.7 4.3L59 14l-4.3 1.7L53 20l-1.7-4.3L47 14l4.3-1.7Z" class="fill-clay-300" data-v-e0ea0e54></path></g><g class="sparkle sparkle-2" data-v-e0ea0e54><path d="M11 18l1.2 3 3 1.2-3 1.2L11 26.4l-1.2-3-3-1.2 3-1.2Z" class="fill-primary-300" data-v-e0ea0e54></path></g><circle cx="55" cy="30" r="1.6" class="sparkle sparkle-3 fill-primary-300" data-v-e0ea0e54></circle></svg>',1)])],2))}}),xe=S(de,[["__scopeId","data-v-e0ea0e54"]]),me=`#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`,pe=`#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform float uIntro;
uniform float uIntensity;
uniform vec2 uFocus;
uniform float uBurst;
uniform float uTone;

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    a *= 0.5;
  }
  return v;
}

float sparkles(vec2 p, float t, float scale) {
  vec2 g = p * scale;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(cell);
  vec2 center = (vec2(hash21(cell + 1.3), hash21(cell + 7.1)) - 0.5) * 0.6;
  float tw = pow(max(0.0, sin(t * (0.6 + h * 1.5) + h * 6.2831)), 10.0);
  float d = length(f - center);
  float size = 0.035 + 0.045 * hash21(cell + 4.2);
  return smoothstep(size, 0.0, d) * tw;
}

void main() {
  vec2 frag = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2(frag.x * aspect, frag.y);
  vec2 focus = vec2(uFocus.x * aspect, uFocus.y);
  vec2 q = p - focus;
  float len = length(q);
  float t = uTime;
  float mood = clamp(uTone, 0.0, 1.0);
  // 安慰模式整体慢下来，像一次缓慢的呼吸
  float tt = t * mix(1.0, 0.42, mood);

  float n = fbm(q * 1.35 + vec2(tt * 0.07, -tt * 0.05));
  float n2 = fbm(q * 2.7 - vec2(tt * 0.11, tt * 0.06) + 4.0);
  float pulse = mix(0.84 + 0.16 * sin(t * 1.4), 0.8 + 0.1 * sin(tt * 1.6), mood);
  float halo = exp(-len * (1.65 - 0.3 * n)) * (0.75 + 0.45 * n2) * pulse;

  float ang = atan(q.y, q.x);
  float raysA = pow(max(0.0, sin(ang * 6.0 + tt * 0.55 + n * 1.4) * 0.5 + 0.5), 8.0);
  float raysB = pow(max(0.0, sin(ang * 9.0 - tt * 0.38 + n2 * 1.2) * 0.5 + 0.5), 12.0);
  float rays = (raysA + raysB * 0.55) * exp(-len * 1.05) * smoothstep(0.03, 0.5, len) * 0.7;
  rays *= mix(1.0, 0.28, mood);

  // 围绕奖章缓慢游走的一颗亮光
  float orbitRing = exp(-pow((len - 0.45) * 9.0, 2.0));
  float comet = pow(max(0.0, cos(ang - tt * 0.78)), 18.0) * orbitRing;
  comet *= mix(1.0, 0.48, mood);

  // 入场：庆祝是双圈扩散 + 闪光；安慰只留一圈轻波纹
  float burst = 1.0 - uIntro;
  float ring1 = exp(-pow((len - uIntro * 1.55) * 5.2, 2.0)) * (1.0 - uIntro);
  float ring2 = exp(-pow((len - uIntro * 0.95) * 7.0, 2.0)) * (1.0 - uIntro);
  float ring = mix(
    ring1 + ring2 * 0.65,
    exp(-pow((len - uIntro * 1.15) * 4.2, 2.0)) * (1.0 - uIntro) * 0.55,
    mood
  );
  float flash = (burst * burst * exp(-len * 1.2) * 0.45 + uBurst * exp(-len * 1.25) * 0.3);
  flash *= 1.0 - 0.92 * mood;

  // 飘动的星点（庆祝向上，安慰慢慢向下垂）
  float starTime = tt * 1.1;
  float stars = sparkles(p + vec2(tt * 0.028, mix(-tt * 0.085, tt * 0.018, mood)), starTime, 5.5) * 0.95;
  stars += sparkles(p * 1.37 + vec2(1.7 - tt * 0.02, 3.1 + mix(-tt * 0.055, tt * 0.012, mood)), starTime * 0.83, 4.3) * 0.7;
  stars += sparkles(p * 0.9 + vec2(4.2 + tt * 0.012, 1.4 + mix(-tt * 0.038, tt * 0.01, mood)), starTime * 1.17, 3.1) * 0.45;
  float starMask = smoothstep(0.08, 0.55, len) * smoothstep(1.9, 0.65, len);
  stars *= starMask * mix(1.0 + burst * 2.2 + uBurst * 0.5, 0.6 + uBurst * 0.1, mood);

  vec3 deep = mix(vec3(0.133, 0.459, 0.365), vec3(0.29, 0.34, 0.32), mood);
  vec3 bright = mix(vec3(0.337, 0.686, 0.576), vec3(0.55, 0.71, 0.66), mood);
  vec3 cream = mix(vec3(0.965, 0.89, 0.78), vec3(0.94, 0.92, 0.87), mood);
  vec3 warm = mix(vec3(0.827, 0.631, 0.518), vec3(0.77, 0.67, 0.58), mood);

  vec3 col = mix(deep, bright, clamp(n2, 0.0, 1.0));
  col = mix(col, warm, smoothstep(0.55, 0.95, rays + stars * 0.4));
  float alpha = halo * 0.42 + rays * 0.2 + ring * 0.45 + flash + comet * 0.5;
  col = mix(col, cream, clamp(ring * 0.65 + comet * 0.8 + flash * 0.5, 0.0, 1.0));
  vec3 starCol = mix(warm, cream, 0.4);
  col = mix(col, starCol, clamp(stars * 1.2, 0.0, 1.0));
  alpha += stars * 0.55;
  alpha = clamp(alpha * uIntensity, 0.0, 0.82) * smoothstep(0.0, 0.35, uIntro + 0.15);

  outColor = vec4(col * alpha, alpha);
}
`;function Z(t,l,e){const o=t.createShader(l);return o?(t.shaderSource(o,e),t.compileShader(o),t.getShaderParameter(o,t.COMPILE_STATUS)?o:(console.warn("milestone glow shader compile failed:",t.getShaderInfoLog(o)),t.deleteShader(o),null)):null}function ue(t,l={}){var D,V;const e=t.getContext("webgl2",{alpha:!0,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!0,powerPreference:"low-power"});if(!e)return null;const o=Z(e,e.VERTEX_SHADER,me),r=Z(e,e.FRAGMENT_SHADER,pe);if(!o||!r)return null;const a=e.createProgram();if(!a)return null;if(e.attachShader(a,o),e.attachShader(a,r),e.linkProgram(a),!e.getProgramParameter(a,e.LINK_STATUS))return console.warn("milestone glow program link failed:",e.getProgramInfoLog(a)),e.deleteProgram(a),e.deleteShader(o),e.deleteShader(r),null;e.useProgram(a);const M=e.getAttribLocation(a,"aPosition"),T=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,T),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(M),e.vertexAttribPointer(M,2,e.FLOAT,!1,0,0);const H=e.getUniformLocation(a,"uRes"),Y=e.getUniformLocation(a,"uTime"),$=e.getUniformLocation(a,"uIntro"),j=e.getUniformLocation(a,"uIntensity"),O=e.getUniformLocation(a,"uFocus"),W=e.getUniformLocation(a,"uBurst"),X=e.getUniformLocation(a,"uTone"),K=l.align??"left",L=l.tone??"celebrate",J=L==="comfort"?1:0,Q=l.intensity??1,ee=K==="left"?.16:.5,te=.5,i=(D=window.matchMedia)==null?void 0:D.call(window,"(prefers-reduced-motion: reduce)");let f=(i==null?void 0:i.matches)??!1,x=!1,c=0,w=0,p=typeof IntersectionObserver>"u",g=document.visibilityState!=="hidden",d=0,m=0,E=1;const C=()=>{const s=t.getBoundingClientRect(),n=Math.min(window.devicePixelRatio||1,1.25),v=Math.max(1,Math.round(s.width*n)),b=Math.max(1,Math.round(s.height*n));v===d&&b===m&&n===E||(d=v,m=b,E=n,t.width=d,t.height=m,e.viewport(0,0,d,m))},y=s=>{if(x||d===0||m===0)return;w||(w=s);const n=Math.max(0,(s-w)/1e3),b=f?1:Math.min(1,n/(L==="comfort"?1.45:1.05)),oe=1-Math.pow(1-b,3),re=f?1.6:n,z=n%5.8,se=f||L==="comfort"||z>=1.5?0:Math.pow(1-z/1.5,2);e.useProgram(a),e.viewport(0,0,d,m),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.uniform2f(H,d,m),e.uniform1f(Y,re),e.uniform1f($,oe),e.uniform1f(j,Q),e.uniform2f(O,ee,te),e.uniform1f(W,se),e.uniform1f(X,J),e.drawArrays(e.TRIANGLES,0,3)},_=()=>{x||c||(c=requestAnimationFrame(ae))},ae=s=>{c=0,!x&&(!p||!g||(y(s),f||_()))},k=()=>{if(C(),f){y(performance.now());return}p&&g&&_()};C(),f?y(performance.now()):p&&g&&_();const u=typeof ResizeObserver<"u"?new ResizeObserver(k):null;u==null||u.observe(t);const h=typeof IntersectionObserver<"u"?new IntersectionObserver(s=>{const n=s[0],v=!!(n!=null&&n.isIntersecting);v!==p&&(p=v,p&&(w=0,k()))},{threshold:.05}):null;h==null||h.observe(t);const F=()=>{g=document.visibilityState!=="hidden",g&&k()};document.addEventListener("visibilitychange",F);const P=s=>{f=s.matches,f?(cancelAnimationFrame(c),c=0,y(performance.now())):k()};(V=i==null?void 0:i.addEventListener)==null||V.call(i,"change",P);const U=s=>{s.preventDefault(),cancelAnimationFrame(c),c=0};return t.addEventListener("webglcontextlost",U),{destroy(){var s,n;x=!0,cancelAnimationFrame(c),c=0,u==null||u.disconnect(),h==null||h.disconnect(),document.removeEventListener("visibilitychange",F),(s=i==null?void 0:i.removeEventListener)==null||s.call(i,"change",P),t.removeEventListener("webglcontextlost",U),e.deleteBuffer(T),e.deleteProgram(a),e.deleteShader(o),e.deleteShader(r),(n=e.getExtension("WEBGL_lose_context"))==null||n.loseContext()}}}const he=A({__name:"MilestoneGlow",props:{align:{default:"left"},intensity:{default:1},tone:{default:"celebrate"}},setup(t){const l=t,e=q(),o=q(!0);let r=null;return ne(()=>{e.value&&(r=ue(e.value,{align:l.align,intensity:l.intensity,tone:l.tone}),r||(o.value=!1))}),le(()=>{r==null||r.destroy(),r=null}),(a,M)=>(B(),I("div",{class:R(["milestone-glow pointer-events-none absolute inset-0 overflow-hidden",[`align-${t.align}`,`tone-${t.tone}`,{"is-fallback":!o.value}]]),"aria-hidden":"true"},[ie(fe("canvas",{ref_key:"canvas",ref:e,class:"milestone-canvas"},null,512),[[ce,o.value]])],2))}}),we=S(he,[["__scopeId","data-v-2fde8570"]]),ve=A({__name:"ComfortBadge",props:{size:{default:"md"},animated:{type:Boolean,default:!0}},setup(t){const l=t,e=G(()=>{switch(l.size){case"sm":return"h-6 w-6";case"md":return"h-9 w-9";case"lg":return"h-14 w-14";case"xl":return"h-[72px] w-[72px]"}});return(o,r)=>(B(),I("span",{class:R(["comfort-badge inline-flex shrink-0 items-center justify-center",[e.value,t.animated?"is-animated":""]]),"aria-hidden":"true"},[...r[0]||(r[0]=[N('<svg viewBox="0 0 64 64" fill="none" class="badge-svg h-full w-full overflow-visible" data-v-271d4e36><g class="ripple" data-v-271d4e36><circle cx="32" cy="29" r="23" class="fill-primary-50 stroke-primary-200" stroke-width="1.5" data-v-271d4e36></circle><circle cx="32" cy="29" r="18.5" class="stroke-primary-200/80" stroke-width="1" stroke-dasharray="1.5 2.8" data-v-271d4e36></circle></g><circle cx="32" cy="29" r="14.5" class="fill-white stroke-calm-200" stroke-width="1" data-v-271d4e36></circle><g class="sprout" data-v-271d4e36><ellipse cx="32" cy="41.5" rx="7.2" ry="2.1" class="fill-primary-100" data-v-271d4e36></ellipse><path d="M32 40.5V26.5" class="stroke-primary-500" stroke-width="2.2" stroke-linecap="round" data-v-271d4e36></path><path d="M32 29c-5.2-3.8-10.1-3-13.1-.3 3.7 3 8.6 3.4 13.1 1.2Z" class="fill-primary-400" data-v-271d4e36></path><path d="M32 33.6c4.8-3.7 9.4-3.6 12.3-1.2-3.2 3-7.4 4.2-12.3 2.8Z" class="fill-primary-300" data-v-271d4e36></path></g><g class="sparkle sparkle-1" data-v-271d4e36><path d="M51 11l1.4 3.5 3.6 1.4-3.6 1.4L51 21l-1.4-3.7L46 15.9l3.6-1.4Z" class="fill-clay-200" data-v-271d4e36></path></g><circle cx="12" cy="17" r="1.5" class="sparkle sparkle-2 fill-primary-300" data-v-271d4e36></circle></svg>',1)])],2))}}),ye=S(ve,[["__scopeId","data-v-271d4e36"]]);export{ye as C,we as M,xe as a};
