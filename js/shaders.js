// Every material and lens effect, for WebGL 2. The recipes are those of Art/import_unreal.py; lengths are centimetres, X right, Y towards the audience, Z up.
export const Lamps = 14;
const Head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
layout(std140) uniform Scene {
  mat4 VP, MoonVP; vec4 Eye, Moon, Fire, LampP[${Lamps}], LampC[${Lamps}], Mage[2], Misc, Right, Up, Ahead, Lens;
}; // Eye.w time | Moon.w strength | Fire four strengths | LampP.w 1/reach | Mage.w how tall it stands | Misc: lamps, lightning, mirror, width of the picture | Lens: 1/width, 1/height, half width and height at distance 1
#define T Eye.w
#define sat(x) clamp(x, 0., 1.)
#define power(x, y) pow(max(x, 0.), y)   // of a number just below zero, pow gives no number at all: a black dot
const float PI = 3.14159265;
`;
const Noise = `
float h1(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p, int o) { float a = .5, s = 0.; for (int k = 0; k < o; k++) { s += a * n3(p); p = p * 2.03 + 11.7; a *= .5; } return s; }
`;
// The same, but with a loop whose start the compiler cannot know: it would otherwise write out hundreds of steps and take seconds
const Slowly = Noise.replace('int k = 0', 'int k = int(min(T, 0.))');

// ---------- solid things. KIND: 0 floor, 1 stone with baked light, 2 stone far away, 3 iron with baked light, 4 cloth, 5 gold, leather and wood, 6 glowing, 7 crystal
const SolidV = `
layout(location = 0) in vec4 aP; layout(location = 1) in vec4 aN; layout(location = 2) in vec4 aA; layout(location = 3) in vec4 aB; layout(location = 4) in vec2 aUV;
layout(location = 5) in vec4 iA; layout(location = 6) in vec4 iB; layout(location = 7) in vec4 iC; // rows of a transform, when there are many of the same
uniform vec4 Fit; uniform mat4 Model; uniform vec2 Sway;
out vec3 P, N, Lp; out vec4 A, B; out vec2 uv;
void main() {
  Lp = Fit.xyz + Fit.w * aP.xyz; vec3 n = aN.xyz + vec3(0., 0., 1e-4);
#ifdef MANY
  P = vec3(dot(iA, vec4(Lp, 1.)), dot(iB, vec4(Lp, 1.)), dot(iC, vec4(Lp, 1.))); N = normalize(vec3(dot(iA.xyz, n), dot(iB.xyz, n), dot(iC.xyz, n)));
#else
  P = (Model * vec4(Lp, 1.)).xyz; mat3 m = mat3(Model); vec3 s = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])); N = normalize(m * (n / max(s, 1e-9)));
#endif
#if KIND == 4
  vec3 q = P - Model[3].xyz; float low = sat(1. - q.z / 150.); low *= low * Sway.x; float k = q.x * .03 + q.y * .024; // stirs in the wind, more so towards the hem
  P += vec3(sin(T * 1.3 + k) * 3.4 + sin(T * 2.9 + k * 2.3) * 1.2, sin(T * 1.7 + k * 1.4 + 1.) * 3. + sin(T * 3.7 - k * 2.), sin(T * 2.3 + k * 2.) * .8) * low;
#endif
  A = aA; B = aB; uv = aUV * 32.; vec3 q2 = P; if (Misc.z > .5) q2.z = -q2.z;
#ifdef SHADOW
  gl_Position = MoonVP * vec4(P, 1.);
#else
  gl_Position = VP * vec4(q2, 1.);
#endif
}`;
const Light = `
uniform sampler2D tRock, tRockN, tNoise, tCloth, tMaskA, tMaskB, tSoft, tMirror; uniform sampler2DShadow tShadow;
const vec3 FireAt[4] = vec3[4](vec3(-590, -390, 190), vec3(590, -390, 190), vec3(-255, -880, 190), vec3(255, -880, 190)); const vec3 FireC = vec3(1., .42, .12), MoonC = vec3(.62, .76, 1.);
float fall(float d2, float reach) { float q = d2 * reach * reach; q = sat(1. - q * q); return q * q * 1e4 / (d2 + 150.); }
/** The wizards' shadows in the light of a fire or a spell: a robe with a pointed hat between here and the lamp. */
float robes(vec3 p, vec3 l) { float s = 1.; for (int i = 0; i < 2; i++) { vec2 d = l.xy - p.xy, to = Mage[i].xy - p.xy; float t = clamp(dot(to, d) / dot(d, d), 0., 1.), h = (p.z + (l.z - p.z) * t) / Mage[i].w, r = h < 115. ? mix(62., 27., pow(max(h, 0.) / 115., .8)) : h < 165. ? 31. : mix(26., 2., sat((h - 165.) / 60.)), soft = 5. + 60. * t * t;
  s *= 1. - smoothstep(r + soft, r - soft * .6, length(p.xy + d * t - Mage[i].xy)) * smoothstep(232., 205., h) * step(.001, t) * .93; } return s; }
