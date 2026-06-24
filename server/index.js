import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import dotenv from 'dotenv';

import scanRouter from './routes/scan.js';
import organizeRouter from './routes/organize.js';
import aiRouter from './routes/ai.js';
import settingsRouter from './routes/settings.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '10mb';

app.use(cors());
app.use((req, res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// 健康检查不需要解析请求体，避免异常请求体影响服务探活
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(express.json({ limit: JSON_BODY_LIMIT }));

// API 路由
app.use('/api/scan', scanRouter);
app.use('/api/organize', organizeRouter);
app.use('/api/ai', aiRouter);
app.use('/api/settings', settingsRouter);

app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: `请求体过大，当前限制为 ${JSON_BODY_LIMIT}`
    });
  }

  next(error);
});

// 启动服务器
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║     📁 文件整理助手 - 后端服务                          ║
║                                                       ║
║     服务已启动: http://localhost:${PORT}                 ║
║                                                       ║
║     API 端点:                                         ║
║     • GET  /api/health        - 健康检查               ║
║     • POST /api/settings/test - 测试连接               ║
║     • GET  /api/settings/models - 获取模型列表         ║
║     • POST /api/scan          - 扫描目录               ║
║     • POST /api/ai/classify   - AI智能分类            ║
║     • POST /api/organize      - 执行整理               ║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
  `);
});
