# 文件整理助手 - 后端服务

## 快速开始

### 1. 安装依赖
```bash
cd server
npm install
```

### 2. 配置环境变量
复制 `.env.example` 为 `.env`，并填入你的 API Key：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的 OpenAI API Key：
```
OPENAI_API_KEY=sk-your-actual-api-key-here
```

### 3. 启动服务
```bash
npm run dev
```

服务启动后运行在 http://localhost:3001

## API 端点

### 健康检查
```
GET /api/health
```

### 目录操作
```
POST /api/scan          - 扫描目录
POST /api/scan/dialog  - 打开目录选择对话框
```

### AI 分类
```
POST /api/ai/classify  - AI 智能分类
```

### 整理执行
```
POST /api/organize/preview   - 预览整理操作
POST /api/organize/execute   - 执行整理操作
```

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PORT | 服务端口 | 3001 |
| OPENAI_API_KEY | OpenAI API Key | - |
| OPENAI_MODEL | AI 模型 | gpt-4o |
