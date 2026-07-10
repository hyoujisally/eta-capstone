/* ============================================================
   MAIN — scene setup, character assembly, animation, and the
   dialogue engine. You normally shouldn't need to touch this;
   write your conversation in dialogue.js and tweak the values
   just below.

   The character's body always comes from MODEL_URL. When a
   dialogue node has action "music", only the HEAD is replaced
   with the headphones version from MUSIC_URL, and the floating
   notes come along; action "nomusic" restores the original head.
============================================================ */

/* ----------------- tunable values ----------------- */
var BOB_SPEED    = 2.2;   // hands/head motion speed
var HAND_AMP     = 0.05;  // hand travel (model units, body ~3.6 tall)
var HEAD_AMP     = 0.035; // head travel
var HAND_PHASE   = 0;     // Math.PI makes hands alternate
var HAND_TUCK    = 0.13;  // pull hands inward toward the body
var HAND_FORWARD = 0.22;  // float hands forward so they catch the light
var HAND_RAISE   = 0.08;  // lift hands slightly
var FEET_APART   = 0.08;  // spread feet outward
var FEET_FORWARD = 0.30;  // bring feet forward from under the skirt
var MODEL_URL    = 'person.glb';            // the body (and default head)
var MUSIC_URL    = 'person_music_head.glb'; // donor for headphones head + notes
var GIF_SECONDS  = 0;     // auto-close the head gif after N seconds (0 = stay open until closed)
var NOTE_SPEED   = 1.6;   // how fast the music notes drift
var NOTE_BOB     = 0.03;  // note vertical travel (fraction of body height)
var NOTE_SWAY    = 0.3;   // note tilt/turn amount (radians)
var SILVER_COLOR = 0xd9e4e0; // headphones/earrings: silvery mint from the render
var SILVER_METAL = 0.4;
var SILVER_ROUGH = 0.3;
/* --------------------------------------------------- */

var stage      = document.getElementById('stage3d');
var bubble     = document.getElementById('bubble3d');
var bubbleText = document.getElementById('bubbleText');
var talkBtn    = document.getElementById('talkBtn');
var optionsEl  = document.getElementById('options3d');
var overlay    = document.getElementById('videoOverlay');
var headGif    = document.getElementById('headVideo'); // <img> now, not <video>
var videoClose = document.getElementById('videoClose');
var gifSrc     = headGif.getAttribute('src');          // remembered so we can restart it

/* ----------------- scene ----------------- */
var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(45, stage.clientWidth / stage.clientHeight, 0.1, 100);
var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
stage.insertBefore(renderer.domElement, stage.firstChild);

scene.add(new THREE.AmbientLight(0xf0f5ee, 0.65));
var key = new THREE.DirectionalLight(0xfffdf5, 0.9);
key.position.set(3, 6, 4);
scene.add(key);
var fill = new THREE.DirectionalLight(0xffffff, 0.35);
fill.position.set(-4, 2, -3);
scene.add(fill);

var pivot = new THREE.Group();
scene.add(pivot);
var height = 1;
var character = null;
var headGroup = null, handL = null, handR = null;
var noteAnims = [];        // { group, baseY, phase } for floating music notes

/* camera rig: default framing + examine framing */
var camHome = { pos: new THREE.Vector3(0, 2, 7), look: new THREE.Vector3(0, 1.8, 0) };
var camHead = { pos: new THREE.Vector3(0, 2.6, 2.2), look: new THREE.Vector3(0, 2.6, 0) };
var camAnim = null; // { fromP, toP, fromL, toL, t0, dur, onDone }
var camLook = camHome.look.clone();

function flyCamera(target, dur, onDone) {
  camAnim = {
    fromP: camera.position.clone(), toP: target.pos.clone(),
    fromL: camLook.clone(),         toL: target.look.clone(),
    t0: performance.now(), dur: dur, onDone: onDone
  };
}

/* ----------------- shared model helpers ----------------- */
/* music-note objects in the donor glb, by Blender export name
   (GLTFLoader may strip the dots, so both spellings are matched) */
var NOTE_NAMES = /^(Sphere\.?01[123]|Cylinder(\.?00[12])?|Cube)$/;

function stripJunk(root) {
  // Blender exports can smuggle in lights/cameras -- remove them
  var junk = [];
  root.traverse(function (c) { if (c.isLight || c.isCamera) junk.push(c); });
  junk.forEach(function (j) { j.parent.remove(j); });
}

