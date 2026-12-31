#include <metal_stdlib>
using namespace metal;

// Keep buildings still. Only illuminate the windows and the smoke near the fireworks.
[[ stitchable ]] half4 cityLights(float2 position, half4 color, float2 size, float time, float intensity) {
    float2 uv = position / size;
    float2 cell = floor(uv * float2(320,180));
    float seed = fract(52.982 * fract(dot(cell, float2(0.06711, 0.005838))));
    float light = smoothstep(0.4, 0.95, float(color.r)) * smoothstep(0.44, 0.67, uv.y);
    float twinkle = sin(time * (0.8 + seed * 2.0) + 64.0 * seed);
    float2 left = uv - float2(0.13,0.14);
    float2 right = uv - float2(0.84,0.15);
    float flare = exp(-22.0 * dot(left,left)) * pow(0.5+0.5*cos(2.4*time), 6.0)
                + exp(-20.0 * dot(right,right)) * pow(0.5+0.5*sin(3.2*time), 8.0);
    float glow = (0.21 * twinkle * light + 0.16 * flare) * intensity;
    return half4(color.rgb + half3(1.0h, 0.65h, 0.32h) * half(glow), color.a);
}
