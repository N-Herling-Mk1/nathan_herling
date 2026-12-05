// SCAN ENGINE — three.js Bohr-style schematic with a sweeping scan band.
// Uses the global THREE (three.js r128 loaded from CDN in index.html).
/* global THREE */

export const Scan = (() => {
  const host = document.getElementById('screen');
  const hudTarget = document.getElementById('hudTarget');
  const hudCount = document.getElementById('hudCount');
  const progTxt = document.getElementById('progTxt');
  const progPct = document.getElementById('progPct');
  const progFill = document.getElementById('progFill');
  const NR = 0.5;            // nucleon radius (scene units, pre-normalisation)
  const OUTER = 10;          // outermost shell radius after normalisation
  let ok = false, visible = true;
  let renderer, scene, camera, atom, nucGroup, shellRoot, scanDisc, scanEdge, glowTex, halo;
  let st = null, tilt = 0.25, dragging = false, lastX = 0, lastY = 0, lastT = 0, idleSpin = 0.25;
  const packCache = new Map();
  const U = { uTime:{value:0}, uScanY:{value:0}, uScanW:{value:0.55} };

  function setProgress(f, label){
    progFill.style.width = (f*100).toFixed(1) + '%';
    progPct.textContent = (f*100).toFixed(0) + '%';
    progTxt.textContent = label;
  }

  function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Packed ball of N spheres: golden-spiral seed + short repulsion/compaction relax.
  function packBall(N){
    if (packCache.has(N)) return packCache.get(N);
    const p = new Float32Array(N*3), ga = Math.PI*(3 - Math.sqrt(5));
    const R0 = NR*Math.cbrt(N/0.6);
    for (let i = 0; i < N; i++){
      const f = (i + 0.5)/N, r = R0*Math.cbrt(f);
      const y = 1 - 2*(((i*0.6180339887) % 1)), s = Math.sqrt(Math.max(0, 1 - y*y)), th = i*ga;
      p[i*3] = r*s*Math.cos(th); p[i*3+1] = r*y; p[i*3+2] = r*s*Math.sin(th);
    }
    const D = 2*NR*0.96, D2 = D*D;
    for (let it = 0; it < 50; it++){
      for (let i = 0; i < N; i++){
        const ix = i*3; p[ix] *= 0.985; p[ix+1] *= 0.985; p[ix+2] *= 0.985;
      }
      for (let i = 0; i < N; i++){
        const ix = i*3;
        for (let j = i + 1; j < N; j++){
          const jx = j*3, dx = p[jx]-p[ix], dy = p[jx+1]-p[ix+1], dz = p[jx+2]-p[ix+2];
          const d2 = dx*dx + dy*dy + dz*dz;
          if (d2 < D2 && d2 > 1e-9){
            const d = Math.sqrt(d2), k = (D - d)/d*0.5;
            p[ix]-=dx*k; p[ix+1]-=dy*k; p[ix+2]-=dz*k; p[jx]+=dx*k; p[jx+1]+=dy*k; p[jx+2]+=dz*k;
          }
        }
      }
    }
    let R = NR;
    for (let i = 0; i < N; i++){ R = Math.max(R, Math.hypot(p[i*3], p[i*3+1], p[i*3+2]) + NR); }
    const out = { p, R }; packCache.set(N, out); return out;
  }

  function nucleonMaterial(hex){
    return new THREE.ShaderMaterial({
      uniforms: { ...U, uColor:{ value:new THREE.Color(hex) } },
      vertexShader: `
        varying vec3 vN; varying vec3 vW;
        void main(){
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uScanY; uniform float uScanW; uniform float uTime;
        varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          float lit  = max(dot(n, normalize(vec3(0.4, 0.8, 0.6))), 0.0);
          float fres = pow(1.0 - max(dot(n, v), 0.0), 2.2);
          float band = exp(-pow((vW.y - uScanY)/uScanW, 2.0));
          float rows = 0.82 + 0.18*step(0.5, fract(vW.y*5.0 - uTime*0.6));
          vec3 c = uColor*(0.22 + 0.62*lit)*rows + uColor*fres*0.95 + vec3(0.75, 1.0, 1.0)*band*0.85;
          gl_FragColor = vec4(c, 1.0);
        }`
    });
  }

  function makeGlow(){
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.25,'rgba(255,255,255,.75)');
    gr.addColorStop(0.6,'rgba(255,255,255,.15)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0,0,64,64);
    return new THREE.CanvasTexture(c);
  }

  function init(){
    if (!window.THREE) throw new Error('three.js not loaded');
    renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    host.insertBefore(renderer.domElement, host.firstChild);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(36, 4/3, 0.1, 200);
    camera.position.set(0, 6, 34); camera.lookAt(0, 0, 0);

    atom = new THREE.Group(); scene.add(atom);
    nucGroup = new THREE.Group(); atom.add(nucGroup);
    shellRoot = new THREE.Group(); atom.add(shellRoot);
    glowTex = makeGlow();

    halo = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:0xff5a2a, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false }));
    atom.add(halo);

    const grid = new THREE.GridHelper(36, 24, 0x00e5ff, 0x00e5ff);
    grid.material.transparent = true; grid.material.opacity = 0.09; grid.position.y = -12.5;
    scene.add(grid);

    scanDisc = new THREE.Mesh(new THREE.CircleGeometry(11.5, 72),
      new THREE.MeshBasicMaterial({ color:0x00e5ff, transparent:true, opacity:0.045, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false }));
    scanDisc.rotation.x = -Math.PI/2; scene.add(scanDisc);
    const ring = []; for (let i = 0; i <= 96; i++){ const a = i/96*Math.PI*2; ring.push(new THREE.Vector3(Math.cos(a)*11.5, 0, Math.sin(a)*11.5)); }
    scanEdge = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ring),
      new THREE.LineBasicMaterial({ color:0x00e5ff, transparent:true, opacity:0.55, blending:THREE.AdditiveBlending }));
    scene.add(scanEdge);

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(host); resize();
    new IntersectionObserver(ents => { visible = ents[0].isIntersecting; }).observe(host);

    const cv = renderer.domElement;
    cv.addEventListener('pointerdown', ev => { dragging = true; lastX = ev.clientX; lastY = ev.clientY; cv.setPointerCapture(ev.pointerId); });
    cv.addEventListener('pointermove', ev => {
      if (!dragging) return;
      atom.rotation.y += (ev.clientX - lastX)*0.01;
      tilt = Math.max(-1.2, Math.min(1.2, tilt + (ev.clientY - lastY)*0.008));
      lastX = ev.clientX; lastY = ev.clientY;
    });
    const end = () => { dragging = false; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

    ok = true;
    requestAnimationFrame(frame);
  }

  function disposeChildren(g){
    while (g.children.length){ const c = g.children.pop(); c.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }); }
  }

  function show(e){
    hudTarget.textContent = `TARGET Z=${String(e.Z).padStart(3,'0')} // ${e.sym}-${e.A}`;
    hudCount.textContent = `${e.A} NUCLEON${e.A > 1 ? 'S' : ''} ·${e.shells.length} SHELL${e.shells.length > 1 ? 'S' : ''}`;
    if (!ok){ setProgress(1, 'READOUT ONLY'); return; }
    setProgress(0, 'ACQUIRING TARGET');
    disposeChildren(nucGroup); disposeChildren(shellRoot);

    const N = e.A, { p, R } = packBall(N);
    const rnd = mulberry32(e.Z*9973 + N);
    const order = Array.from({ length:N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--){ const j = Math.floor(rnd()*(i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

    const geo = new THREE.IcosahedronGeometry(NR*0.97, 2);
    const meshP = new THREE.InstancedMesh(geo, nucleonMaterial(0xff3d1f), e.Z);
    const meshN = new THREE.InstancedMesh(geo, nucleonMaterial(0x9fb8c8), Math.max(N - e.Z, 1));
    meshN.count = N - e.Z;
    nucGroup.add(meshP, meshN);

    // assembly: each nucleon flies in from a scattered start, staggered by distance from centre
    const items = [];
    const spread = R*3.2 + 6;
    for (let k = 0; k < N; k++){
      const i = order[k], isP = k < e.Z;
      const tx = p[i*3], ty = p[i*3+1], tz = p[i*3+2];
      const u = rnd()*2 - 1, th = rnd()*Math.PI*2, s = Math.sqrt(1 - u*u);
      const dist = Math.hypot(tx, ty, tz);
      items.push({ mesh: isP ? meshP : meshN, idx: isP ? k : k - e.Z,
        sx: s*Math.cos(th)*spread, sy: u*spread, sz: s*Math.sin(th)*spread, tx, ty, tz,
        delay: (dist/(R || 1))*0.75 + rnd()*0.25 });
    }

    // shells
    const shells = [];
    const base = R + 2.2, step = 1.35;
    e.shells.forEach((n, k) => {
      const r = base + k*step;
      const g = new THREE.Group();
      g.rotation.set(1.15*Math.sin(k*1.7 + 0.4), 0.9*Math.cos(k*2.3), 0.6*Math.sin(k*3.1 + 1.0));
      const pts = []; for (let i = 0; i <= 128; i++){ const a = i/128*Math.PI*2; pts.push(new THREE.Vector3(Math.cos(a)*r, 0, Math.sin(a)*r)); }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color:0x00e5ff, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false }));
      const pos = new Float32Array(n*3);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pm = new THREE.PointsMaterial({ map:glowTex, color:0x00e5ff, size:1.15, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false });
      const ptsObj = new THREE.Points(pg, pm);
      g.add(line, ptsObj); shellRoot.add(g);
      shells.push({ r, n, line, pts:ptsObj, pos, w: 0.9/Math.sqrt(k + 1), ph: k*0.7 });
    });

    const outer = base + (e.shells.length - 1)*step;
    atom.scale.setScalar(OUTER/outer);
    halo.scale.setScalar(R*5); halo.material.opacity = 0;

    st = { e, items, shells, N, meshes:[meshP, meshN], t0: performance.now()/1000, nucDone:false, tNuc:0, done:false };
    placeNucleons(0);
  }

  const ease = t => 1 - Math.pow(1 - t, 3);
  const DUR = 0.45;
  let tmp = null;

  function placeNucleons(el){
    if (!tmp) tmp = new THREE.Object3D();
    let assembled = 0;
    for (const it of st.items){
      const t = Math.min(1, Math.max(0, (el - it.delay)/DUR));
      if (t >= 1) assembled++;
      const k = ease(t);
      tmp.position.set(it.sx + (it.tx - it.sx)*k, it.sy + (it.ty - it.sy)*k, it.sz + (it.tz - it.sz)*k);
      tmp.scale.setScalar(0.15 + 0.85*k);
      tmp.updateMatrix();
      it.mesh.setMatrixAt(it.idx, tmp.matrix);
    }
    st.meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    return assembled;
  }

  function frame(nowMs){
    requestAnimationFrame(frame);
    const now = nowMs/1000, dt = Math.min(0.05, now - (lastT || now)); lastT = now;
    if (!visible || document.hidden) return;
    U.uTime.value = now;

    // scan sweep
    const sy = Math.sin(now*0.85)*11;
    U.uScanY.value = sy; scanDisc.position.y = sy; scanEdge.position.y = sy;

    if (!dragging) atom.rotation.y += dt*idleSpin;
    atom.rotation.x += (tilt - atom.rotation.x)*0.08;

    if (st){
      const el = now - st.t0;
      if (!st.nucDone){
        const a = placeNucleons(el);
        setProgress(0.7*a/st.N, `ASSEMBLING NUCLEUS ${a}/${st.N}`);
        halo.material.opacity = 0.35*a/st.N;
        if (a === st.N){ st.nucDone = true; st.tNuc = el; }
      } else if (!st.done){
        const se = el - st.tNuc;
        let lit = 0;
        st.shells.forEach((s, k) => {
          const f = Math.min(1, Math.max(0, (se - k*0.14)/0.3));
          s.line.material.opacity = 0.32*f; s.pts.material.opacity = f;
          if (f >= 1) lit++;
        });
        setProgress(0.7 + 0.3*lit/st.shells.length, `MAPPING SHELLS ${lit}/${st.shells.length}`);
        if (lit === st.shells.length){
          st.done = true;
          setProgress(1, `SCAN COMPLETE · ${st.e.Z}p ${st.N - st.e.Z}n ${st.e.Z}e`);
        }
      }
      // electrons orbit
      for (const s of st.shells){
        const a0 = s.ph + now*s.w;
        for (let j = 0; j < s.n; j++){
          const a = a0 + j/s.n*Math.PI*2;
          s.pos[j*3] = Math.cos(a)*s.r; s.pos[j*3+1] = 0; s.pos[j*3+2] = Math.sin(a)*s.r;
        }
        s.pts.geometry.attributes.position.needsUpdate = true;
      }
    }
    renderer.render(scene, camera);
  }

  function offline(){ host.classList.add('no3d'); }
  return { init, show, offline };
})();
