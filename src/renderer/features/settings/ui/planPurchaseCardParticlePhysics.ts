// 中文：复现已确认实验星场的三维透视、闪烁、漂浮与悬停排斥。

/** 中文：已确认的粒子视觉参数，与正式套餐卡共用，不依赖实验页面。 */
export const APPROVED_PLAN_PARTICLE_SETTINGS = {
  /** 中文：每张套餐卡绘制的星点数量。 */
  particleCount: 400,
  /** 中文：实验调节器的密度值。 */
  density: 10,
  /** 中文：密度值映射后的三维空间范围。 */
  spread: 5.5,
  /** 中文：星点绘制亮度倍率。 */
  brightness: 2.8,
  /** 中文：透视投影前的星点基础直径。 */
  particleBaseSize: 50,
  /** 中文：按深度和随机值变化的尺寸幅度。 */
  sizeRandomness: 0.58,
  /** 中文：星点外围光晕强度。 */
  glow: 0.4,
  /** 中文：高频亮度闪烁强度。 */
  twinkle: 0.6,
  /** 中文：动画内部时钟倍率。 */
  speed: 0.12,
  /** 中文：星点沿镜头深度向前漂浮的速度。 */
  driftSpeed: 0.4,
  /** 中文：鼠标排斥影响半径，单位为 CSS 像素。 */
  hoverRadius: 110,
  /** 中文：鼠标排斥力度。 */
  particleHoverFactor: 1,
  /** 中文：粒子分布空间中的深度倍率。 */
  depth: 10,
  /** 中文：透视相机距离。 */
  cameraDistance: 20,
  /** 中文：实验中使用的星芒形状。 */
  shape: 'sparkle',
  /** 中文：实验粒子使用的纯白颜色。 */
  particleColor: '#ffffff',
  /** 中文：实验固定使用的设备像素比，避免高分屏改变小星点覆盖率。 */
  pixelRatio: 1,
  /** 中文：星芒着色器的抗锯齿软边宽度，单位为 CSS 像素。 */
  sparkleSoftEdge: 0.7,
} as const;

/** 中文：单个三维星点的位置和稳定随机数，用于计算投影与动画。 */
export interface PlanParticle {
  /** 中文：随机球体中的归一化横坐标。 */
  x: number;
  /** 中文：随机球体中的归一化纵坐标。 */
  y: number;
  /** 中文：随机球体中的归一化深度坐标。 */
  z: number;
  /** 中文：控制星点尺寸随机性的固定随机数。 */
  randomX: number;
  /** 中文：控制深度分布和闪烁频率的固定随机数。 */
  randomY: number;
  /** 中文：控制三轴轻微浮动的固定随机数。 */
  randomZ: number;
  /** 中文：控制闪烁相位及浮动相位的固定随机数。 */
  randomW: number;
}

/** 中文：悬停指针的卡片内坐标及启用状态。 */
export interface PlanParticlePointer {
  /** 中文：指针在卡片内的横坐标，单位为 CSS 像素。 */
  x: number;
  /** 中文：指针在卡片内的纵坐标，单位为 CSS 像素。 */
  y: number;
  /** 中文：指针是否位于卡片上。 */
  active: boolean;
}

/** 中文：单帧投影输入，统一提供尺寸、动画时间和可选指针位置。 */
export interface PlanParticleFrame {
  /** 中文：卡片宽度，单位为 CSS 像素。 */
  width: number;
  /** 中文：卡片高度，单位为 CSS 像素。 */
  height: number;
  /** 中文：星场内部时钟，已应用实验速度倍率。 */
  clock: number;
  /** 中文：星点沿深度方向累计漂浮的距离。 */
  travel: number;
  /** 中文：可选的卡片内鼠标位置。 */
  pointer?: PlanParticlePointer;
}

/** 中文：投影后用于 Canvas 绘制的屏幕坐标、尺寸、亮度和光晕。 */
export interface ProjectedPlanParticle {
  /** 中文：星点屏幕横坐标，单位为 CSS 像素。 */
  x: number;
  /** 中文：星点屏幕纵坐标，单位为 CSS 像素。 */
  y: number;
  /** 中文：透视后的星点直径，单位为 CSS 像素。 */
  diameter: number;
  /** 中文：乘以实验亮度后的最终不透明度。 */
  opacity: number;
  /** 中文：本帧闪烁系数，用于同步调节星芒长度。 */
  twinkle: number;
  /** 中文：光晕透明度，按实验光晕强度计算。 */
  glowOpacity: number;
  /** 中文：星芒扩展半径，单位为 CSS 像素。 */
  rayLength: number;
  /** 中文：星点在当前卡片中使用的形状。 */
  shape: 'sparkle';
}

