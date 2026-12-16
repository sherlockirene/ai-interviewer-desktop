// 隔离实例启动前检查 HTTP/gRPC 端口，避免复用其他应用的服务。
import { type Server, createServer } from 'node:net';

/** 暂时占用全部端口后统一释放；占用或绑定失败均拒绝启动。 */
export const assertQdrantPortsAvailable = async (
  ports: number[]
): Promise<void> => {
  const servers: Server[] = [];
  try {
    for (const port of ports) {
      const server = createServer();
      servers.push(server);
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen({ port, host: '127.0.0.1', exclusive: true }, resolve);
      });
    }
  } finally {
    await Promise.all(
      servers.map(
        server =>
          new Promise<void>(resolve => {
            if (!server.listening) return resolve();
            server.close(() => resolve());
          })
      )
    );
  }
};