float moonShade(vec3 p, vec3 n) {
  vec4 q = MoonVP * vec4(p + n * 2.5, 1.); vec3 c = q.xyz * .5 + .5; if (any(lessThan(c.xy, vec2(.01))) || any(greaterThan(c.xy, vec2(.99))) || c.z > .999) return 1.;
  float s = 0., a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)) / 1024.;
  const vec2 at[6] = vec2[6](vec2(.3, .1), vec2(-.7, .5), vec2(.2, -.95), vec2(1.3, .5), vec2(-1.2, -.7), vec2(.2, 1.5)); for (int i = 0; i < 6; i++) s += texture(tShadow, vec3(c.xy + m * at[i] * 1.5, c.z - .0012)); return s / 6.; }
/** What the night around looks like from here in one direction, for metal and wet things. */
vec3 around(vec3 r, float rough) {
  float up = r.z; vec3 c = mix(vec3(.030, .055, .13), vec3(.006, .010, .034), smoothstep(-.02, .7, up)); c = mix(c, vec3(.045, .04, .05), smoothstep(.05, -.35, up));
  float m = max(dot(r, vec3(0., -.9866, .1628)), 0.); c += vec3(.75, .82, 1.) * (pow(m, mix(260., 10., sqrt(rough))) * mix(1.3, .30, rough) + pow(m, 6.) * .10);
  float f = max(1. - abs(up + .02) * 2.6, 0.); return c + FireC * f * f * .11 * (1. + r.y * -.5) + vec3(.6, .7, 1.) * Misc.y * .35; }