/** 中文：根据档位序号生成可重复的随机序列，避免重渲染时星点跳动。 */
const createRandom = (
  /** 中文：套餐目录中的稳定序号，用作星场随机种子。 */
  variation: number
) => {
  let seed = (Math.trunc(variation) * 7919 + 1) >>> 0;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

/** 中文：创建确定性球状星场，匹配实验版的三维体积分布。 */
export function createPlanParticles(
  /** 中文：套餐目录顺序，为不同档位生成独立且稳定的星点布局。 */
  variation: number
): PlanParticle[] {
  const random = createRandom(variation);
  const particles: PlanParticle[] = [];

  for (
    let index = 0;
    index < APPROVED_PLAN_PARTICLE_SETTINGS.particleCount;
    index += 1
  ) {
    let x = 0;
    let y = 0;
    let z = 0;
    let length = 0;
    do {
      x = random() * 2 - 1;
      y = random() * 2 - 1;
      z = random() * 2 - 1;
      length = x * x + y * y + z * z;
    } while (length > 1 || length === 0);

    const radius = Math.cbrt(random());
    particles.push({
      x: x * radius,
      y: y * radius,
      z: z * radius,
      randomX: random(),
      randomY: random(),
      randomZ: random(),
      randomW: random(),
    });
    // 中文：与已确认实验序列保持相同的每粒子随机消耗步数。
    random();
  }

  return particles;
}

/** 中文：将实验版三维粒子投影到卡片，并计算透视尺寸、闪烁与悬停位移。 */
export function projectPlanParticle(
  /** 中文：待投影的稳定三维粒子数据。 */
  particle: PlanParticle,
  /** 中文：本帧尺寸、动画时间和鼠标位置。 */
  frame: PlanParticleFrame
): ProjectedPlanParticle | null {
  const settings = APPROVED_PLAN_PARTICLE_SETTINGS;
  const aspect = frame.width / Math.max(frame.height, 1);
  const focal = 1 / Math.tan((7.5 * Math.PI) / 180);
  const { randomX, randomY, randomZ, randomW } = particle;
  const bobX =
    Math.sin(frame.clock * randomZ + 6.28 * randomW) * (0.1 + 1.4 * randomX);
  const bobY =
    Math.sin(frame.clock * randomY + 6.28 * randomX) * (0.1 + 1.4 * randomW);
  const bobZ =
    Math.sin(frame.clock * randomW + 6.28 * randomY) * (0.1 + 1.4 * randomZ);
  const worldX = particle.x * settings.spread + bobX;
  const worldY = particle.y * settings.spread + bobY;
  const span = settings.spread * settings.depth * 2 + 3;
  const wrappedDepth =
    (((randomY * span + bobZ + frame.travel) % span) + span) % span;
  const worldZ = wrappedDepth - span / 2;
  const ahead = settings.cameraDistance - worldZ;

  if (ahead < 0.1 || ahead > 100) return null;

  const depthFade = smoothstep(1, 4, ahead);
  const edgeFade = smoothstep(0, span * 0.1, wrappedDepth);
  const farFade = 1 - smoothstep(90, 100, ahead);
  const distance = Math.hypot(worldX, worldY, worldZ - settings.cameraDistance);
  const diameter =
    (settings.particleBaseSize *
      (1 + settings.sizeRandomness * (randomX - 0.5))) /
    Math.max(distance, 1);
  const coverage = Math.min(1, diameter * diameter);
  const twinkle =
    1 -
    settings.twinkle *
      0.6 *
      (0.5 + 0.5 * Math.sin(frame.clock * (6 + randomY * 14) + randomW * 40));
  const opacity = Math.min(
    1,
    coverage * twinkle * farFade * depthFade * edgeFade * settings.brightness
  );
  let x =
    ((worldX * focal) / aspect / ahead) * 0.5 * frame.width + frame.width / 2;
  let y = frame.height / 2 - ((worldY * focal) / ahead) * 0.5 * frame.height;

  if (frame.pointer?.active) {
    const deltaX = x - frame.pointer.x;
    const deltaY = y - frame.pointer.y;
    const distanceFromPointer = Math.hypot(deltaX, deltaY);
    const falloff = Math.exp(
      -(deltaX * deltaX + deltaY * deltaY) /
        (settings.hoverRadius * settings.hoverRadius)
    );
    if (distanceFromPointer > 0.001) {
      const push =
        settings.hoverRadius * 0.5 * falloff * settings.particleHoverFactor;
      x += (deltaX / distanceFromPointer) * push;
      y += (deltaY / distanceFromPointer) * push;
    }
  }

  const radius = diameter / 2;
  return {
    x,
    y,
    diameter,
    opacity,
    twinkle,
    glowOpacity: opacity * settings.glow * 0.4,
    rayLength: Math.max(1, radius * 1.6),
    shape: settings.shape,
  };
}

/** 中文：平滑映射边缘淡入淡出，保持与实验版 smoothstep 一致。 */
function smoothstep(edge0: number, edge1: number, value: number): number {
  const normalized = Math.min(
    1,
    Math.max(0, (value - edge0) / (edge1 - edge0))
  );
  return normalized * normalized * (3 - 2 * normalized);
}
