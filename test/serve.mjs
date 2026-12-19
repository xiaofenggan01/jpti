/**
 * 背景：无头浏览器走查需要一个静态服务，项目零依赖，不引入 serve 这类包。
 * 设计意图：把前面步骤里临时截图脚本里的服务抽成正式模块，端口从 8000 到 9000 随机取，
 *           避开 5000。只绑 127.0.0.1，只供自动化测试，不给用户当访问入口。
 * 约束：静态文件只从 ROOT 读，路径里带 .. 的一律 403。
 *       响应头带 no-store，配合走查脚本关缓存，测到的永远是当前文件。
 */

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * 背景：端口要随机，撞了要换。
 * 设计意图：监听失败只换端口重试，最多 30 次。
 * 约束：返回 { server, port }。调用方用完要 server.close()。
 *       文件读取失败一律 404，不向外抛。
 */
export async function startServer() {
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      let path = decodeURIComponent(url.pathname);
      if (path.endsWith('/')) {
        path += 'index.html';
      }
      const file = join(ROOT, normalize(path));
      if (!file.startsWith(ROOT)) {
        response.writeHead(403).end();
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end('not found');
    }
  });

  for (let attempt = 0; attempt < 30; attempt += 1) {
    const port = 8000 + Math.floor(Math.random() * 1001);
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          server.off('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, '127.0.0.1');
      });
      return { server, port };
    } catch {
      // 端口被占用，换一个
    }
  }
  throw new Error('8000 到 9000 之间找不到空闲端口');
}

// 直接运行本文件时起一个本地预览，npm start 走的就是这里。
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, port } = await startServer();
  console.log(`本地预览：http://127.0.0.1:${port}/　按 Ctrl+C 结束`);
  server.on('close', () => process.exit(0));
}