function styleMeshes(root) {
  root.traverse(function (c) {
    if (!c.isMesh) return;

    // priority 1: a real authored material color (the donor glb gives the
    // notes and earring rings proper Blender materials). Trust it and skip
    // vertex colors -- the notes carry BOTH, and letting them multiply
    // would darken the color badly.
    var mc = c.material.color;
    var authored = mc.r < 0.99 || mc.g < 0.99 || mc.b < 0.99;
    if (authored) {
      c.material.metalness = 0.0;
      c.material.needsUpdate = true;
      return;
    }

    var col = c.geometry.getAttribute('color');

    // priority 2: vertex colors. Some exports carry TWO layers: COLOR_0
    // blank white with the real paint in COLOR_1 (loaded by GLTFLoader as
    // 'color_1'). If the first layer is uniformly white and a second
    // exists, promote the second.
    var col1 = c.geometry.getAttribute('color_1');
    if (col && col1) {
      var s0 = col.normalized ? (col.array.BYTES_PER_ELEMENT === 1 ? 255 : 65535) : 1;
      var blank = true;
      for (var wi = 0; wi < col.count && blank; wi += Math.max(1, (col.count / 50) | 0)) {
        if (col.getX(wi) / s0 < 0.99 || col.getY(wi) / s0 < 0.99 || col.getZ(wi) / s0 < 0.99) {
          blank = false;
        }
      }
      if (blank) {
        c.geometry.setAttribute('color', col1);
        col = col1;
      }
    }

    if (col) {
      // Blender glTF exports leave metallic at 1 (renders black) --
      // vertex colors carry the real look, so normalize the material
      c.material.color.set(0xffffff);
      c.material.vertexColors = true;
      // ghost geometry: vertex alpha ~0 means it was invisible in
      // Blender but still exported -- hide it here too
      if (col.itemSize === 4) {
        var scale = col.normalized ? (col.array.BYTES_PER_ELEMENT === 1 ? 255 : 65535) : 1;
        var maxA = 0;
        for (var ai = 0; ai < col.count; ai += Math.max(1, (col.count / 50) | 0)) {
          maxA = Math.max(maxA, col.getW(ai) / scale);
        }
        if (maxA < 0.05) c.visible = false;
      }
      c.material.roughness = 0.8;
      c.material.metalness = 0.0;
      c.material.needsUpdate = true;
    } else {
      // priority 3: no color data anywhere (headphone cups, headband) --
      // recreate the silver look. Fresh material each time, since the
      // loader shares one default across such meshes.
      c.material = new THREE.MeshStandardMaterial({
        color: SILVER_COLOR, metalness: SILVER_METAL, roughness: SILVER_ROUGH
      });
    }
  });
}