struct Thing { vec3 col, n, glow; float rough, metal; };
vec3 lit(Thing s, vec3 p, vec3 v, float moon, vec4 fires, vec3 soft, float sheen) {
  vec3 f0 = mix(vec3(.04), s.col, s.metal), kd = s.col * (1. - s.metal) / PI, o = vec3(0.); float r = max(s.rough, .22), a = r * r, a2 = a * a, nv = max(dot(s.n, v), .02);
#define ADD(L, E) { float nl = dot(s.n, L); float w = sat((nl + sheen) / (1. + sheen)); vec3 h = normalize(L + v); float nh = max(dot(s.n, h), 0.), lh = max(dot(L, h), .05), d = nh * nh * (a2 - 1.) + 1.; o += (kd * w + f0 * min(a2 / (4. * PI * d * d * max(.1, lh * lh) * (r + .5)), 40.) * max(nl, 0.)) * (E); }
  if (moon > .004) ADD(Moon.xyz, MoonC * Moon.w * moon)
#define FIRE(i, x) if (fires.x > .004) { vec3 l = FireAt[i] - p; float d2 = dot(l, l); l /= sqrt(d2); ADD(l, FireC * Fire.x * fires.x * fall(d2, 1. / 1300.)) } // written out: ANGLE stumbles over v[i] of two vectors
  FIRE(0, x) FIRE(1, y) FIRE(2, z) FIRE(3, w)
  int n = int(Misc.x); for (int i = 0; i < n; i++) { vec3 l = LampP[i].xyz - p; float d2 = dot(l, l), k = fall(d2, LampP[i].w); if (k > .0004) { l /= sqrt(d2);
#if KIND == 0
    if (LampC[i].w > .5) k *= robes(p, LampP[i].xyz);
#endif
    ADD(l, LampC[i].rgb * k) } }
  return o + s.col * (1. - s.metal) * soft + s.glow;
}`;
const SolidF = `
in vec3 P, N, Lp; in vec4 A, B; in vec2 uv; layout(location = 0) out vec4 O;
#define Baked sat(A)   // at the smoothed edge of a very thin triangle it can be read from outside of it
uniform vec3 Tint, Rim, Flash; uniform vec4 Look; // stone: size of the pattern, wetness | cloth: rim strength | simple: roughness, metal | glow and crystal: power, only above this height
${Noise}
void put(vec3 c, float d) { c = min(max(c, 0.), 240.); O = vec4(c / (1. + max(c.r, max(c.g, c.b))), 60. / d); }   // squeezed, so that bright edges come out smooth; undone in the next step
void main() {
  vec3 to = Eye.xyz - P; if (Misc.z > .5) { if (P.z < 1.) discard; to.z = -Eye.z - P.z; to.z = Eye.z - P.z; to = vec3(Eye.xy, -Eye.z) - P; }
  float dist = length(to); vec3 v = to / dist, n = normalize(N + v * 1e-4); float depth = dot(vec3(P.xy, Misc.z > .5 ? -P.z : P.z) - Eye.xyz, Ahead.xyz);
#if KIND == 6
  put(Tint * Look.x * step(Look.y, P.z), depth);
#elif KIND == 7
  float f = power(1. - abs(dot(n, v)), 2.2), c = fbm(Lp * .09 + T * .12, 3); Thing s = Thing(Tint * .25, n, Tint * Look.x * (pow(c, 2.5) * 5. + f * .9), .14, 0.); vec3 r = reflect(-v, n);
  vec3 o = lit(s, P, v, .5, vec4(.6), vec3(.05), 0.) + around(r, .05) * (.05 + .95 * power(1. - abs(dot(n, v)), 5.)) * 1.2; put(o, depth);
#elif KIND == 4 || KIND == 5
  if (!gl_FrontFacing) n = -n; float ao = Baked.x;
#if KIND == 4
  vec3 t = texture(tCloth, uv * 3.).rgb, dx = dFdx(P), dy = dFdy(P); vec2 du = dFdx(uv), dv = dFdy(uv); vec3 tx = dx * dv.y - dy * du.y, ty = dy * du.x - dx * dv.x; float m = inversesqrt(max(max(dot(tx, tx), dot(ty, ty)), 1e-12)); vec2 q = t.rg * 2. - 1.; vec3 g = normalize(n + (tx * q.x + ty * q.y) * m * .8);
  float f = pow(1. - sat(dot(g, v)), 3.5); Thing s = Thing(Tint * mix(.55, 1.2, t.b) * (1. + f * 1.5), g, Rim * f * Look.x + Flash, .74, 0.); float sheen = .10;
#else
  vec3 t = texture(tNoise, uv * 2.).rgb; Thing s = Thing(Tint * mix(.6, 1.15, t.r), n, Flash, sat(Look.x + (t.g - .5) * .35), Look.y); float sheen = 0.;
#endif
  float up = s.n.z * .5 + .5; vec3 soft = (mix(vec3(.040, .042, .060), vec3(.085, .125, .27), up) + vec3(.09, .11, .17) * max(-s.n.y, 0.) + vec3(.10, .045, .015) * sat(-s.n.y * .6 + .4)) * .80 * ao * ao * ao;
  float near = mix(.55, 1., ao); vec3 o = lit(s, P, v, moonShade(P, n) * near, vec4(near), soft, sheen); vec3 r = reflect(-v, s.n), f0 = mix(vec3(.04), s.col, s.metal);
  o += around(r, s.rough) * (f0 + (1. - s.rough) * pow(1. - sat(dot(s.n, v)), 5.)) * ao * (s.metal > .5 ? 2.2 : .8); put(o, depth);
#elif KIND == 3
  vec3 t = texture(tNoise, P.xz / 60.).rgb; Thing s = Thing(vec3(.05, .05, .06) * mix(.6, 1.3, t.r), n, vec3(0.), .45, .6); vec3 soft = B.rgb * B.rgb * 1.6;
  put(lit(s, P, v, Baked.x, vec4(Baked.yzw, sat(B.w)), soft, 0.) + around(reflect(-v, n), .5) * .12, depth);
#else
  // Stone: the pattern comes from three sides, and rain stands where it lies flat
  vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; vec3 q = P / Look.x, qx = dFdx(q), qy = dFdy(q); vec4 a = vec4(0.); vec3 b = vec3(0.);
#define SIDE(k, s, back) if (k > .02) { vec4 c = vec4(textureGrad(tRock, q.s, qx.s, qy.s).rgb, 0.); vec3 m = textureGrad(tRockN, q.s, qx.s, qy.s).rgb; c.a = m.b; vec3 t = vec3(m.rg * 2. - 1., 0.); a += c * k; b += t.back * k; }
  SIDE(w.x, yz, zxy) SIDE(w.y, xz, xzy) SIDE(w.z, xy, xyz)
  vec3 g = normalize(n + b * 1.15); float big = texture(tNoise, P.xy / 1900. + P.z / 2600.).r; vec3 col = a.rgb * Tint * mix(.55, 1.25, big);
#if KIND == 0
  float flat_ = smoothstep(.93, .995, n.z), pool = smoothstep(.50, .64, texture(tNoise, P.xy / 1150. + .37).r + (.5 - a.g) * .12) * flat_ * Look.y, damp = sat(Look.y * .55 + pool);
  float rough = mix(mix(a.a, a.a * .5, damp), .045, pool); g = normalize(mix(g, vec3(0., 0., 1.), pool * .95)); col *= mix(1., .42, damp);
  vec2 at = vec2(P.x, -P.y) / 2160. + .5; vec3 ma = texture(tMaskA, at).rgb; vec2 mb = texture(tMaskB, at).rg; vec3 soft = texture(tSoft, at).rgb; soft *= soft * 1.6;
  float shut = 1.; for (int i = 0; i < 2; i++) shut *= 1. - .62 * smoothstep(105., 40., length(P.xy - Mage[i].xy)); vec4 fires = vec4(ma.gb, mb) * vec4(robes(P, FireAt[0]), robes(P, FireAt[1]), robes(P, FireAt[2]), robes(P, FireAt[3]));
  Thing s = Thing(col, g, vec3(0.), rough, 0.); vec3 o = lit(s, P, v, ma.r * moonShade(P, vec3(0., 0., 1.)), fires, soft * shut, 0.);
  // The mirror: the scene seen from under the floor, blurred as much as the stone is rough
  float nv = sat(dot(g, v)), fr = .035 + .965 * pow(1. - nv, 5.); vec2 sc = gl_FragCoord.xy * Lens.xy; vec2 bend = (g.xy - n.xy) * vec2(.05, .11) * (1. - pool * .6); vec2 rip = (texture(tNoise, P.xy / 210. + T * vec2(.012, .017)).rg - .5) * .006 * pool;
  float lod = mix(5.2, .3, smoothstep(.5, .05, rough)); vec3 m = vec3(0.); float sum = 0.; for (int i = -2; i <= 2; i++) { float k = exp(-float(i * i) * .35); m += textureLod(tMirror, sc + bend + rip + vec2(0., float(i) * .012 * rough * 2.6), lod).rgb * k; sum += k; }
  o += m / sum * fr * mix(.52, 1., pool) * mix(shut, 1., .5); put(o, depth);
#elif KIND == 1
  float wet = Look.y, lie = smoothstep(.5, .95, n.z); col *= mix(1., .62, wet * lie); Thing s = Thing(col, g, vec3(0.), mix(a.a, a.a * .6, wet * lie), 0.); vec3 soft = B.rgb * B.rgb * 1.6;
  vec4 fires = vec4(Baked.yzw, sat(B.w)); vec3 o = lit(s, P, v, Baked.x, fires, soft, 0.); o += around(reflect(-v, g), s.rough) * (.03 + .4 * pow(1. - sat(dot(g, v)), 5.) * (1. - s.rough)) * dot(soft, vec3(1.)); put(o, depth);
#else
  float up = n.z * .5 + .5; Thing s = Thing(col, g, vec3(0.), .9, 0.); vec3 soft = mix(vec3(.05, .055, .08), vec3(.10, .15, .32), up) * 1.1 + vec3(.20, .24, .36) * pow(max(-n.y, 0.), 2.); float nl = sat(dot(g, Moon.xyz)); put(col * (soft + MoonC * Moon.w * nl * .30) * mix(1., A.x, Look.z), depth);
#endif
#endif
}`;
const ShadowF = `out vec4 O; void main() { O = vec4(1.); }`;

// ---------- the sky, painted once (nebula and clouds) and then lit and moved every frame
const FullV = `out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 1., 1.); }`;
export const SkyWide = 2.7, SkyLow = -.55, SkyHigh = .95; // the part of the sky that is painted: radians across, and heights
const SkyDir = `vec3 dirOf(vec2 u) { float a = (u.x - .5) * float(${SkyWide}), z = mix(float(${SkyLow}), float(${SkyHigh}), u.y), r = sqrt(max(1. - z * z, 0.)); return vec3(sin(a) * r, -cos(a) * r, z); }
vec2 placeOf(vec3 d) { return vec2(atan(d.x, -d.y) / float(${SkyWide}) + .5, (d.z - float(${SkyLow})) / (float(${SkyHigh}) - float(${SkyLow}))); }`;
const SkyPaint = `in vec2 uv; layout(location = 0) out vec4 O; uniform float Layer; ${Slowly} ${SkyDir}
void main() {
  vec3 d = dirOf(uv), M = vec3(0., -.98666, .1628); float up = d.z;
  if (Layer < .5) {
    vec3 c = mix(vec3(.016, .036, .092), vec3(.0022, .0038, .015), smoothstep(-.02, .62, up)); c += vec3(.045, .022, .075) * exp(-abs(up - .02) * 6.);
    vec3 q = d * 1.7, w = vec3(fbm(q * 1.4 + 3., 4), fbm(q * 1.4 + 17., 4), fbm(q * 1.4 + 31., 4)) - .47; float a = fbm(q + w * .6, 6), b = fbm(q * 2.1 - w * .7 + 40., 5), veil = smoothstep(.40, .78, a), high = smoothstep(.02, .30, up);
    c += (vec3(.020, .075, .20) * veil + vec3(.16, .035, .20) * veil * smoothstep(.40, .70, b) + vec3(.01, .10, .12) * smoothstep(.55, .85, a) * smoothstep(.55, .35, b)) * high * .85; O = vec4(sqrt(c), veil);
  } else {
    vec2 az = normalize(d.xy); vec3 p = vec3(az * 3.1, up * 8.5), cw = (vec3(fbm(p * 1.3, 4), fbm(p * 1.3 + 9., 4), fbm(p * 1.3 + 21., 4)) - .47) * .9; float n = fbm(p * 1.5 + cw, 6), n2 = fbm(p * 1.5 + cw + vec3(-M.xy * .10, .22), 5); O = vec4(n, sat((n - n2) * 4. + .25), 0., 1.);
  }
}`;
const Sky = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tNebula, tClouds, tNoise, tMoon; ${Noise} ${SkyDir}
void main() {
  vec2 s = uv * 2. - 1.; vec3 d = normalize(Ahead.xyz + Right.xyz * s.x * Lens.z + Up.xyz * s.y * Lens.w); if (Misc.z > .5) d.z = -d.z; const vec3 M = vec3(0., -.98666, .1628); float up = d.z, x = acos(clamp(dot(d, M), -1., 1.)); vec2 at = placeOf(d);
  vec4 neb = texture(tNebula, at); vec3 c = neb.rgb * neb.rgb;
  for (int k = 0; k < 2; k++) { vec3 sc = d * (k > 0 ? 330. : 170.) + float(k) * 40., id = floor(sc); float h = h1(id + .5); if (h > (k > 0 ? .986 : .9945) - neb.a * .006) { vec3 f = fract(sc) - .5 - (vec3(h1(id + 3.), h1(id + 7.), h1(id + 9.)) - .5) * .5;
    float tw = .65 + .35 * sin(T * (1. + fract(h * 700.) * 3.) + h * 900.); c += exp(-dot(f, f) * (k > 0 ? 40. : 60.)) * tw * mix(vec3(.65, .82, 1.), vec3(1., .82, .62), h1(id + 1.)) * (k > 0 ? .7 : 2.4) * smoothstep(.03, .25, up) * smoothstep(.12, .3, x); } }
  const float R = .112; float inside = smoothstep(R + .0010, R - .0010, x);
  if (inside > 0.) { vec3 t1 = normalize(cross(M, vec3(0., 0., 1.))), t2 = cross(t1, M); vec2 mp = vec2(dot(d, t1), dot(d, t2)) / sin(R); c = mix(c, vec3(1., .95, .86) * pow(texture(tMoon, mp * .5 + .5).r, 1.35) * 1.32, inside); }
  c += vec3(.20, .27, .44) * (exp(-max(x - R, 0.) * 13.) * .30 + exp(-max(x - R, 0.) * 3.2) * .11) * (1. - inside);
  // a sea of cloud that never stops drifting, silver-edged towards the moon
  vec2 flow = (texture(tNoise, at * vec2(.8, .5) + T * .0011).rg - .5) * vec2(.035, .02) + vec2(sin(T * .012) * .05, 0.); vec2 cl2 = texture(tClouds, at + flow).rg; float n = cl2.r, li = cl2.g;
  float den = smoothstep(.40, .56, n - up * 2.3 + .02), to = pow(sat(dot(normalize(d.xy), vec2(0., -1.)) * .5 + .5), 6.); vec3 cl = mix(vec3(.006, .010, .026), vec3(.030, .046, .092), smoothstep(.3, .7, n)); cl += vec3(.30, .38, .58) * (li * .40 + 4. * den * (1. - den) * .26) * (.06 + to * .72); c = mix(c, cl, den);
  c += Misc.y * vec3(.5, .65, 1.) * (.10 + (li + n) * den * .8); O = vec4(c / (1. + max(c.r, max(c.g, c.b))), 0.);
}`;
const MoonPaint = `in vec2 uv; out vec4 O; ${Slowly} void main() { vec2 mp = uv * 2. - 1.; vec3 sp = vec3(mp, sqrt(sat(1. - dot(mp, mp)))); float sea = smoothstep(.40, .58, fbm(sp * 1.9 + 7.3, 5)), rough = fbm(sp * 8. + 2., 5), pit = smoothstep(.62, .74, n3(sp * 11. + 5.));
  float shade = mix(.34, .92, sea) * mix(.72, 1.18, rough) - pit * .035; shade *= mix(.35, 1.05, sat(dot(sp, normalize(vec3(-.35, .35, .87))))); O = vec4(vec3(shade), 1.); }`;

