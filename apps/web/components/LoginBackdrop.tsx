"use client";

import { useEffect, useRef } from "react";

/**
 * Full-screen animated backdrop for the login page, rendered live instead of shipping a
 * multi-megabyte video file:
 *  - a WebGL layer: a flowing, domain-warped light field over a moving perspective grid
 *  - a 2D layer: a drifting network of client nodes with signals travelling between them
 * Rendered at reduced resolution and paused when the tab is hidden, so it stays cheap on
 * phones. With "reduce motion" on, it draws one still frame.
 *
 * Set NEXT_PUBLIC_LOGIN_VIDEO to a video URL (e.g. /login-bg.mp4 in /public) to layer a
 * real video in as well.
 */

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r;
uniform float t;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/r;
  vec2 p=(gl_FragCoord.xy-.5*r)/r.y;
  float tt=t*.05;
  vec2 q=vec2(fbm(p*1.5+vec2(0.,tt)),fbm(p*1.5+vec2(5.2,1.3)-tt));
  vec2 w=vec2(fbm(p*2.+q*2.2+vec2(1.7,9.2)+tt*1.4),fbm(p*2.+q*2.2+vec2(8.3,2.8)-tt*1.1));
  float f=fbm(p*1.7+w*2.4);
  vec3 ink=vec3(.05,.05,.13);
  vec3 indigo=vec3(.17,.17,.40);
  vec3 violet=vec3(.33,.32,.66);
  vec3 teal=vec3(1.,.55,.0);
  vec3 col=mix(ink,indigo,smoothstep(.25,.95,f));
  col=mix(col,violet,smoothstep(.6,1.,w.y)*.55);
  col=mix(col,teal,smoothstep(.55,1.,f*w.x*1.75)*.75);
  float band=abs(sin(p.x*1.6+f*5.+t*.22));
  col+=teal*.18*pow(1.-band,10.)*smoothstep(-.4,.4,p.y+.2);
  float hz=-.18;
  float d=hz-p.y;
  if(d>0.){
    vec2 g=vec2(p.x/d,1./d+t*.45);
    float lx=abs(fract(g.x*.6)-.5);
    float ly=abs(fract(g.y*.6)-.5);
    float line=1.-smoothstep(.0,.035,min(lx,ly));
    float fade=smoothstep(.0,.35,d)*smoothstep(1.2,.25,d);
    col+=mix(teal,indigo,.35)*line*fade*.5;
  }
  col+=teal*.1*exp(-abs(d)*16.);
  col*=1.-.6*pow(length(uv-.5)*1.25,2.);
  col=pow(max(col,vec3(0.)),vec3(.92));
  gl_FragColor=vec4(col,1.);
}`;

function startShader(canvas: HTMLCanvasElement, still: boolean) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) return () => {};
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(prog, "r");
  const uT = gl.getUniformLocation(prog, "t");

  // Render at a fraction of the screen resolution: the field is soft, so it costs nothing visually.
  const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.55;
  const resize = () => {
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener("resize", resize);

  let raf = 0;
  const t0 = performance.now() - 20000;
  const frame = (now: number) => {
    gl.uniform2f(uR, canvas.width, canvas.height);
    gl.uniform1f(uT, (now - t0) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const onVis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !still) raf = requestAnimationFrame(frame);
  };
  document.addEventListener("visibilitychange", onVis);
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVis);
  };
}

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hub: boolean;
}
interface Pulse {
  a: number;
  b: number;
  k: number;
  speed: number;
}

function startNetwork(canvas: HTMLCanvasElement, still: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = 0;
  let h = 0;
  let nodes: Node[] = [];
  let pulses: Pulse[] = [];
  const LINK = () => Math.min(170, Math.max(110, w / 9));

  const seed = () => {
    const count = Math.round(Math.min(85, Math.max(28, (w * h) / 16000)));
    nodes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r: Math.random() * 1.4 + 0.8,
      hub: Math.random() < 0.14,
    }));
    pulses = [];
  };
  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  };
  resize();
  window.addEventListener("resize", resize);

  let raf = 0;
  let last = performance.now();
  const draw = (now: number) => {
    const dt = Math.min(48, now - last) / 16.67;
    last = now;
    ctx.clearRect(0, 0, w, h);
    const link = LINK();
    const link2 = link * link;

    for (const n of nodes) {
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      if (n.x < -20) n.x = w + 20;
      else if (n.x > w + 20) n.x = -20;
      if (n.y < -20) n.y = h + 20;
      else if (n.y > h + 20) n.y = -20;
    }

    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]!;
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > link2) continue;
        const alpha = (1 - Math.sqrt(d2) / link) * 0.32;
        ctx.strokeStyle = `rgba(201, 214, 234, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (!still && pulses.length < 14 && Math.random() < 0.0009 * dt) {
          pulses.push({ a: i, b: j, k: 0, speed: 0.008 + Math.random() * 0.012 });
        }
      }
    }

    pulses = pulses.filter((p) => {
      const a = nodes[p.a]!;
      const b = nodes[p.b]!;
      p.k += p.speed * dt;
      if (p.k >= 1) return false;
      const x = a.x + (b.x - a.x) * p.k;
      const y = a.y + (b.y - a.y) * p.k;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
      g.addColorStop(0, "rgba(255, 214, 150, 0.95)");
      g.addColorStop(1, "rgba(255, 149, 0, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      return true;
    });

    for (const n of nodes) {
      if (n.hub) {
        const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 900 + n.x);
        ctx.fillStyle = `rgba(255, 149, 0, ${0.14 + pulse * 0.14})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 7 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 200, 120, 1)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(186, 200, 255, 0.7)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (!still && !document.hidden) raf = requestAnimationFrame(draw);
  };
  const onVis = () => {
    cancelAnimationFrame(raf);
    last = performance.now();
    if (!document.hidden && !still) raf = requestAnimationFrame(draw);
  };
  document.addEventListener("visibilitychange", onVis);
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVis);
  };
}

export function LoginBackdrop() {
  const field = useRef<HTMLCanvasElement>(null);
  const net = useRef<HTMLCanvasElement>(null);
  const video = process.env.NEXT_PUBLIC_LOGIN_VIDEO;

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stops = [
      field.current ? startShader(field.current, still) : () => {},
      net.current ? startNetwork(net.current, still) : () => {},
    ];
    return () => stops.forEach((s) => s());
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden bg-[#14142e]">
      <canvas
        ref={field}
        className="absolute inset-0 size-full [animation:fade-in_1.2s_ease_both]"
      />
      {video && (
        <video
          src={video}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          className="absolute inset-0 size-full object-cover opacity-60 mix-blend-screen"
        />
      )}
      <canvas ref={net} className="absolute inset-0 size-full [animation:fade-in_2s_ease_both]" />
      {/* Scrims keep the text readable over any frame */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,transparent_0%,rgb(20_20_46/0.4)_70%)]" />
      <div className="absolute inset-0 bg-[#14142e]/35 lg:hidden" />
    </div>
  );
}
