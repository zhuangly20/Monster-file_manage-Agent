# 小小怪文件整理助手

面向 AI Hackathon 2026 决赛题"文件整理助手"的可运行工程。系统以**自然语言对话**为主入口，扫描真实 Windows 目录、结合文件元数据 / 路径上下文 / 正文摘要 / 低价值线索调用 AI 生成可解释的整理建议，用户在看板或对话中任意 DIY 调整、可撤回，确认后执行真实文件移动。

## 核心能力

- **自然语言整理**：对话即操作。"按内容整理桌面"、"把 PDF 单独拿出来"、"在学术下加子文件夹叫机器学习"——都是聊天框直接说
- **目录理解**：递归扫描真实目录，统计文件数 / 目录数 / 总大小 / 类型分布
- **语义分类**：对 TXT / MD / 代码 / CSV / PDF / DOCX / XLSX 提取内容摘要，结合时间线索调用 AI 生成"学术论文 / 项目代码 / 财务账单"等用途分类
- **低价值识别**：超过 6 个月未更新、默认命名、临时/备份文件 → 单独成类 + 附原因，**只标注不删除**
- **DIY 二次编辑**：对话框中说"加分类 / 删分类 / 抽取扩展名 / 改名 / 加子文件夹"，规则识别立即响应
- **多级细分**：分类完成后自动给"再细分一下"按钮，AI 按领域 / 学科生成子文件夹
- **撤回栈**：所有 DIY 操作进栈，30 步可逆
- **偏好学习**：跨会话记住分类风格 + 高频命名，欢迎语回顾，设置面板可视化
- **安全执行**：不删除、不覆盖（自动 `(N)` 重命名）、禁止系统目录、勾选才移动
- **AI 兜底**：未配 Key 或调用失败时本地规则兜底；前端明确告知用户"这是兜底不是真 AI"
- **双步连接测试**：测试连接同时验证端点 + 选中模型实跑，避免"端点通但产品未激活"陷阱

## 运行方式

前端：

```bash
npm install
npm run dev
```

后端（另开终端）：

```bash
cd server
npm install
npm run dev
```

浏览器打开 Vite 输出地址（默认 `http://localhost:5173`），后端默认 `http://localhost:3001`。

## API 配置

界面右上角齿轮图标打开设置：

1. 填 API Key
2. 填 Base URL（OpenAI 兼容协议）
3. 点"测试连接"——它会两步验证：先 `models.list` 拿模型列表，再用**选中模型**实跑一次最小 chat
4. 在模型列表里选一个**实测可用**的（绿色提示 "连接成功，模型 XXX 可用"）
5. 保存

推荐配置（一键可用）：

| 服务商 | Base URL | 推荐模型 |
|---|---|---|
| 阿里 dashscope | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` / `qwen-turbo` |
| Moonshot Kimi | `https://api.moonshot.cn/v1` | `kimi-k2-0905-preview` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| Ollama 本地 | `http://localhost:11434/v1` | 任意已 pull 的模型 |

也可以在 `server/.env` 中预设：

```
OPENAI_API_KEY=sk-xxx
OPENAI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
OPENAI_MODEL=qwen-plus
```

未配置 / 调用失败时，系统会用本地兜底规则生成基础分类，**前端会明确告诉用户"这次是兜底"**。

## 演示数据

生成可复现的混乱目录：

```bash
node scripts/create-demo-dataset.js
```

默认输出到桌面 `文件整理助手演示数据`。也可指定目录：

```bash
node scripts/create-demo-dataset.js "D:/demo-file-organizer"
```

## 推荐演示流程

1. 用脚本生成演示目录
2. 启动前后端，打开应用
3. 在聊天框点📁图标选目录，**触发扫描**
4. 看工作区概况：文件数、目录数、类型分布
5. 聊天框说"按内容整理这个文件夹"
6. 看智能整理面板：5+ 个语义分类、低价值文件单独一类
7. **DIY 演示**：说"把 PDF 单独拿出来" / "在学术下加子文件夹叫机器学习"
8. **多级细分**：点"把『学术论文』再细分一下"按钮
9. **撤回演示**：故意拖错一个文件，点撤回回退
10. **风险拒绝**：说"全部删掉"看响应
11. 点"确认执行"，看终端日志
12. 回到资源管理器看真实文件结构
13. 刷新应用，看欢迎语回顾偏好

## 验证命令

提交前必跑：

```bash
npm run build
node --check server/index.js
node --check server/routes/ai.js
node --check server/routes/organize.js
node --check server/routes/scan.js
node --check server/routes/settings.js
```

## 安全边界

- 不删除文件，不调用系统删除 API
- 不覆盖已有目标文件，冲突时自动 `(N)` 重命名
- 不允许将文件移动到 Windows 系统敏感目录（`Windows / Program Files / System32 / ProgramData\Microsoft`）
- 提供 `targetBaseDir` 时，执行端会拒绝工作目录外的目标路径
- 低价值文件默认不勾选、不移动
- 跨盘移动（`EXDEV`）容错：自动降级为 copyFile + unlink

## 项目结构

```
.
├── README.md                # 本文档
├── PROCESS.md               # 实现与过程主说明
├── ATTRIBUTIONS.md          # 开源依赖与许可证
├── package.json
├── index.html
├── vite.config.ts
├── src/                     # 前端
│   └── app/
│       ├── components/      # GlobalChat / Layout / MonsterIcon / views/
│       ├── context/         # AppContext（含用户偏好持久化）
│       └── services/        # apiService
├── server/                  # 后端
│   ├── index.js             # Express 入口
│   ├── routes/              # ai / organize / scan / settings
│   ├── utils/               # fileUtils / organizeUtils
│   ├── .env.example         # 配置模板
│   └── 启动服务.bat
├── scripts/
│   └── create-demo-dataset.js  # 演示数据生成
└── submission/              # 提交材料
    ├── 提交材料清单.md
    ├── 实现与过程说明_提交版.md
    ├── 评分点对照表.md
    ├── 答辩要点.md
    ├── 演示视频脚本.md
    ├── 演示录制检查清单.md
    ├── 运行验证指南.md
    └── 验证记录.md
```

## 文档导航

| 我想... | 看哪份 |
|---|---|
| 了解整体设计 | `PROCESS.md` |
| 看评分对应 | `submission/评分点对照表.md` |
| 准备答辩 | `submission/答辩要点.md` |
| 录视频 | `submission/演示视频脚本.md` + `submission/演示录制检查清单.md` |
| 跑通项目 | `submission/运行验证指南.md` |
| 打包提交 | `submission/提交打包建议.md` + `submission/提交材料清单.md` |