// ---------- air: fog, the glow around every light, then fire, smoke and mist. Half the size, laid over the picture afterwards
const Depth = `uniform sampler2D tSolid; float solid(vec2 at) { float a = texture(tSolid, at).a; return a > 0. ? 60. / a : 1e6; }`;
const Air = `in vec2 uv; layout(location = 0) out vec4 O; ${Depth} uniform sampler2D tNoise;
const vec3 FireAt[4] = vec3[4](vec3(-590, -390, 175), vec3(590, -390, 175), vec3(-255, -880, 175), vec3(255, -880, 175)); const vec3 FireC = vec3(.8, .336, .096);
void main() {
  vec2 s = uv * 2. - 1.; vec3 r = Ahead.xyz + Right.xyz * s.x * Lens.z + Up.xyz * s.y * Lens.w; float k = length(r); r /= k; float far = min(solid(uv) * k, 30000.); vec3 c = vec3(0.);
#define GLOW(at, e) { vec3 l = at - Eye.xyz; float b = dot(l, r), h = sqrt(max(dot(l, l) - b * b, 60.)); c += (e) * (atan((far - b) / h) + atan(b / h)) / h; }
  GLOW(FireAt[0], FireC * Fire.x) GLOW(FireAt[1], FireC * Fire.y) GLOW(FireAt[2], FireC * Fire.z) GLOW(FireAt[3], FireC * Fire.w)
  int n = int(Misc.x); for (int i = 0; i < n; i++) if (LampC[i].w > -.5) GLOW(LampP[i].xyz, LampC[i].rgb)
  c *= .007; vec3 end = Eye.xyz + r * far; float thick = 1. - exp(-max(far - 1100., 0.) * 1.3e-5 * (.45 + 2.2 * exp(-max(end.z, 0.) / 420.)));
  float low = smoothstep(60., -260., end.z) * smoothstep(900., 2600., far) * step(far, 29000.); float m = texture(tNoise, end.xy / 5200. + T * vec2(.0016, .0009)).r; thick = max(thick, low * (.12 + .62 * m)); // valleys of mist between the ruins
  float moon = pow(max(dot(r, vec3(0., -.98666, .1628)), 0.), 8.); vec3 fog = mix(vec3(.010, .020, .054), vec3(.060, .082, .15), moon * .7) + Misc.y * vec3(.10, .13, .2); O = vec4(fog * thick + c, thick * step(far, 29000.));
}`;
const PuffV = `layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec4 c; out vec2 uv; flat out vec4 C, D; out float At; // place and size | colour and age | seed, kind, turn
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = q; q = (q - .5) * a.w; float s = sin(c.z), k = cos(c.z); q = vec2(q.x * k - q.y * s, q.x * s + q.y * k); vec3 p = a.xyz; if (Misc.z > .5) p.z = -p.z; p += Right.xyz * q.x + Up.xyz * q.y; C = b; D = c; At = dot(p - Eye.xyz, Ahead.xyz); gl_Position = VP * vec4(p, 1.); }`;
const Puff = `in vec2 uv; flat in vec4 C, D; in float At; layout(location = 0) out vec4 O; ${Depth} uniform sampler2D tNoise;
void main() {
  float fade = Misc.z > .5 ? 1. : sat((solid(gl_FragCoord.xy * Lens.xy) - At) / 45.) * sat((At - 30.) / 120.); if (fade <= 0.) discard; vec2 p = uv * 2. - 1.; float r = length(p), e = sat(1. - r), Age = C.a, Seed = D.x, Kind = D.y; if (e <= 0.) discard; vec3 c = C.rgb;
#define S(a) textureLod(tNoise, a, 1.2)
  if (Kind > 1.5 && Kind < 2.5) { float g = exp(-r * r * 5.) - .0067; O = vec4(c * max(g, 0.) * (1. - Age) * fade, 0.); return; }
  if (Kind > 2.5) { float m = S(uv * .16 + vec2(Seed * 7.13, Seed * 3.71) + T * .004).r; m = smoothstep(.22, .80, m) * smoothstep(0., .75, e); float op = m * .22 * sat(sin(Age * PI)) * fade; op *= .8; O = vec4(c * op, op); return; }
  vec2 q = uv * .45 + vec2(Seed * 7.13, Seed * 3.71), warp = S(q * .8 + T * .035).rg - .5; float n = S(q + warp * .22).r * .6 + S(q * 2.3 - warp * .3 - T * .05).g * .4;
  float body = smoothstep(.0, .42, e * 1.5 + (n - .5) * 2.1 - Age * 1.15) * smoothstep(0., .3, e);
  if (Kind < .5) { float heat = sat(body * (e * 1.4 + n * .7) - Age * .55), op = body * .62 * (1. - Age * .6) * fade; O = vec4((c * mix(vec3(.30, .20, .30), vec3(1.05), smoothstep(.08, .62, heat)) + pow(heat, 6.) * mix(c, vec3(max(c.r, max(c.g, c.b))), .22) * 1.1) * body * (1. - Age * .6) * fade, op); return; }
  float op = body * .55 * sat((1. - Age) * 1.3) * fade; O = vec4(c * op * mix(.5, 1.3, n), op);
}`;