/* ----------------- load & assemble the base character ----------------- */
new THREE.GLTFLoader().load(MODEL_URL, function (gltf) {
  character = gltf.scene;
  // note: gltf.animations may contain a broken single-keyframe action
  // from Blender; it is intentionally not played.

  stripJunk(character);
  styleMeshes(character);

  // ---- split into body / head / hands / feet by position ----
  character.updateMatrixWorld(true);
  var meshes = [];
  character.traverse(function (c) { if (c.isMesh) meshes.push(c); });

  var full = new THREE.Box3().setFromObject(character);
  var minY = full.min.y, H = full.max.y - full.min.y;
  var cx = (full.min.x + full.max.x) / 2;

  var headParts = [], handCandidates = [];
  var torsoX = cx, torsoW = 0;
  var tmpBox = new THREE.Box3(), tmpC = new THREE.Vector3(), tmpS = new THREE.Vector3();
  meshes.forEach(function (m) {
    if (!m.visible) return;
    tmpBox.setFromObject(m);
    tmpBox.getCenter(tmpC); tmpBox.getSize(tmpS);
    var rel = (tmpC.y - minY) / H;
    var small = tmpS.x < 0.18 * H && tmpS.y < 0.18 * H && tmpS.z < 0.18 * H;
    if (!small && rel > 0.25 && rel < 0.55 && tmpS.x > torsoW) {
      torsoW = tmpS.x; torsoX = tmpC.x;                             // remember the torso center
    }
    if (small && rel > 0.3 && rel < 0.5) handCandidates.push(m);   // floating hand sphere(s)
    else if (rel > 0.5) headParts.push(m);                          // face, hair, eyes, earrings
    else if (small && rel < 0.15) {                                 // feet: forward + apart
      var wp = new THREE.Vector3();
      m.getWorldPosition(wp);
      var side = wp.x >= cx ? 1 : -1;
      m.position.x += side * FEET_APART;
      m.position.z += FEET_FORWARD;
    }
  });

  headGroup = new THREE.Group();
  character.add(headGroup);
  headParts.forEach(function (m) { headGroup.attach(m); });

  handL = new THREE.Group();
  character.add(handL);
  handR = new THREE.Group();
  character.add(handR);

  // group hand candidates by distinct location (exports sometimes stack
  // duplicates in the same spot); use bbox centers, not object origins,
  // since joined-mesh primitives all share one origin
  var distinct = [];
  handCandidates.forEach(function (m) {
    var c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
    var hit = null;
    distinct.forEach(function (g) { if (g.center.distanceTo(c) < 0.05) hit = g; });
    if (hit) { hit.meshes.push(m); }
    else distinct.push({ center: c, meshes: [m] });
  });
  distinct.forEach(function (g) {                       // hide stacked duplicates
    for (var d = 1; d < g.meshes.length; d++) g.meshes[d].visible = false;
  });
  distinct.sort(function (a, b) { return a.center.x - b.center.x; });

  if (distinct.length >= 2) {
    // model has both hands: keep the left one's designed spread and make
    // both symmetric about the torso center (some exports are off-center)
    var last = distinct.length - 1;
    var spread = Math.abs(distinct[0].center.x - torsoX) - HAND_TUCK;
    handL.attach(distinct[0].meshes[0]);
    handR.attach(distinct[last].meshes[0]);
    handL.position.x = (torsoX - spread) - distinct[0].center.x;
    handR.position.x = (torsoX + spread) - distinct[last].center.x;
    handL.position.z = HAND_FORWARD;
    handR.position.z = HAND_FORWARD;
  } else if (distinct.length === 1) {
    // one hand in the model: mirror it across the torso center
    handL.attach(distinct[0].meshes[0]);
    handL.position.x = HAND_TUCK;
    var mirrored = distinct[0].meshes[0].clone();
    handR.add(mirrored);
    handR.position.x = 2 * (torsoX - distinct[0].center.x) - HAND_TUCK;
    handL.position.z = HAND_FORWARD;
    handR.position.z = HAND_FORWARD;
  } else {
    // no hands in the export: recreate them (plain cream spheres)
    var handGeo = new THREE.SphereGeometry(0.055 * H, 24, 24);
    var handMat = new THREE.MeshStandardMaterial({ color: 0xf6f8dd, roughness: 0.8 });
    var hy = minY + 0.405 * H, hx = 0.264 * H - HAND_TUCK, hz = 0.07;
    var mL = new THREE.Mesh(handGeo, handMat);
    mL.position.set(torsoX - hx, hy, (full.min.z + full.max.z) / 2 + hz);
    handL.add(mL);
    var mR = mL.clone();
    mR.position.x = torsoX + hx;
    handR.add(mR);
    handL.position.z = HAND_FORWARD;
    handR.position.z = HAND_FORWARD;
  }

  // feet on the ground, centered
  character.updateMatrixWorld(true);
  var box = new THREE.Box3().setFromObject(character);
  var center = box.getCenter(new THREE.Vector3());
  character.position.set(-center.x, -box.min.y, -center.z);
  height = box.max.y - box.min.y;
  pivot.add(character);

  // camera framings derived from the model's real size
  camHome.pos.set(0, height * 0.62, height * 1.85);
  camHome.look.set(0, height * 0.46, 0);
  camHead.pos.set(0, height * 0.78, height * 0.55);
  camHead.look.set(0, height * 0.76, 0);
  camera.position.copy(camHome.pos);
  camLook.copy(camHome.look);
  camera.lookAt(camLook);
}, undefined, function (err) {
  console.error('Could not load ' + MODEL_URL, err);
});

camera.position.copy(camHome.pos);
camera.lookAt(camHome.look);

/* ----------------- music head graft ----------------- */
/* Loads MUSIC_URL, aligns it with the base character, then keeps ONLY the
   head region (face + hair + headphones) and the floating notes. The base
   head is hidden, the donor head is grafted into the same headGroup (so it
   bobs identically), and the donor's body is thrown away. */
var musicOn = false;
var musicLoading = false;
var musicHeadParts = [];   // donor meshes grafted into headGroup
var hiddenHeadParts = [];  // original head meshes to restore later

