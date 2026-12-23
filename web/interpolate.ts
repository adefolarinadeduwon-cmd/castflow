import weights from "./motion.json";
// Two texture ring. Predict nine relative translations using learned matching costs.
const fragment = `#version 300 es
precision highp float;
uniform sampler2D older;
uniform sampler2D newer;
uniform bool midway;
uniform vec3 weights;
in vec2 uv;
out vec4 color;
vec3 a(vec2 pt){return texture(older,pt).rgb;}
vec3 b(vec2 pt){return texture(newer,pt).rgb;}
float cost(vec2 p,vec2 d){return abs(dot(a(p-d)-b(p+d),vec3(.2126,.7152,.0722)));}
void main(){
 vec3 current=b(uv);
 if(!midway){color=vec4(current,1.);return;}
 vec2 stepSize=1./vec2(textureSize(newer,0));
 vec2 x=vec2(stepSize.x,0),y=vec2(0,stepSize.y);
 vec3 total=vec3(0);float mass=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec2 d=vec2(i,j)*stepSize;
 vec3 features=vec3(cost(uv,d),cost(uv+x,d)+cost(uv-x,d),cost(uv+y,d)+cost(uv-y,d));
 float w=exp(dot(weights,features));
 total+=w*.5*(a(uv-d)+b(uv+d));mass+=w;
 }
 color=vec4(mass<.001?current:total/max(mass,.001),1.);
}`;
export function interpolate(
  v: HTMLVideoElement,
  c: HTMLCanvasElement,
  report: (n: number) => void,
  fail: () => void,
) {
  const gl = c.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
  });
  if (!gl || !v.requestVideoFrameCallback) throw Error("WebGL2 unavailable");
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [
      gl.VERTEX_SHADER,
      `#version 300 es
 out vec2 uv;
 void main(){vec2 p=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`,
    ],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) || "Shader failed");
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error("Link failed");
  gl.useProgram(program);
  const textures = [gl.createTexture(), gl.createTexture()];
  for (const t of textures) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }
  gl.uniform3fv(gl.getUniformLocation(program, "weights"), weights);
  const flag = gl.getUniformLocation(program, "midway");
  let last = -1,
    index = 0,
    callback = 0,
    timeout = 0,
    generated = 0,
    start = performance.now();
  function draw(mid: boolean) {
    gl!.uniform1i(flag, Number(mid));
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  function frame(now: number, info: VideoFrameCallbackMetadata) {
    try {
      clearTimeout(timeout);
      if (gl!.isContextLost() || v.videoWidth * v.videoHeight > 2073600)
        throw Error();
      const dt = (info.mediaTime - last) * 1000;
      const changed = c.width !== v.videoWidth || c.height !== v.videoHeight;
      if (changed) {
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        gl!.viewport(0, 0, c.width, c.height);
      }
      index = 1 - index;
      for (let i = 0; i < 2; i++) {
        gl!.activeTexture(gl!.TEXTURE0 + i);
        gl!.bindTexture(gl!.TEXTURE_2D, textures[i]);
        if (changed || i === index || last < 0)
          gl!.texImage2D(
            gl!.TEXTURE_2D,
            0,
            gl!.RGBA,
            gl!.RGBA,
            gl!.UNSIGNED_BYTE,
            v,
          );
      }
      gl!.uniform1i(gl!.getUniformLocation(program, "older"), 1 - index);
      gl!.uniform1i(gl!.getUniformLocation(program, "newer"), index);
      if (last >= 0 && !changed && dt >= 24 && dt < 90) {
        draw(true);
        generated++;
        timeout = window.setTimeout(() => draw(false), dt / 2);
      } else draw(false);
      if (gl!.getError() !== gl!.NO_ERROR) throw Error();
      c.style.visibility = "visible";
      if (now - start >= 1000) {
        report((generated * 1000) / (now - start));
        generated = 0;
        start = now;
      }
      last = info.mediaTime;
      callback = v.requestVideoFrameCallback(frame);
    } catch {
      fail();
    }
  }
  callback = v.requestVideoFrameCallback(frame);
  return () => {
    clearTimeout(timeout);
    v.cancelVideoFrameCallback(callback);
    textures.forEach((t) => gl.deleteTexture(t));
    gl.deleteProgram(program);
  };
}