// ---------- light: sparks, lightning and lines; rings, circles, shields and balls of fire
const LineV = `layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec4 c; out vec2 q; out float At, Long; flat out vec3 C; // from, width | to | colour
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 f = a.xyz, t = b.xyz; if (Misc.z > .5) { f.z = -f.z; t.z = -t.z; } vec3 along = t - f; float len = max(length(along), .001); along /= len; vec3 mid = (f + t) * .5, side = cross(along, Eye.xyz - mid); side = normalize(side + 1e-5);
  float d = max(dot(mid - Eye.xyz, Ahead.xyz), 1.), px = d * Lens.w * 2. * Lens.y, w = max(a.w, px * 1.5); C = c.rgb * min(a.w / w * 1.0, 1.); // never thinner than a pixel, only fainter
  vec3 p = mix(f - along * w * .5, t + along * w * .5, k.x) + side * w * (k.y - .5) * 1.15; q = vec2((k.x * (len + w) - w * .5) / w, (k.y - .5) * 2.3); Long = len / w; At = dot(p - Eye.xyz, Ahead.xyz); gl_Position = At < 5. ? vec4(2., 2., 2., 1.) : VP * vec4(p, 1.); }`;
const Line = `in vec2 q; in float At, Long; flat in vec3 C; layout(location = 0) out vec4 O; ${Depth}
void main() { float over = max(max(-q.x, q.x - Long), 0.) * 2., f = sat(1. - q.y * q.y - over * over); if (Misc.z < .5) f *= smoothstep(-1., 3., solid(gl_FragCoord.xy * Lens.xy) - At); O = vec4(C * f * 1.5, 0.); }`;
const CardV = `uniform vec3 At, U, V; out vec2 uv; out vec3 P; out float Z; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1); P = At + U * (uv.x * 2. - 1.) + V * (uv.y * 2. - 1.); vec3 p = P; if (Misc.z > .5) p.z = -p.z; Z = dot(p - Eye.xyz, Ahead.xyz); gl_Position = VP * vec4(p, 1.); }`;
const CardF = `in vec2 uv; in vec3 P; in float Z; layout(location = 0) out vec4 O; ${Depth} float over() { return Misc.z > .5 ? 1. : smoothstep(-2., 4., solid(gl_FragCoord.xy * Lens.xy) - Z); }`;
const Rune = `${CardF} ${Noise} uniform vec3 Color; uniform float Power, Reveal, Sides;
void main() {
  vec2 p = uv * 2. - 1.; float r = length(p); if (r > 1.) discard; float a = atan(p.y, p.x + 1e-6) / 6.2831853 + .5, s = 0., fw = fwidth(r) * 1.5; const float w = .006;
#define RING(R, W) smoothstep(W + fw, W * .3, abs(r - (R)))
  s += RING(.96, w * 1.6) + RING(.88, w) + RING(.62, w * 1.3) + RING(.30, w); float spin = a + T * .02, k = fract(spin * 36.); s += step(abs(r - .92), .022) * step(.5, k) * .8;
  float id = floor(fract(spin + .003) * 18.), f = fract(fract(spin + .003) * 18.); vec2 g = vec2((f - .5) * 2.6, (r - .75) / .085); float a1 = h1(vec3(id, 1., 2.)), a2 = h1(vec3(id, 5., 3.)), a3 = h1(vec3(id, 2., 9.));
  if (abs(g.y) < 1. && abs(g.x) < .6) { float q = 1e3; q = min(q, abs(g.x - (a1 - .5) * .7)); q = min(q, a2 > .4 ? abs(g.y - g.x * (a3 > .5 ? 1.2 : -1.2) - (a1 - .5)) * .7 : 9.); q = min(q, a3 > .35 ? abs(g.y - (a2 > .5 ? .8 : -.8)) : 9.); s += smoothstep(.16, .06, q); }
  for (int j = 0; j < 2; j++) { float t = (j > 0 ? -1. : 1.) * T * .12 + float(j) * PI / Sides, sec = 6.2831853 / Sides, b = atan(p.y, p.x + 1e-6) + t; b = (fract(b / sec) - .5) * sec; s += smoothstep(w * 1.4 + fw, w * .3, abs(r * cos(b) - .62 * cos(sec * .5))) * step(r, .625); }
  s += exp(-r * r * 9.) * .12 + exp(-abs(r - .9) * 22.) * .10; s *= smoothstep(Reveal, Reveal - .06, fract(a + .25)); O = vec4(Color * s * Power * over(), 0.);
}`;
const Shock = `${CardF} uniform sampler2D tNoise; uniform vec3 Color; uniform float Age;
void main() { vec2 p = uv * 2. - 1.; float r = length(p), R = Age * .92, n = texture(tNoise, vec2(atan(p.y, p.x + 1e-6) * .4775, Age * .3)).b; if (r > 1.) discard;
  float s = exp(-abs(r - R) * mix(60., 16., Age)) * (r < R ? 1. : .45) + exp(-max(R - r, 0.) * 5.) * step(r, R) * .25; O = vec4(Color * s * mix(.5, 1.7, n) * power(1. - Age, 1.6) * 7. * smoothstep(1., .93, r) * over(), 0.); }`;
