#include <metal_stdlib>
using namespace metal;

// Sweep beams from the rig, with a separate specular footprint on the stage floor.
[[ stitchable ]] half4 cityLights(float2 position, half4 color, float2 size, float time, float intensity) {
    float2 uv = position / size;
    float2 cell = floor(uv * float2(510,252));
    float seed = fract(52.982 * fract(dot(cell, float2(0.06711, 0.005838))));
    float light = smoothstep(0.4, 0.95, float(color.r)) * smoothstep(0.45, 0.68, uv.y);
    float twinkle = sin(time * (1.6 + seed * 3.0) + 64.0 * seed);
    float3 glow = float3(1.0, 0.73, 0.4) * (0.27 * twinkle * light);
    float height = max(0.0, uv.y-0.075);
    float fog = (0.7 + 0.3*sin(uv.x*18.0 + uv.y*12.0 + time)) * (1.0-smoothstep(0.27,0.78,uv.y));
    float x = min(uv.x,1.0-uv.x);
    for (int i=0;i<3;i++) {
        float phase = float(i)*2.12;
        float origin = 0.145 + float(i)*0.127;
        float slope = 0.08 + 0.35*sin(time*1.19 + phase);
        float width = 0.004 + height*0.102;
        float d = (x-origin-slope*height)/width;
        float beam = exp(-d*d*1.65) * fog * smoothstep(0.0,0.04,height);
        float2 delta = (float2(x,uv.y)-float2(origin+slope*0.74,0.815))*float2(12.0,48.0);
        float reflection = exp(-dot(delta,delta));
        float3 tint = i==1 ? float3(1.0,0.53,0.12) : float3(0.13,0.74,1.0);
        glow += tint * (0.33 * beam + 0.49 * reflection);
    }
    return half4(color.rgb + half3(glow * intensity), color.a);
}