function applyMusicHead() {
  if (musicOn || musicLoading || !character || !headGroup) return;
  musicLoading = true;

  new THREE.GLTFLoader().load(MUSIC_URL, function (gltf) {
    musicLoading = false;
    musicOn = true;

    var donor = gltf.scene;
    stripJunk(donor);
    styleMeshes(donor);

    // align the donor with the base character: same normalization (body
    // measured without the notes, feet at the ground, centered). Since
    // both glbs contain the same body, their heads then coincide.
    donor.updateMatrixWorld(true);
    var dMeshes = [];
    donor.traverse(function (c) { if (c.isMesh && c.visible) dMeshes.push(c); });

    var bodyBox = new THREE.Box3();
    dMeshes.forEach(function (m) {
      if (!NOTE_NAMES.test(m.name)) bodyBox.expandByObject(m);
    });
    var bCenter = bodyBox.getCenter(new THREE.Vector3());
    donor.position.set(-bCenter.x, -bodyBox.min.y, -bCenter.z);

    // parent the donor under the pivot while grafting, so world transforms
    // match the character's no matter where the pivot currently is
    pivot.add(donor);
    donor.updateMatrixWorld(true);

    var minY = bodyBox.min.y, Hb = bodyBox.max.y - bodyBox.min.y;

    var noteCandidates = [], headMeshes = [];
    var tmpBox = new THREE.Box3(), tmpC = new THREE.Vector3();
    dMeshes.forEach(function (m) {
      tmpBox.setFromObject(m);
      tmpBox.getCenter(tmpC);
      // relative height measured in the donor's ALIGNED space (feet at y=0)
      var r = tmpC.y / Hb;
      if (NOTE_NAMES.test(m.name)) noteCandidates.push({ mesh: m, center: tmpC.clone() });
      else if (r > 0.5) headMeshes.push(m);
      // everything else (body, hands, feet copy) stays in the donor and
      // gets removed with it below
    });

    // hide the original head, graft the donor head into the same group
    hiddenHeadParts = [];
    headGroup.children.slice().forEach(function (m) {
      if (m.visible) { m.visible = false; hiddenHeadParts.push(m); }
    });
    musicHeadParts = [];
    headMeshes.forEach(function (m) {
      headGroup.attach(m);
      musicHeadParts.push(m);
    });

    // notes: cluster parts (head + stem + flag) into whole notes and hang
    // them off the character so they follow her but float on their own
    noteAnims = [];
    var clusters = [];
    noteCandidates.forEach(function (cand) {
      var hit = null;
      clusters.forEach(function (cl) {
        cl.items.forEach(function (it) {
          if (it.center.distanceTo(cand.center) < 0.1 * Hb) hit = cl;
        });
      });
      if (hit) hit.items.push(cand);
      else clusters.push({ items: [cand] });
    });
    clusters.forEach(function (cl, i) {
      var g = new THREE.Group();
      character.add(g);
      var ctr = new THREE.Vector3();
      cl.items.forEach(function (it) { ctr.add(it.center); });
      ctr.multiplyScalar(1 / cl.items.length);
      g.position.copy(character.worldToLocal(ctr.clone()));
      cl.items.forEach(function (it) { g.attach(it.mesh); });
      noteAnims.push({ group: g, baseY: g.position.y, phase: i * 2.1 });
    });

    // the donor's leftover body copy is discarded
    pivot.remove(donor);
  }, undefined, function (err) {
    musicLoading = false;
    console.error('Could not load ' + MUSIC_URL, err);
  });
}

function removeMusicHead() {
  if (!musicOn) return;
  musicOn = false;
  musicHeadParts.forEach(function (m) { headGroup.remove(m); });
  musicHeadParts = [];
  noteAnims.forEach(function (n) { character.remove(n.group); });
  noteAnims = [];
  hiddenHeadParts.forEach(function (m) { m.visible = true; });
  hiddenHeadParts = [];
}

/* ----------------- animation loop ----------------- */
var clock = new THREE.Clock();
var wandering = false, wanderStart = 0;