const BallV = `uniform vec4 Ball; out vec3 P; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec3 c = Ball.xyz, e = Eye.xyz; if (Misc.z > .5) { c.z = -c.z; } vec3 f = normalize(e - c), r = normalize(cross(f, Up.xyz)), u = cross(r, f); float d = length(e - c), k = Ball.w * d / sqrt(max(d * d - Ball.w * Ball.w, 1.)); P = c + (r * q.x + u * q.y) * k; gl_Position = VP * vec4(P, 1.); }`;
const BallF = `uniform vec4 Ball; in vec3 P; layout(location = 0) out vec4 O; ${Depth}
bool hit(out vec3 o, out vec3 d, out float t0, out float t1) { vec3 c = Ball.xyz; if (Misc.z > .5) c.z = -c.z; d = normalize(P - Eye.xyz); o = (Eye.xyz - c) / Ball.w; float b = dot(o, d), h = b * b - dot(o, o) + 1.; if (h < 0.) return false; h = sqrt(h); t0 = -b - h; t1 = -b + h; return true; }
float before(vec3 d, float t) { return Misc.z > .5 ? 1. : smoothstep(-3., 5., solid(gl_FragCoord.xy * Lens.xy) - t * Ball.w * dot(d, Ahead.xyz)); }`;
const Shield = `${BallF} uniform vec3 Color; uniform float Age, Face;
vec3 skin(vec3 d, vec3 v) { float F = power(1. - abs(dot(d, v)), 2.5); d.xy *= Face; vec2 u = vec2(atan(d.y, d.x + 1e-6) * 5.1, d.z * 6.5); const vec2 s = vec2(1., 1.7320508);
  vec4 h = floor(vec4(u, u - vec2(.5, 1.)) / s.xyxy) + .5, g = vec4(u - h.xy * s, u - (h.zw + .5) * s); vec2 c = dot(g.xy, g.xy) < dot(g.zw, g.zw) ? g.xy : g.zw; c = abs(c);
  float edge = smoothstep(.40, .5, max(dot(c, s * .5), c.x)), far = (d.x * .5 + .5) * 1.4 - Age * 2.2 + .1, wave = exp(-far * far * 26.); return Color * (edge * (.10 + wave * 2.6) + F * .7 + wave * .22) * power(1. - Age, 1.5) * 2.2; }
void main() { vec3 o, d; float a, b; if (!hit(o, d, a, b)) discard; O = vec4(skin(o + d * a, d) * before(d, a) + skin(o + d * b, d) * before(d, b), 0.); }`;
const Orb = `${BallF} ${Noise} uniform vec3 Hot, Cool, Core; uniform float Speed, Power, Thick;
void main() { vec3 o, d; float a, b; if (!hit(o, d, a, b)) discard; const int K = 18; float dt = (b - a) / float(K); vec3 p = o + d * (a + dt * h1(vec3(gl_FragCoord.xy, fract(T) * 60.))), light = vec3(0.); float clear = 1.;
  for (int k = 0; k < K; k++, p += d * dt) { float r = length(p); vec3 s = p * 2.6; float w = T * Speed; s += vec3(sin(w + p.z * 3.), cos(w * 1.1 + p.x * 3.), -w * 1.6) * .55;
    float n = fbm(s, 4), den = smoothstep(.28, .75, n + (1. - r) * .95 - .42) * smoothstep(1., .82, r), heat = sat(den * (1.25 - r)); vec3 c = mix(Cool, Hot, heat * heat) * heat * Power + pow(heat, 5.) * Core * 30.; light += clear * c * dt * 2.4; clear *= exp(-den * dt * Thick); }
  float f = before(d, a); O = vec4(light * f, (1. - clear) * f); }`;

