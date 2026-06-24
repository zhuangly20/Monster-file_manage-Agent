import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(os.homedir(), 'Desktop', '文件整理助手演示数据');

const now = new Date();
const oldDate = new Date(now.getTime() - 240 * 24 * 60 * 60 * 1000);

const files = [
  {
    name: 'Q1财务报销汇总.txt',
    content: '财务 报销 发票 预算 一季度 市场活动 住宿 交通 餐饮 需要归档到财务资料。',
    mtime: now
  },
  {
    name: '客户会议纪要-融合项目.md',
    content: '# 会议纪要\n客户需求、项目里程碑、接口联调、风险跟踪、下周行动项。',
    mtime: now
  },
  {
    name: 'React学习笔记.md',
    content: '# React Hooks 学习\nuseState useEffect 组件拆分 状态管理 前端课程笔记。',
    mtime: now
  },
  {
    name: 'project-api-demo.js',
    content: 'function requestApi() { return fetch("/api/scan").then(r => r.json()); }',
    mtime: now
  },
  {
    name: '旅行照片-杭州.jpg',
    content: 'demo image placeholder',
    mtime: now
  },
  {
    name: '会议录屏-2026-05.mp4',
    content: 'demo video placeholder',
    mtime: now
  },
  {
    name: 'backup-old.bak',
    content: 'old backup file',
    mtime: oldDate
  },
  {
    name: 'temp-cache.tmp',
    content: '',
    mtime: oldDate
  },
  {
    name: '新建 文本文档.txt',
    content: '',
    mtime: oldDate
  },
  {
    name: 'archive-legacy.zip',
    content: 'demo archive placeholder',
    mtime: oldDate
  }
];

async function main() {
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(root, { recursive: true });
  await fs.mkdir(path.join(root, '混合旧目录'), { recursive: true });

  for (const file of files) {
    const targetDir = ['backup-old.bak', 'temp-cache.tmp'].includes(file.name)
      ? path.join(root, '混合旧目录')
      : root;
    const filePath = path.join(targetDir, file.name);
    await fs.writeFile(filePath, file.content, 'utf8');
    await fs.utimes(filePath, file.mtime, file.mtime);
  }

  console.log(`演示数据已生成: ${root}`);
  console.log('建议演示流程: 扫描该目录 -> 按内容分类 -> 查看低价值提示 -> 取消勾选一个文件 -> 确认执行。');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