function animate() {
  requestAnimationFrame(animate);
  var t = clock.getElapsedTime();

  if (wandering) {
    var w = (t - wanderStart) * 0.8;
    pivot.position.x = Math.sin(w) * height * 0.5;
    pivot.position.z = Math.sin(w * 2) * height * 0.22;
    pivot.rotation.y = Math.atan2(Math.cos(w), Math.cos(w * 2) * 0.9);
    if (w > Math.PI * 2) {
      wandering = false;
      pivot.position.set(0, 0, 0);
      pivot.rotation.y = 0;
    }
  }

  var s = Math.sin(t * BOB_SPEED);
  if (handL) handL.position.y = HAND_RAISE + s * HAND_AMP;
  if (handR) handR.position.y = HAND_RAISE + Math.sin(t * BOB_SPEED + HAND_PHASE) * HAND_AMP;
  if (headGroup) headGroup.position.y = s * HEAD_AMP;

  // floating music notes: each bobs, sways, and turns on its own beat
  for (var ni = 0; ni < noteAnims.length; ni++) {
    var n = noteAnims[ni];
    var nt = t * NOTE_SPEED + n.phase;
    n.group.position.y = n.baseY + Math.sin(nt) * NOTE_BOB * height;
    n.group.rotation.z = Math.sin(nt * 0.8) * NOTE_SWAY * 0.5;
    n.group.rotation.y = Math.sin(nt * 0.5) * NOTE_SWAY;
  }

  // camera fly animation (examine zoom in/out)
  if (camAnim) {
    var k = Math.min((performance.now() - camAnim.t0) / camAnim.dur, 1);
    var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOut
    camera.position.lerpVectors(camAnim.fromP, camAnim.toP, e);
    camLook.lerpVectors(camAnim.fromL, camAnim.toL, e);
    if (k >= 1) {
      var done = camAnim.onDone;
      camAnim = null;
      if (done) done();
    }
  }
  camera.lookAt(camLook);

  // speech bubble pinned above the head
  var head = new THREE.Vector3(pivot.position.x, height * 1.02, pivot.position.z);
  head.project(camera);
  var x = ( head.x * 0.5 + 0.5) * stage.clientWidth;
  var y = (-head.y * 0.5 + 0.5) * stage.clientHeight;
  bubble.style.left = Math.min(Math.max(x, 10), stage.clientWidth - 280) + 'px';
  bubble.style.top  = Math.max(y - 80, 10) + 'px';

  renderer.render(scene, camera);
}
animate();

/* ----------------- examine-head sequence ----------------- */
var examineDone = null;  // callback once overlay closes and camera returns
var gifTimer    = null;  // optional auto-close timer

function startExamine(onFinished) {
  examineDone = onFinished;
  bubble.classList.remove('show');
  flyCamera(camHead, 900, function () {
    overlay.classList.remove('novideo');
    overlay.classList.add('show');
    // gifs can't be play()ed or paused -- restarting means reloading
    // the src with a cache-buster so it begins from frame one
    headGif.src = gifSrc + '?' + Date.now();
    if (GIF_SECONDS > 0) {
      clearTimeout(gifTimer);
      gifTimer = setTimeout(endExamine, GIF_SECONDS * 1000);
    }
  });
}

function endExamine() {
  clearTimeout(gifTimer);
  overlay.classList.remove('show');
  flyCamera(camHome, 900, function () {
    var done = examineDone;
    examineDone = null;
    if (done) done();
  });
}

// gifs never fire 'ended' -- the overlay closes via the button,
// or automatically if GIF_SECONDS is set above
headGif.addEventListener('error', function () { overlay.classList.add('novideo'); });
videoClose.addEventListener('click', endExamine);

/* ----------------- dialogue engine ----------------- */
var typing = null;
var startNode = 'start'; // which node "Talk" opens on; advances via node.nextStart

function typeText(text, done) {
  bubble.classList.add('show');
  bubbleText.textContent = '';
  var i = 0;
  clearInterval(typing);
  typing = setInterval(function () {
    bubbleText.textContent = text.slice(0, ++i);
    if (i >= text.length) {
      clearInterval(typing);
      if (done) done();
    }
  }, 35);
}

function showOptions(options) {
  optionsEl.innerHTML = '';
  options.forEach(function (opt) {
    var b = document.createElement('button');
    b.textContent = opt.label;
    b.addEventListener('click', function () { goTo(opt.next); });
    optionsEl.appendChild(b);
  });
  optionsEl.classList.add('show');
}

function finishNode(node) {
  if (node.options && node.options.length) {
    showOptions(node.options);
  } else {
    if (node.nextStart) startNode = node.nextStart;
    setTimeout(function () {
      bubble.classList.remove('show');
      talkBtn.style.display = 'block';
    }, 2200);
  }
}

function goTo(nodeName) {
  var node = DIALOGUE[nodeName];
  if (!node) { console.warn('No dialogue node named "' + nodeName + '"'); return; }
  optionsEl.classList.remove('show');

  // head swaps happen as the line starts, so "putting them on"
  // reads while the headphones appear
  if (node.action === 'music')   applyMusicHead();
  if (node.action === 'nomusic') removeMusicHead();

  typeText(node.text, function () {
    if (node.action === 'walk') {
      wandering = true;
      wanderStart = clock.getElapsedTime();
      finishNode(node);
    } else if (node.action === 'examine') {
      // give the line a beat to land, then dive into the head;
      // options appear only after the gif closes
      setTimeout(function () {
        startExamine(function () { finishNode(node); });
      }, 900);
    } else {
      finishNode(node);
    }
  });
}

talkBtn.addEventListener('click', function () {
  talkBtn.style.display = 'none';
  goTo(startNode);
});

window.addEventListener('resize', function () {
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight);
});