// ---------- the lens
const Join = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tSolid, tAir; void main() { vec3 c = texture(tSolid, uv).rgb; c /= max(1. - max(c.r, max(c.g, c.b)), .004); vec4 a = texture(tAir, uv); O = vec4(c * (1. - a.a) + a.rgb, 1.); }`;
const Open = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tPic; void main() { vec4 c = texture(tPic, uv); c.rgb /= max(1. - max(c.r, max(c.g, c.b)), .004); O = c; }`;
const Down = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tPic; uniform vec3 Px; vec3 s(float x, float y) { return min(texture(tPic, uv + vec2(x, y) * Px.xy).rgb, vec3(Px.z)); }
void main() { O = vec4(s(0., 0.) * .125 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625 + (s(-2., -2.) + s(2., -2.) + s(-2., 2.) + s(2., 2.)) * .03125, 1.); }`;
const Rise = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tPic; uniform vec3 Px; vec3 s(float x, float y) { return texture(tPic, uv + vec2(x, y) * Px.xy).rgb; }
void main() { O = vec4((s(0., 0.) * 4. + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16. * Px.z, 1.); }`;
const Rays = `in vec2 uv; layout(location = 0) out vec4 O; uniform sampler2D tSolid; uniform vec3 MoonAt; void main() { vec2 to = MoonAt.xy - uv; vec3 c = vec3(0.); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), w = 1.;
  for (int i = 0; i < 20; i++) { vec2 p = uv + to * (float(i) + j) / 20. * .85; vec4 s = texture(tSolid, p); float d = length((p - MoonAt.xy) * vec2(Lens.z / Lens.w, 1.)); c += (s.a > 0. ? vec3(0.) : s.rgb) * exp(-d * 4.5) * w; w *= .965; } O = vec4(c / 14. * MoonAt.z, 1.); }`;
