/** 只显示实际构建地址的来源，避免在终端和窗口中泄露路径、凭据或参数。 */
export const describeDevApi = (baseUrl: string) => {
  const { origin, hostname } = new URL(baseUrl);
  const official = origin === 'https://api.simpleloop.cn';
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  const badge = official ? '生产' : local ? '本地' : '自定义';
  const warning = official ? ' · 真实计费' : '';
  return { badge, message: `${badge} · ${origin}${warning}` };
};
