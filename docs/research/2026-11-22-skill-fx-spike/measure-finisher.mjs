// 필살기 연출 계획(docs/plans/2026-11-22-skill-fx-plan.md) 시제품 실측: 「큰 효과 한 장」이 GPU 를 얼마나 먹는가.
// 게임 코드는 건드리지 않는다. 떠 있는 dev 서버(3000)의 장면에 시험 메시를 얹어 엔진의 GPU 타이머(debugGpuMs)로 잰다.
// 크롬은 그래픽 카드(ANGLE D3D11)로 띄운다 — SwiftShader 는 GPU 몫이 아니다.
//   node docs/research/2026-11-22-skill-fx-spike/measure-finisher.mjs [회차=3]
// 상태(4초씩, 순서는 회차마다 돌린다):
//   base   아무것도 얹지 않음
//   wave   해일 판: 세운 평면 2.72×1.36(32×16 칸), 버텍스 말림 + 조각 셰이더 잡음 4겹, 반투명 더하기 합성
//   disc   법진 원판: 눕힌 원 반지름 3.0(판보다 큼), 극좌표 고리 + 충격 고리, 더하기 합성
//   parts  입자 128: 작은 사각형 InstancedMesh 하나, 더하기 합성, 매 프레임 움직임
//   all    셋 다 동시에(최악)
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const THREE_URL = process.env.THREE_URL || '/node_modules/.vite/deps/three.js?v=560bb3fa';
const RUNS = Number(process.argv[2] || 3);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const W = 'window.wizardChess';
const median = (xs) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(2) : null);
const p90 = (xs) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.9))].toFixed(2) : null);

// 페이지 안에서 시험 메시를 만든다. window.__spike.set(['wave', …]) 로 켠다.
const SETUP = `(async () => {
  const THREE = await import(${JSON.stringify(THREE_URL)});
  const scene = ${W}.debugScene();
  const add = (m) => { m.visible = false; m.frustumCulled = false; m.renderOrder = 15; scene.add(m); return m; };
  const NOISE = 'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.;a*=.5;}return v;}';
  const t = { value: 0 };
  const wave = add(new THREE.Mesh(new THREE.PlaneGeometry(2.72, 1.36, 32, 16), new THREE.ShaderMaterial({
    uniforms: { uT: t }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'uniform float uT; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; float c=uv.y*uv.y; p.z+=sin(uv.x*6.+uT*3.)*0.08+c*0.5; p.y-=c*0.2; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform float uT; varying vec2 vUv; ' + NOISE + ' void main(){ float f=fbm(vUv*vec2(8.,4.)+vec2(uT*.6,uT*.3)); float crest=smoothstep(.75,1.,vUv.y+f*.2); vec3 col=mix(vec3(.15,.55,.7),vec3(1.),crest); gl_FragColor=vec4(col*(.35+f*.5),.55+crest*.4); }'
  })));
  wave.position.set(0, 0.95, 0);
  const disc = add(new THREE.Mesh(new THREE.CircleGeometry(3.0, 64), new THREE.ShaderMaterial({
    uniforms: { uT: t }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uT; varying vec2 vUv; ' + NOISE + ' void main(){ vec2 q=vUv*2.-1.; float r=length(q), a=atan(q.y,q.x); float rings=smoothstep(.02,0.,abs(r-.35))+smoothstep(.015,0.,abs(r-.5))+smoothstep(.02,0.,abs(r-fract(uT*.5)*1.)); float spokes=smoothstep(.9,1.,cos(a*12.+uT*2.))*step(r,.5)*step(.35,r); float g=(rings+spokes*.6)*(.6+.4*fbm(q*6.+uT)); gl_FragColor=vec4(vec3(1.,.82,.35)*g*.7,g); }'
  })));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.8;
  const N = 128;
  const parts = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xffd86b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), N));
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Matrix4();
  const cam = ${W}.debugCamera();
  const tick = () => {
    t.value = performance.now() / 1000;
    if (parts.visible) {
      for (let i = 0; i < N; i++) { const a = i * 2.4 + t.value, r = 0.3 + (i % 16) * 0.08; m.makeRotationFromQuaternion(cam.quaternion); m.setPosition(Math.cos(a) * r, 0.9 + ((i * 0.13 + t.value) % 1.2), Math.sin(a) * r); parts.setMatrixAt(i, m); }
      parts.instanceMatrix.needsUpdate = true;
    }
    requestAnimationFrame(tick);
  };
  tick();
  window.__spike = { set: (on) => { wave.visible = on.includes('wave'); disc.visible = on.includes('disc'); parts.visible = on.includes('parts'); return on; } };
  return true;
})()`;

const rows = [];
for (const [name, w, h, touch] of [['desk', 1280, 800, false], ['phone', 390, 844, true]]) {
  for (let run = 1; run <= RUNS; run++) {
    const port = 9750 + run + (touch ? 10 : 0);
    const dir = `${process.env.TEMP}/wc-spike-${name}-${run}`;
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
    const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [`--remote-debugging-port=${port}`, '--headless=new',
      '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--no-first-run', '--mute-audio', `--window-size=${w},${h}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
    let wsUrl = null;
    for (let i = 0; i < 60 && !wsUrl; i++) {
      try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ }
      if (!wsUrl) await sleep(500);
    }
    const ws = new WebSocket(wsUrl);
    let id = 0; const pending = new Map(); const errors = [];
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    await new Promise((ok) => { ws.onopen = ok; });
    const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
    const until = async (expr, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false) === true) return true; await sleep(250); } return false; };
    const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(new URL(`./${file}`, OUT), Buffer.from(s.result.data, 'base64')); };
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
    await send('Page.navigate', { url: `${BASE}?lab=classic` });
    const started = await until(`${W}?.isStarted?.() === true`);
    await sleep(8000);
    const setup = await ev(SETUP);
    const gpu = await ev(`(() => { const gl = ${W}.debugRenderer().getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })()`);
    const row = { name, run, started, setup, gpu, states: {} };
    const STATES = [['base', []], ['wave', ['wave']], ['disc', ['disc']], ['parts', ['parts']], ['all', ['wave', 'disc', 'parts']]];
    const k = (run - 1) % STATES.length;
    for (const [state, on] of [...STATES.slice(k), ...STATES.slice(0, k)]) {
      await ev(`window.__spike.set(${JSON.stringify(on)})`);
      await sleep(1500);
      await ev(`${W}.debugGpuMs()`);
      const calls = [];
      const t0 = Date.now();
      while (Date.now() - t0 < 4000) { calls.push(await ev(`${W}.debugRenderCalls()`)); await sleep(200); }
      const ms = (await ev(`${W}.debugGpuMs()`)) || [];
      row.states[state] = { gpuMedian: median(ms), gpuP90: p90(ms), samples: ms.length, calls: Math.max(...calls) };
      if (run === 1 && (state === 'all' || state === 'base')) await shot(`${name}-${state}.jpg`);
    }
    row.errors = errors.slice(0, 3);
    console.log(JSON.stringify(row));
    rows.push(row);
    ws.close(); chrome.kill();
    await sleep(600);
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
  }
}
const sum = {};
for (const r of rows) for (const [s, v] of Object.entries(r.states)) (sum[`${r.name}-${s}`] ||= []).push(v.gpuMedian);
const summary = Object.fromEntries(Object.entries(sum).map(([key, v]) => [key, { medianOfRuns: median(v.filter((x) => x !== null)), runs: v }]));
writeFileSync(new URL('./result-finisher.json', OUT), JSON.stringify({ at: new Date().toISOString(), base: BASE, summary, rows }, null, 1));
console.log(JSON.stringify(summary));
