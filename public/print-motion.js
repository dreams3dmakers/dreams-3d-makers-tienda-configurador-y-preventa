'use strict';

document.querySelectorAll('.print-motion').forEach(mountPrintScene);

function mountPrintScene(printCanvas) {
const printContext = printCanvas.getContext('2d');
if (!printContext) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const layerCount = 38;
  const sides = 40;
  const models = {vase:145, gear:47, token:27};
  const tau = Math.PI * 2;
  function makeRings(model) { return Array.from({length:layerCount + 1}, (_, layer) => {
    const t = layer / layerCount;
    return Array.from({length:sides}, (_, side) => {
      const angle = side * tau / sides;
      const twist = angle + t * .75;
      const profile = 43 + 17 * Math.sin(t * Math.PI) - 11 * t;
      const radius = model === 'gear' ? 58 + (Math.cos(10 * angle) > .2 ? 11 : 0) :
        model === 'token' ? 68 - 3 * Math.cos(t * Math.PI * 2) : profile + 6.5 * Math.cos(8 * angle + 2 * t);
      return [Math.cos(twist) * radius, t * (models[model] || models.vase), Math.sin(twist) * radius];
    });
  }); }

  let model=printCanvas.dataset.model || 'vase';
  let rings=makeRings(model);
  let viewWidth = 0;
  let viewHeight = 0;
  let frame;
  let time = 0;
  let lastFrame = 0;
  let lastPaint = 0;
  let inView = false;

  let offset = 0;
  let desiredOffset = 0;
  let dpr = 1;


  function paint(elapsed) {
    if (!viewWidth || !viewHeight) return;
    const scale = Math.min(viewWidth / 320, viewHeight / 265);
    const cycle = Math.min(8,elapsed * 1.75);
    const building = cycle < 7;
    const progress = reducedMotion.matches ? 1 : Math.min(1, .075 + cycle / 7.55);
    const lastLayer = Math.max(1,Math.floor(progress * layerCount));
    const angle = -.6 + (reducedMotion.matches ? 0 : Math.sin(elapsed * .48) * .33) + offset;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const cx = viewWidth * .5, cy = viewHeight * .77;
    const project = ([x,y,z]) => {
      const depth = z * cosine + x * sine;
      return [cx + (x*cosine-z*sine)*scale,cy - (y*.94-depth*.35)*scale,depth + y*.17];
    };
    function polygon(points, fill, stroke) {
      printContext.beginPath();
      printContext.moveTo(points[0][0],points[0][1]);
      for (const [x,y] of points.slice(1)) printContext.lineTo(x,y);
      printContext.closePath();
      printContext.fillStyle = fill;
      printContext.fill();
      if (stroke) {
        printContext.strokeStyle = stroke;
        printContext.stroke();
      }
    }

    printContext.clearRect(0,0,viewWidth,viewHeight);
    const bed = [[-104,0,-94],[104,0,-94],[104,0,94],[-104,0,94]];
    polygon(bed.map(project),'rgba(7,13,12,.84)','rgba(181,232,180,.5)');
    printContext.strokeStyle = 'rgba(166,222,168,.15)';
    printContext.beginPath();
    for (let i=-80;i<=80;i+=16) {
      const [a,b,c,d]=[[i,0,-94],[i,0,94],[-104,0,i],[104,0,i]].map(project);
      printContext.moveTo(a[0],a[1]); printContext.lineTo(b[0],b[1]);
      printContext.moveTo(c[0],c[1]); printContext.lineTo(d[0],d[1]);
    }
    printContext.stroke();

    const vertices = rings.slice(0,lastLayer+1).map(ring => ring.map(project));
    const faces = [];
    for (let row=0;row<lastLayer;row++) {
      for (let side=0;side<sides;side++) {
        const next = (side+1)%sides;
        const points = [vertices[row][side],vertices[row][next],vertices[row+1][next],vertices[row+1][side]];
        const depth = points.reduce((sum,p)=>sum+p[2],0)/4;
        const facet = (side+.5)*tau/sides + angle;
        const light = Math.sin(facet-.32)*.5+.5;
        const shade = 32 + light*29 + row/layerCount*6;
        faces.push({points,depth,fill:'hsl('+((model === 'gear' ? 190 : model === 'token' ? 16 : 86)+row/layerCount*32)+' 73% '+shade+'%)'});
      }
    }
    faces.sort((a,b)=>a.depth-b.depth);
    for (const face of faces) polygon(face.points,face.fill,'rgba(13,29,18,.19)');
    polygon(vertices[lastLayer],'#172b20','#c6f58a');

    if (building && !reducedMotion.matches) {
      const tip = vertices[lastLayer][Math.floor(cycle*18)%sides];
      const [x,y] = tip;
      const w = scale*15;
      const glow = printContext.createRadialGradient(x,y,0,x,y,scale*17);
      glow.addColorStop(0,'#f4ffbd');
      glow.addColorStop(1,'#bbfd7100');
      printContext.fillStyle = glow;
      printContext.fillRect(x-scale*17,y-scale*17,scale*34,scale*34);
      polygon([[x-w,y-w*2.8],[x+w,y-w*2.8],[x+w,y-w*1.05],[x+w*.35,y-w*.5],[x-w*.35,y-w*.5],[x-w,y-w*1.05]],'#b4c7b9','#e7f9e7');
      polygon([[x-w*.32,y-w*.5],[x+w*.32,y-w*.5],[x,y]],'#151e18');
    }
  }

  function tick(at) {
    frame = undefined;
    if (lastFrame) time += Math.min(64,at-lastFrame)/1000;
    lastFrame = at;
    offset += (desiredOffset-offset)*.1;
    if (at - lastPaint >= 30) {
      paint(time);
      lastPaint = at;
    }
    if (time < 4.8) frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    const active = inView && !document.hidden && !printCanvas.closest('[hidden]');
    const shouldPlay = active && !reducedMotion.matches && time < 4.8;
    if (shouldPlay && frame === undefined) {
      lastFrame = 0;
      lastPaint = 0;
      frame = requestAnimationFrame(tick);
    } else if (!shouldPlay && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
    if (active && !shouldPlay) paint(time);
  }

  printCanvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const rect = printCanvas.getBoundingClientRect();
    desiredOffset = ((event.clientX-rect.left)/rect.width-.5)*.8;
  });
  printCanvas.addEventListener('pointerleave',()=>{ desiredOffset=0; });
  new ResizeObserver(([entry])=>{
    viewWidth=entry.contentRect.width;
    viewHeight=entry.contentRect.height;
    dpr=Math.min(1.5,devicePixelRatio||1);
    printCanvas.width=Math.round(viewWidth*dpr);
    printCanvas.height=Math.round(viewHeight*dpr);
    printContext.setTransform(dpr,0,0,dpr,0,0);
    paint(time);
  }).observe(printCanvas);
  new IntersectionObserver(([entry])=>{ inView=entry.isIntersecting; syncMotion(); }).observe(printCanvas);
  reducedMotion.addEventListener('change',syncMotion);
  document.addEventListener('visibilitychange',syncMotion);
  document.addEventListener('store-page-change',syncMotion);
  printCanvas.addEventListener('print-model-change',()=>{ model=printCanvas.dataset.model; rings=makeRings(model); time=0; syncMotion(); });

}