const Final = `in vec2 uv; out vec4 O; uniform sampler2D tPic, tBloom, tRays; uniform vec4 Film; // fringe, bloom, exposure, fade to black
vec3 aces(vec3 x) { x = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * x; vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .4329510) + .238081; return sat(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * (a / b)); }
void main() {
  vec2 q = uv - .5; float r2 = dot(q, q); vec2 f = q * (r2 * .5 + .02) * Film.x * .03; vec3 c = Film.x > .01 ? vec3(texture(tPic, uv + f).r, texture(tPic, uv).g, texture(tPic, uv - f).b) : texture(tPic, uv).rgb;
  c += texture(tBloom, uv).rgb * Film.y + texture(tRays, uv).rgb * vec3(.72, .84, 1.1); c *= Film.z * (1. - smoothstep(.16, .62, r2) * .62);
  float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.13), 0.); c = pow(c / .18, vec3(1.20)) * .18; c = aces(c); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float g = fract(sin(dot(gl_FragCoord.xy + fract(T) * 71., vec2(12.9898, 78.233))) * 43758.5453); c += (g - .5) * (.018 * (1. - sat(l)) + .004); O = vec4(c * Film.w, 1.);
}`;

const solid = (kind, more = '') => [`#define KIND ${kind}\n${more}`, SolidV, Light + SolidF];
export const recipes = {
  floor: solid(0), stone: solid(1), far: solid(2), farMany: solid(2, '#define MANY\n'), iron: solid(3), cloth: solid(4), simple: solid(5), glow: solid(6), crystal: solid(7), crystalMany: solid(7, '#define MANY\n'),
  shadow: ['#define KIND 5\n#define SHADOW\n', SolidV, ShadowF], shadowCloth: ['#define KIND 4\n#define SHADOW\n', SolidV, ShadowF], shadowMany: ['#define KIND 7\n#define MANY\n#define SHADOW\n', SolidV, ShadowF],
  skyPaint: ['', FullV, SkyPaint], moonPaint: ['', FullV, MoonPaint], sky: ['', FullV, Sky], air: ['', FullV, Air], puff: ['', PuffV, Puff], line: ['', LineV, Line], rune: ['', CardV, Rune], shock: ['', CardV, Shock], shield: ['', BallV, Shield], orb: ['', BallV, Orb],
  join: ['', FullV, Join], open: ['', FullV, Open], down: ['', FullV, Down], rise: ['', FullV, Rise], rays: ['', FullV, Rays], final: ['', FullV, Final],
};
export const sources = ([define, vertex, fragment]) => [Head.replace('\n', '\n') + define + vertex, Head + define + fragment];
