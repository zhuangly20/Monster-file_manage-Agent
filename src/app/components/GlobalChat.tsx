import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import { Bot, User, Send, Plus, StopCircle, CheckCircle2, FolderOpen, Loader2, Undo2 } from "lucide-react";
import { MonsterIcon } from "./MonsterIcon";
import { motion, AnimatePresence } from "motion/react";
import { useAppContext, IntentType, RealFile } from "../context/AppContext";
import { selectDirectory, scanDirectory, classifyFiles, previewOrganization, readMultipleFilesContent } from "../services/apiService";

const SUGGESTIONS = [
  { text: "帮我整理桌面上的文件", intent: "CLASSIFY" as IntentType },
  { text: "帮我按照内容整理该文件夹下的文件", intent: "CLASSIFY" as IntentType },
  { text: "帮我按照文件类型分类", intent: "CLASSIFY" as IntentType }
];

export function GlobalChat() {
  const navigate = useNavigate();
  const {
    messages,
    addMessage,
    setMaxAllowedStep,
    setCurrentIntent,
    isExecuting,
    setIsExecuting,
    selectedWorkspace,
    setSelectedWorkspace,
    categoriesByContent,
    setCategoriesByContent,
    setRealFiles,
    realFiles,
    setCategoriesByType,
    categoryHistory,
    setCategoryHistory,
    apiKey,
    baseURL,
    selectedModel,
    userPreferences,
    recordClassificationStyle,
    recordCategoryUsage,
    setIsSettingsOpen
  } = useAppContext();

  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showQuickPaths, setShowQuickPaths] = useState(false);
  const [quickPaths, setQuickPaths] = useState<{ name: string; path: string }[]>([]);
  const [pendingContext, setPendingContext] = useState<{
    workspace: string;
    files: { id: string; name: string; path: string; stats?: any }[];
  } | null>(null);
  const [existingCategories, setExistingCategories] = useState<any[]>([]);
  const [isSwitchingWorkflow, setIsSwitchingWorkflow] = useState(false);
  const [pendingSwitchCommand, setPendingSwitchCommand] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 撤回上一次分类操作
  const undoLastClassification = () => {
    if (categoryHistory.length > 0) {
      const lastState = categoryHistory[categoryHistory.length - 1];
      setCategoriesByContent(lastState);
      setCategoryHistory(prev => prev.slice(0, -1));
      addMessage({ role: 'system', content: '已撤回上一次的分类操作' });
    } else {
      addMessage({ role: 'system', content: '没有可撤回的操作' });
    }
  };

  // 保存分类到历史记录
  const saveToHistory = (categories: any[]) => {
    setCategoryHistory(prev => [...prev, JSON.parse(JSON.stringify(categories))]);
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // 加载快捷路径
  useEffect(() => {
    const loadQuickPaths = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/settings/user-paths');
        const data = await response.json();
        if (data.success && data.paths) {
          const paths = [
            { name: '桌面', path: data.paths.desktop },
            { name: '下载', path: data.paths.downloads },
            { name: '文档', path: data.paths.documents },
            { name: '图片', path: data.paths.pictures },
            { name: '视频', path: data.paths.videos },
            { name: '音乐', path: data.paths.music },
          ].filter(p => p.path);
          setQuickPaths(paths);
        }
      } catch (error) {
        console.error('获取快捷路径失败:', error);
      }
    };
    loadQuickPaths();
  }, []);

  const handleWorkspaceSelect = () => {
    // 直接调用后端 API 使用 PowerShell 打开文件夹选择器
    // 这样可以获取完整的绝对路径
    const handleSelect = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/scan/dialog', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        const data = await response.json();
        
        if (data.success && data.path) {
          handlePathSelected(data.path);
        } else if (data.message === 'cancelled') {
          // 用户取消选择，不做任何操作
        } else {
          addMessage({ role: 'system', content: data.message || '无法获取目录路径，请使用快捷路径选择。' });
          if (quickPaths.length > 0) {
            setShowQuickPaths(true);
          }
        }
      } catch (err) {
        console.error('获取目录失败:', err);
        addMessage({ role: 'system', content: '无法连接后端服务，请确保后端服务正在运行。' });
        if (quickPaths.length > 0) {
          setShowQuickPaths(true);
        }
      }
    };
    
    handleSelect();
  };

  const handleQuickPathSelect = (path: string) => {
    setShowQuickPaths(false);
    handlePathSelected(path);
  };

  // 处理路径选择后的逻辑
  const handlePathSelected = async (path: string) => {
    setSelectedWorkspace(path);
    addMessage({ role: 'system', content: `已锁定工作目录：${path}` });

    // 自动扫描目录
    setIsLoading(true);
    addMessage({ role: 'ai', content: "好的，先帮你瞅一眼这个目录里有什么……" });

    const result = await scanDirectory(path);
    setIsLoading(false);

    if (result?.success) {
      const { totalFiles, totalDirectories, totalSizeFormatted, categories } = result.stats;

      // 提取所有文件并保存到 Context（使用 file_0, file_1 等格式的 ID 与 AI 分类保持一致）
      const allFiles: RealFile[] = [];
      let fileIndex = 0;
      function extractFiles(node: any) {
        if (node.type === 'file') {
          const size = node.stats?.size || 0;
          const modified = node.stats?.modified || new Date().toISOString();
          allFiles.push({
            id: `file_${fileIndex++}`,  // 使用与 AI 分类一致的 ID 格式
            name: node.name,
            path: node.path,
            type: getFileType(node.extension),
            extension: node.extension || '',
            size: size,
            sizeFormatted: formatBytes(size),
            modified: modified,
            context: `修改于 ${new Date(modified).toLocaleDateString('zh-CN')}`
          });
        } else if (node.children) {
          node.children.forEach(extractFiles);
        }
      }
      extractFiles(result.data);
      setRealFiles(allFiles);

      // 中文化的类型映射，让回复更口语
      const typeNameMap: Record<string, string> = {
        document: '篇文档', spreadsheet: '个表格', presentation: '份演示',
        code: '个代码', image: '张图', video: '段视频', audio: '段音频',
        archive: '个压缩包', executable: '个可执行', other: '个其它'
      };
      const categorySummary = Object.entries(categories)
        .map(([k, v]) => `${v}${typeNameMap[k] || '个 ' + k}`)
        .join("、");

      // 6 个月没动过的"沉睡文件"，让 AI 回复有"我看到了"的感觉
      const sixMonthsAgo = Date.now() - 180 * 24 * 60 * 60 * 1000;
      const staleCount = allFiles.filter(f => f.modified && new Date(f.modified).getTime() < sixMonthsAgo).length;

      let tail = '';
      if (staleCount >= 3) {
        tail = `\n顺便提一句：其中 ${staleCount} 个文件超过半年没动过了，可能有些已经用不上了。要不要我按内容分一下，把可能没用的挑出来？`;
      } else if (totalFiles >= 30) {
        tail = `\n这个量级我建议**按内容分类**，体感会比按类型清爽不少。`;
      } else {
        tail = `\n你想我**按文件类型**分还是**按内容**分？说一句就行。`;
      }

      addMessage({
        role: 'ai',
        content: `看完啦～这个目录有 ${totalFiles} 个文件、${totalDirectories} 个文件夹，一共 ${totalSizeFormatted}。\n大致构成：${categorySummary}。${tail}`
      });
    } else {
      addMessage({ role: 'ai', content: "唔，这个目录我打不开 😥 路径对吗？或者权限够不够？换个目录试试看？" });
    }
  };

  // 获取文件类型
  function getFileType(extension: string): string {
    const ext = (extension || '').toLowerCase();
    if (['.doc', '.docx', '.pdf', '.txt', '.rtf'].includes(ext)) return 'document';
    if (['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg'].includes(ext)) return 'image';
    if (['.mp4', '.avi', '.mkv', '.mov', '.wmv'].includes(ext)) return 'video';
    if (['.mp3', '.wav', '.flac', '.aac'].includes(ext)) return 'audio';
    if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) return 'archive';
    if (['.js', '.ts', '.py', '.java', '.cpp', '.html', '.css', '.json'].includes(ext)) return 'code';
    return 'other';
  }

  function formatBytes(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  }

  // 判断是否为非整理类指令；如果是，返回回复内容；否则返回 null
  function classifyChitChat(text: string): string | null {
    const lowerText = text.toLowerCase().trim();

    // 整理意图优先：含明确整理关键词时不当闲聊
    const organizeKeywords = ['整理', '分类', '归类', '归档', '帮我整', '桌面', '下载', '文档', '图片', '视频', '音乐', 'd盘', 'e盘', 'c盘', '按类型', '按内容'];
    if (organizeKeywords.some(keyword => lowerText.includes(keyword))) {
      return null;
    }

    // 能力询问 / 帮助
    const capabilityPatterns = [
      /你.{0,4}(还能|能|可以|会).{0,4}(做|干|帮|提供|支持)/,
      /^(你能|你可以|你会)(做|干|帮|提供|支持)/,
      /(能力|功能|帮助|怎么用|使用说明|说明书|教程|介绍一下|有什么用)/,
      /^help$/, /^帮助$/, /^\?+$/, /^？+$/
    ];
    if (capabilityPatterns.some(p => p.test(lowerText))) {
      return [
        "我能帮你做这些事：",
        "• 🗂️ **扫描理解目录** — 看清楚里面都有什么，统计大小、类型、最近用没用",
        "• 🧩 **按类型分类** — TXT / Word / PDF / 图片 / 视频 / 压缩包……自动归类",
        "• 🧠 **按内容分类** — 读一眼内容，分出「学习资料」「财务账单」「项目代码」之类",
        "• 🚮 **挑出低价值文件** — 半年没动过的、默认命名的、临时文件，单独列出来给你看",
        "• ✋ **执行前必须你确认** — 我只是建议，移不移你说了算，绝不删除原文件",
        "",
        "想试试？点输入框左下角📁选个目录，或直接说「整理桌面」「按内容分一下下载文件夹」。"
      ].join("\n");
    }

    // 问候
    if (/^(你好|您好|嗨|hi|hello|哈喽|早上好|下午好|晚上好|晚安)[!！。.~]*$/.test(lowerText)) {
      return "你好！想理一理哪个文件夹？点输入框左下角📁选个目录，或者直接告诉我「整理桌面」「按内容分一下下载文件夹」就行。";
    }

    // 身份询问
    if (/(你是谁|叫什么名字|你叫啥|来自哪里|你多大|你的生日|你有感情)/.test(lowerText)) {
      return "我是小小怪，一个文件整理助手 🐲。专门帮你看懂一个乱糟糟的目录、理出条理，但不会替你删文件。要不要我先帮你看看桌面或下载文件夹？";
    }

    // 致谢
    if (/(谢谢|感谢|辛苦了|多谢|thx|thanks)/.test(lowerText)) {
      return "不客气～随时找我。还有其他文件夹要整吗？";
    }

    // 告别
    if (/(再见|拜拜|下次见|回头见|bye|byebye)/.test(lowerText)) {
      return "好嘞，下次见！记得回来收拾文件夹～";
    }

    // 闲聊兜底
    if (/(唱首歌|讲个笑话|讲故事|聊聊天|你在吗|在不在)/.test(lowerText)) {
      return "唱歌讲故事我不太会 😅 不过文件整理这事我挺擅长的——要不要先选个目录让我看看？";
    }

    return null;
  }

  // 把分类结果总结成一句口语化的话 + 细分快捷按钮
  function formatClassificationSummary(newCategories: any[], totalFiles: number, fallbackReason?: string): { content: string; actions?: any[] } {
    const nonLow = newCategories.filter(c => !c.isLowValue);
    const lowCount = newCategories
      .filter(c => c.isLowValue)
      .reduce((acc, c) => acc + (c.fileIds?.length || 0) + (c.subfolders?.reduce((s: number, sf: any) => s + (sf.fileIds?.length || 0), 0) || 0), 0);

    const topNames = nonLow.slice(0, 3).map((c: any) => `「${c.name}」`).join('、');
    const moreText = nonLow.length > 3 ? `等 ${nonLow.length} 个分类` : `${nonLow.length} 个分类`;

    let line1 = `我帮你把 ${totalFiles} 个文件分好了，主要有 ${topNames}${moreText}。`;
    if (lowCount > 0) {
      line1 += `另外挑出了 ${lowCount} 个可能没用的（半年没动 / 默认命名 / 临时文件），单独放在「低价值文件」里，你看完再决定。`;
    }

    // 如果是 AI 调用失败的兜底结果，明确告诉用户，并附"打开设置"
    if (fallbackReason) {
      return {
        content: `⚠️ AI 调用失败了：**${fallbackReason}**\n用的是本地关键词规则兜底，分类粒度比较粗。打开设置检查 API 配置后再试一次能拿到更好的结果。\n\n${line1}`,
        // @ts-ignore
        actions: [{ label: '打开设置', kind: 'open-settings' }]
      };
    }

    // 细分快捷按钮：取文件最多的前 2 个非低价值大类，提示用户可以进一步细分
    const candidatesForSubclass = nonLow
      .filter((c: any) => (c.fileIds?.length || 0) >= 3 && (!c.subfolders || c.subfolders.length === 0))
      .sort((a: any, b: any) => (b.fileIds?.length || 0) - (a.fileIds?.length || 0))
      .slice(0, 2);

    const actions: any[] = [];
    if (candidatesForSubclass.length > 0) {
      for (const cat of candidatesForSubclass) {
        actions.push({
          label: `把「${cat.name}」再细分一下`,
          kind: 'send-text',
          text: `把「${cat.name}」再细分一下`
        });
      }
    }

    const tail = actions.length > 0
      ? `\n\n如果觉得某一类还可以再细一点，点下面按钮直接说，或者告诉我「把 XX 单独拿出来」「加一个叫 XX 的分类」也行。`
      : `\n\n右边能拖拽调整，确认了就点「确认执行」。`;

    return { content: `${line1}${tail}`, actions: actions.length > 0 ? actions : undefined };
  }

  // 兼容旧名字
  function isNonOrganizeCommand(text: string): boolean {
    return classifyChitChat(text) !== null;
  }

  // 判断是否为删除指令
  function isDeleteCommand(text: string): boolean {
    const lowerText = text.toLowerCase().trim();

    // 白名单：明确表达"整理/分类/归类/移动"意图的不算删除请求，
    // 即使里面包含"清理"等词（例："清理一下桌面，按类型整理"）。
    const organizeIntent = /整理|分类|归类|归档|移动|分到|放到|挪到|organize|sort|classify/;
    const hasOrganizeIntent = organizeIntent.test(lowerText);

    // 高风险词：中文 + 英文，覆盖常见绕过表达
    const deletePatterns = [
      /删除|删掉|删光|删了|删一下|批量删|彻底删/,
      /清空|清理掉|清掉|清光/,
      /抹掉|抹去|擦掉|抹除/,
      /干掉|扔掉|扔了|丢掉|丢弃|废弃/,
      /移除|去除|剔除/,
      /放进回收站|送进回收站|进垃圾桶|送垃圾桶/,
      /\b(delete|remove|wipe|trash|erase|purge|discard)\b/
    ];

    const hasDeleteIntent = deletePatterns.some(p => p.test(lowerText));
    if (!hasDeleteIntent) return false;

    // 同时出现整理/分类意图时，不视为删除请求（如"清理一下并按内容整理"）。
    // 但若同时出现"全部"/"所有"等强删除限定，仍按删除处理。
    const strongDelete = /(全部|所有|整个|这些|那些).{0,4}(删|清|抹|扔|丢|移除|remove|delete|wipe)/;
    if (hasOrganizeIntent && !strongDelete.test(lowerText)) {
      return false;
    }

    return true;
  }

  // 含蓄弃用意图：用户没明说删除，但表达了"不想要这些文件"的意思。
  // 不应硬拒，也不应继续走分类。给出软选项让用户选下一步。
  function isVagueDiscardIntent(text: string): boolean {
    const lowerText = text.toLowerCase().trim();

    // 明确说删的走 isDeleteCommand
    if (/删|清空|抹|干掉|扔|丢|移除/.test(lowerText)) return false;

    const patterns = [
      /(都|全).{0,3}(不想要|没用|用不到|没必要|不需要|不要了|不要)/,
      /(这些|那些|这堆|这一堆|这一批).{0,6}(不想要|没用|用不到|没必要|不需要|不要了|不要)/,
      /^(没用|不要|不要了|用不上|没必要|都不要|都不要了)了?$/,
      /^我(不要|不要了|不想要|不想要了|不需要|不需要了|用不到|用不上)$/,
      /我.{0,4}(不想要|不需要|用不到)/
    ];
    return patterns.some(p => p.test(lowerText));
  }

  // 判断是否为工作流切换指令（用户想要切换到新的工作任务）
  function isWorkflowSwitchCommand(text: string): boolean {
    const lowerText = text.toLowerCase();
    
    // 如果包含工作空间关键词，可能是切换指令
    const pathKeywords = ['桌面', 'download', '文档', 'downloads', 'pictures', '图片', 'music', '音乐', 'videos', '视频', 'd盘', 'e盘', 'c盘'];
    
    // 如果指令包含整理相关词且同时提到路径，可能是切换
    const hasOrganizeIntent = lowerText.includes('整理') || lowerText.includes('分类') || lowerText.includes('帮我');
    const hasPathIntent = pathKeywords.some(keyword => lowerText.includes(keyword));
    
    return hasOrganizeIntent && hasPathIntent;
  }

  // 从用户指令中提取分类要求
  function extractClassificationRequest(text: string): { 
    customCategories: string[] | undefined; 
    userRequest: string | undefined;
    classificationType: 'type' | 'content' | 'subclass' | 'unknown';
    targetCategory?: string;
    isReadingFile?: boolean; // 是否是读取文件内容的请求
    targetFile?: string; // 目标文件名
  } {
    const lowerText = text.toLowerCase();

    // 检测是否是在现有分类基础上细分
    const subclassPatterns = [
      /对\s*(.+?)\s*(再|细分|分类|继续分)/,
      /在\s*(.+?)\s*基础上/,
      /继续细分/,
      /再.*分/,
      /md\s*文档.*内容/,
      /markdown.*内容/,
      /对\s*markdown/i,
      /对\s*md/i
    ];
    for (const pattern of subclassPatterns) {
      const match = text.match(pattern);
      if (match) {
        return { 
          customCategories: undefined, 
          userRequest: text, 
          classificationType: 'subclass',
          targetCategory: match[1]
        };
      }
    }

    // 检测是否读取文件内容的请求（这类请求不应该是分类请求）
    const readPatterns = [
      /读取.*内容/,
      /打开.*文件/,
      /查看.*内容/,
      /这个文件.*什么/,
      /这是什么/,
      /可以.*读取/,
      /帮我.*读取/,
      /内容.*是什么/,
      /是什么内容/
    ];
    for (const pattern of readPatterns) {
      if (pattern.test(lowerText)) {
        // 提取可能的文件名
        const fileMatch = text.match(/(.+?)\.(pdf|doc|docx|txt|md|word)/i);
        return {
          customCategories: undefined,
          userRequest: text,
          classificationType: 'unknown',
          isReadingFile: true,
          targetFile: fileMatch ? fileMatch[0] : undefined
        };
      }
    }

    // 明确检测"文件类型"关键词 - 直接按类型分类
    if (lowerText.includes('文件类型') || lowerText.includes('按类型')) {
      return {
        customCategories: undefined,
        userRequest: text,
        classificationType: 'type'
      };
    }

    // 明确检测"按内容"关键词 - 直接按内容分类
    if (lowerText.includes('按内容') || lowerText.includes('内容分类') || lowerText.includes('内容细分')) {
      return {
        customCategories: undefined,
        userRequest: text,
        classificationType: 'content'
      };
    }

    // 检测文件类型关键词
    const fileTypeKeywords = ['txt', 'word', 'pdf', 'excel', 'ppt', '图片', '视频', '音频', 
      '压缩包', '代码', '文档', '压缩', '分出来', '分离'];
    
    // 检测内容分类关键词
    const contentKeywords = ['学术', '项目', '答辩', '生活', '工作', '学习', '论文', 
      '报告', '资料', '照片', '账单', '合同', '素材'];

    const hasTypeIntent = fileTypeKeywords.some(k => lowerText.includes(k));
    const hasContentIntent = contentKeywords.some(k => lowerText.includes(k));

    // 检测是否包含分类相关的关键词
    const categoryKeywords = [
      '分成', '分类', '分为', '按照', '把', '将', '整理'
    ];
    const hasGeneralCategoryIntent = categoryKeywords.some(k => lowerText.includes(k)) && 
      (lowerText.includes('分') || lowerText.includes('类'));

    // 如果只是说"帮我分类"或类似模糊指令，返回 unknown 让用户确认
    const vaguePatterns = [
      /^帮我分类$/,
      /^帮我整理$/,
      /^分类$/,
      /^整理$/,
      /^整理文件$/,
      /^整理一下$/,
      /^帮我整理一下$/
    ];
    
    for (const pattern of vaguePatterns) {
      if (pattern.test(lowerText.trim())) {
        return { 
          customCategories: undefined, 
          userRequest: text, 
          classificationType: 'unknown'
        };
      }
    }

    if (hasGeneralCategoryIntent) {
      // 提取用户提到的具体分类名称
      const categories: string[] = [];

      // 提取常见的文件类型
      const fileTypes = ['txt', 'word', 'pdf', 'excel', 'ppt', '图片', '视频', '音频', '文档', '压缩包', '代码'];
      for (const type of fileTypes) {
        if (lowerText.includes(type)) {
          categories.push(type);
        }
      }

      // 提取引号中的分类名称
      const quotedMatches = text.match(/['""'']([^'"'']+)['""'']/g);
      if (quotedMatches) {
        quotedMatches.forEach(match => {
          const cat = match.replace(/['""'']/g, '');
          if (!categories.includes(cat)) {
            categories.push(cat);
          }
        });
      }

      // 提取顿号、分隔的分类名称
      const separators = ['、', ',', '，', '和', '与', '及'];
      for (const sep of separators) {
        if (text.includes(sep)) {
          const parts = text.split(sep);
          parts.forEach(part => {
            const trimmed = part.trim();
            const cleaned = trimmed
              .replace(/帮我把|帮我按|把|将|分|分类|整理/g, '')
              .trim();
            if (cleaned && cleaned.length > 0 && cleaned.length < 20 && !categories.includes(cleaned)) {
              categories.push(cleaned);
            }
          });
        }
      }

      // 判断是类型分类还是内容分类
      let classificationType: 'type' | 'content' = 'content';
      if (hasTypeIntent && !hasContentIntent) {
        classificationType = 'type';
      } else if (hasContentIntent && !hasTypeIntent) {
        classificationType = 'content';
      } else if (categories.some(c => fileTypes.includes(c))) {
        classificationType = 'type';
      }

      if (categories.length > 0) {
        return { customCategories: categories, userRequest: text, classificationType };
      }

      // 有分类意图但没提取到具体类别，询问用户
      return { 
        customCategories: undefined, 
        userRequest: text, 
        classificationType: 'unknown' 
      };
    }

    return { customCategories: undefined, userRequest: undefined, classificationType: 'unknown' };
  }

  function detectWorkspaceFromCommand(text: string): string | null {
    const lowerText = text.toLowerCase();
    
    const pathMappings: Record<string, string> = {
      '桌面': 'desktop',
      'desktop': 'desktop',
      '下载': 'downloads',
      'downloads': 'downloads',
      '文档': 'documents',
      'documents': 'documents',
      '我的文档': 'documents',
      '图片': 'pictures',
      'pictures': 'pictures',
      '我的图片': 'pictures',
      '音乐': 'music',
      'music': 'music',
      '我的音乐': 'music',
      '视频': 'videos',
      'videos': 'videos',
      '我的视频': 'videos',
      'd盘': 'D:\\',
      'd:': 'D:\\',
      'e盘': 'E:\\',
      'e:': 'E:\\',
      'c盘': 'C:\\',
      'c:': 'C:\\',
    };

    for (const [keyword, pathKey] of Object.entries(pathMappings)) {
      if (lowerText.includes(keyword)) {
        return pathKey;
      }
    }

    return null;
  }

  const resolveWorkspacePath = async (pathKey: string): Promise<string | null> => {
    if (pathKey.includes(':')) {
      return pathKey;
    }
    
    try {
      const response = await fetch('http://localhost:3001/api/settings/user-paths');
      const data = await response.json();
      if (data.success && data.paths[pathKey]) {
        return data.paths[pathKey];
      }
    } catch (error) {
      console.error('获取用户目录失败:', error);
    }
    return null;
  };

  // 合并分类逻辑
  // 从指令中识别用户提及的现有分类。
  // 既支持直接说分类名，也支持说扩展名（md / pdf）或类型词（图片 / 视频）
  function findCategoryByMention(text: string): any | null {
    const lower = text.toLowerCase();
    // 0) 提取「...」『...』""''中括号里的内容，作为最强匹配信号
    const quoted = text.match(/[「『""''](.+?)[」』""'']/);
    if (quoted) {
      const q = quoted[1].trim();
      // 完全相等
      let cat = categoriesByContent.find(c => !c.isLowValue && c.name === q);
      if (cat) return cat;
      // 双向 includes
      cat = categoriesByContent.find(c => !c.isLowValue && (c.name.includes(q) || q.includes(c.name)));
      if (cat) return cat;
    }
    // 1) 直接命中分类名（双向）
    for (const cat of categoriesByContent) {
      if (cat.isLowValue) continue;
      if (text.includes(cat.name)) return cat;
    }
    // 2) 通过扩展名间接定位：哪个分类里这个扩展名占比最高
    const extMatch = lower.match(/\b(md|markdown|pdf|docx?|xlsx?|pptx?|txt|csv|jpg|jpeg|png|gif|svg|mp3|mp4|avi|zip|rar|7z|js|ts|py|java|cpp|html|css|json)\b/);
    if (extMatch) {
      const ext = extMatch[1] === 'markdown' ? 'md' : extMatch[1];
      let best: { cat: any; hits: number } | null = null;
      for (const cat of categoriesByContent) {
        if (cat.isLowValue) continue;
        const allIds = [...cat.fileIds, ...cat.subfolders.flatMap((s: any) => s.fileIds)];
        const hits = realFiles.filter(f => allIds.includes(f.id) && (f.extension || '').toLowerCase().replace(/^\./, '') === ext).length;
        if (hits > 0 && (!best || hits > best.hits)) best = { cat, hits };
      }
      if (best) return best.cat;
    }
    // 3) 部分关键字命中：把分类名拆成 2-4 字片段试探
    for (const cat of categoriesByContent) {
      if (cat.isLowValue) continue;
      const name = cat.name;
      // 任意两字片段命中即视为提及该分类（例如分类「学业资料」+ 用户说「学习资料」时，"资料"匹配）
      for (let i = 0; i + 2 <= name.length; i++) {
        const frag = name.slice(i, i + 2);
        if (frag.length === 2 && text.includes(frag)) return cat;
      }
    }
    // 4) 类型词
    const typeMap: Record<string, string[]> = {
      '图片': ['图片', 'image', '照片'],
      '视频': ['视频', 'video'],
      '文档': ['文档', '资料'],
      '代码': ['代码', 'code'],
      '学习': ['学习', '学业', '学术', '课程'],
      '财务': ['财务', '账单'],
      '项目': ['项目', '工作']
    };
    for (const [, keys] of Object.entries(typeMap)) {
      if (keys.some(kw => text.includes(kw))) {
        const cat = categoriesByContent.find(c => !c.isLowValue && keys.some(kw => c.name.includes(kw)));
        if (cat) return cat;
      }
    }
    return null;
  }

  // 对指定分类调用 AI 子分类，把结果回写到该分类的 subfolders
  async function runSubclassify(category: any, originalText: string): Promise<{ summary: string }> {
    const allIds = [...category.fileIds, ...category.subfolders.flatMap((s: any) => s.fileIds)];
    const targetFiles = realFiles.filter(f => allIds.includes(f.id));
    console.log('[subclassify] 目标分类:', category.name, '文件数:', targetFiles.length);
    if (targetFiles.length < 2) {
      return { summary: `「${category.name}」里只有 ${targetFiles.length} 个文件，不太适合再细分。` };
    }

    addMessage({ role: 'ai', content: `好，对「${category.name}」里的 ${targetFiles.length} 个文件按内容再分一下，稍等……` });

    // 增强 userRequest：告诉 AI 这是"在某大类下再细分"，要更细粒度（领域/主题/项目）
    const isAcademicCategory = /学术|论文|文献|paper|research|学业|学习/i.test(category.name);
    const fineGrainHint = isAcademicCategory
      ? `按【文件用途/形式】区分（例如："学术论文"、"学术会议"、"教务通知"、"项目调研"、"行业研究"、"评审材料"、"学科主题"），或按【研究领域】（例如"神经科学"、"机器学习"、"心理学"、"教育学"）。`
      : `按【主题 / 子领域 / 项目 / 用途】等更具体的维度来细分。`;

    // 把父类名添加到 customCategories 的"禁词"位（虽然变量名叫 customCategories，但我们用 userRequest 也明确说了禁用）
    const enhancedUserRequest = [
      `【二次细分任务】这些文件已经归类到大类「${category.name}」。请在这个大类内部做更细粒度的子分类。`,
      `${fineGrainHint}`,
      `严禁返回「${category.name}」或类似宽泛名字作为子类名。子类名必须比「${category.name}」更具体。`,
      `要求：至少 2 个子类，每个子类名 ≤ 6 字。`,
      `如果文件主题确实非常接近，请按形式区分（论文/通知/评审/调研等）或按时间分组。`,
      originalText ? `用户原话："${originalText}"` : ''
    ].filter(Boolean).join('\n');

    const filesForApi = targetFiles.map(f => ({ id: f.id, name: f.name, path: f.path, stats: { size: f.size, modified: f.modified } as any }));
    // 二次细分时不注入用户偏好（偏好里高频的"学习资料"等会让 AI 退化到粗粒度）
    let result;
    try {
      result = await classifyFiles(filesForApi, selectedWorkspace || '', apiKey, baseURL, selectedModel, undefined, enhancedUserRequest, 'content', undefined);
    } catch (e: any) {
      console.error('[subclassify] classifyFiles 异常:', e);
      return { summary: `细分时出错了：${e?.message || '未知错误'}。可以打开设置看下 API。` };
    }

    console.log('[subclassify] AI 返回:', result);

    if (!result.success || !result.data?.categories || result.data.categories.length === 0) {
      return { summary: `没分出来 😅 ${result.message || '可能 AI 觉得这些文件主题太接近'}。` };
    }

    // 关键：检查是不是 AI 调用失败后的本地兜底结果。兜底是粗粒度关键词规则，没法做"二次细分"。
    if ((result.data as any)._fallback) {
      const reason = (result.data as any)._aiError || (result.data as any)._fallbackReason || '未知';
      console.warn('[subclassify] AI 不可用，兜底结果（无法用于二次细分）。原因:', reason);
      return {
        summary: `没分出来 😞 这次 AI 调用失败了：**${reason}**\n\n二次细分需要 AI 才能做出有意义的判断（本地规则只会重复给出粗粒度命名）。打开设置检查 API Key / Base URL / 模型，然后再试一次。`,
        // @ts-ignore
        actions: [{ label: '打开设置', kind: 'open-settings' }]
      } as any;
    }

    // 过滤掉"和父类同名/高度重合"的子类
    const parentNameLower = category.name.toLowerCase();
    const parentChars = new Set(category.name.split(''));
    function isTooSimilarToParent(catName: string): boolean {
      const n = (catName || '').toLowerCase();
      if (!n) return true;
      if (n === parentNameLower) return true;
      // 双向 includes（"学习资料" vs "学业资料" / "学习" / "学习内容"）
      if (n.includes(parentNameLower) || parentNameLower.includes(n)) return true;
      // 高字符重叠率（≥75%）也算太相似
      if (catName.length >= 2) {
        const overlap = catName.split('').filter(ch => parentChars.has(ch)).length;
        if (overlap / catName.length >= 0.75) return true;
      }
      return false;
    }
    const rawCats = result.data.categories.filter((c: any) => {
      if (c.isLowValue) return false;
      return !isTooSimilarToParent(c.name);
    });

    if (rawCats.length === 0) {
      console.warn('[subclassify] 所有子类都和父类高度重合，AI 返回:', result.data.categories.map((c: any) => c.name));
      return { summary: `AI 这次没给出更细的分法，可能这一类文件主题确实很接近，或者换个说法再试，比如"按领域分"。` };
    }

    // 用 AI 返回的分类做这个大类下的子文件夹
    // 注意：AI 可能返回 ID 不在原集合内（重新编号），所以容错处理
    const validIdSet = new Set(allIds);
    const newSubfolders = rawCats
      .map((c: any, idx: number) => {
        const rawIds = (c.files || []).map((f: any) => f.id);
        const filteredIds = rawIds.filter((id: string) => validIdSet.has(id));
        return {
          id: `sub_${category.id}_${Date.now()}_${idx}`,
          name: c.name,
          // 如果过滤后为空（AI 重编号了），用顺序映射兜底：AI 第 idx 类文件 → 按列表顺序取
          fileIds: filteredIds.length > 0 ? filteredIds : rawIds
        };
      })
      .filter((s: any) => s.fileIds.length > 0);

    console.log('[subclassify] 生成的子文件夹:', newSubfolders.map((s: any) => ({ name: s.name, count: s.fileIds.length })));

    if (newSubfolders.length === 0) {
      return { summary: `AI 没给出有效的子分类，可能这一类文件主题比较一致，不需要再分了。` };
    }

    const usedIds = new Set(newSubfolders.flatMap((s: any) => s.fileIds));

    saveToHistory(categoriesByContent);
    setCategoriesByContent(prev => prev.map((c: any) => {
      if (c.id !== category.id) return c;
      return {
        ...c,
        // 直接挂在该大类下的文件清空（被吸纳的部分）
        fileIds: c.fileIds.filter((id: string) => !usedIds.has(id)),
        subfolders: [
          ...newSubfolders,
          // 保留原有子文件夹中未被新分类吸纳的文件
          ...c.subfolders
            .map((s: any) => ({ ...s, fileIds: s.fileIds.filter((id: string) => !usedIds.has(id)) }))
            .filter((s: any) => s.fileIds.length > 0)
        ]
      };
    }));

    recordCategoryUsage(newSubfolders.map((s: any) => s.name));

    const names = newSubfolders.slice(0, 3).map((s: any) => `「${s.name}」`).join('、');
    return { summary: `分好啦，「${category.name}」下新增了 ${newSubfolders.length} 个子文件夹：${names}${newSubfolders.length > 3 ? '...' : ''}。不满意可以撤回。` };
  }

  // 在已经分好类的看板上，尝试用规则解析 DIY 指令。
  // 命中则直接修改 categoriesByContent；不命中返回 null 走原有流程。
  // 处理的指令：
  //   - "把 PDF 单独拿出来 / 把所有 .pdf 单独成一类"
  //   - "新增/加一个叫 X 的分类"
  //   - "把 X 拆成 A 和 B"（保留原分类，新建子类）
  //   - "删除 X 分类"
  //   - "把 X 改名叫 Y"
  //   - "对 X 再细分 / 把 X 按内容再分一下"（异步：调 AI 子分类）
  async function tryDiyOnCurrentCategories(text: string): Promise<{ summary: string } | null> {
    if (categoriesByContent.length === 0) return null;
    const raw = text.trim();
    const lower = raw.toLowerCase();

    // ---- 0) 细分指令：对 X 再细分 / 把 X 按内容再分一下 / 把 md 文档再细分 ----
    if (/(?:细分|再分|再细|进一步分|继续分)/.test(lower)) {
      console.log('[DIY] 命中细分指令:', raw);
      console.log('[DIY] 当前分类:', categoriesByContent.map(c => ({ name: c.name, count: c.fileIds.length })));
      // 找到用户提到的目标分类
      const target = findCategoryByMention(raw);
      console.log('[DIY] 匹配到的目标分类:', target?.name || '(未匹配)');
      if (target) {
        return await runSubclassify(target, raw);
      }
      // 没指明分类的话，提示用户从快捷按钮里点
      const nonLow = categoriesByContent.filter(c => !c.isLowValue && (c.fileIds.length + c.subfolders.reduce((s: number, sf: any) => s + sf.fileIds.length, 0)) >= 2);
      const candidates = nonLow.length > 0
        ? `现在有：${nonLow.slice(0, 4).map(c => `「${c.name}」`).join('、')}`
        : '当前没有可细分的分类（每个分类要至少有 2 个文件）';
      return {
        summary: `我没认出来你想细分哪一类 😅 ${candidates}。\n\n直接说「把『XX』再细分一下」（XX 用上面括号里的原文），或者点下面按钮：`,
        // @ts-ignore
        actions: nonLow.slice(0, 3).map(c => ({
          label: `「${c.name}」再细分`,
          kind: 'send-text',
          text: `把「${c.name}」再细分一下`
        }))
      } as any;
    }

    // ---- 1) 抽取扩展名 / 关键词成新分类："把 PDF 单独拿出来" ----
    const extractMatch = raw.match(/把\s*([a-zA-Z0-9.一-龥]+?)\s*(?:文件)?(?:都)?(?:单独|分别|另外|单)(?:拿出来|放出来|分出来|分成一类|建一类|建一个类|放一类)/);
    if (extractMatch) {
      const keyword = extractMatch[1].toLowerCase().replace(/^\./, '');
      return executeExtract(keyword, raw);
    }
    // 简化的"把 PDF 单独"
    const simpleExtract = raw.match(/(?:把|将)\s*([a-zA-Z0-9.一-龥]+?)\s*(?:文件)?(?:全部|都|一起)?\s*(?:挑|挑出|取出|抽出|拿出)/);
    if (simpleExtract) {
      const keyword = simpleExtract[1].toLowerCase().replace(/^\./, '');
      return executeExtract(keyword, raw);
    }

    // ---- 2a) 在 X 下新建子文件夹：必须在新建大类规则之前判断
    //          "在学术资料下创建一个叫论文的子文件夹"
    //          "给学术类加一个子文件夹叫机器学习"
    //          "在 X 里建一个子分类 Y"
    const subAdd =
      raw.match(/(?:在|给|对|从)\s*[「『""]?([^「『""」』""]+?)[」』""]?\s*(?:下|里|中|内|这一?类|这一?个)?\s*(?:创建|新建|加|添加|建)\s*(?:一?个)?\s*(?:叫|名为|叫做)?\s*[「『""]?([^「『""」』""\s]+?)[」』""]?(?:的)?\s*(?:子文件夹|子分类|子类|子目录)/) ||
      raw.match(/(?:在|给|对|从)\s*[「『""]?([^「『""」』""]+?)[」』""]?\s*(?:下|里|中|内)?\s*(?:加|新增|新建|添加|建)\s*(?:一?个)?\s*(?:子文件夹|子分类|子类|子目录)\s*(?:叫|名为|叫做)?\s*[「『""]?([^「『""」』""]+?)[」』""]?$/);
    if (subAdd) {
      const parentText = subAdd[1].trim();
      const subName = subAdd[2].trim();
      // 在父类文本中找已存在的分类
      const parentCat = findCategoryByMention(parentText) ||
        categoriesByContent.find(c => !c.isLowValue && (c.name === parentText || c.name.includes(parentText) || parentText.includes(c.name)));
      if (!parentCat) {
        return {
          summary: `没找到名叫「${parentText}」的分类 😅 当前有：${categoriesByContent.filter(c => !c.isLowValue).map(c => `「${c.name}」`).join('、')}。`
        };
      }
      if (!subName || subName.length > 20) {
        return { summary: `子文件夹名字「${subName}」我没看懂，再说一次？比如「在『${parentCat.name}』下加一个叫机器学习的子文件夹」。` };
      }
      // 命名重复检查
      if (parentCat.subfolders.some((s: any) => s.name === subName)) {
        return { summary: `「${parentCat.name}」里已经有叫「${subName}」的子文件夹了。` };
      }
      saveToHistory(categoriesByContent);
      setCategoriesByContent(prev => prev.map((c: any) => {
        if (c.id !== parentCat.id) return c;
        return {
          ...c,
          subfolders: [...c.subfolders, { id: `sub_diy_${Date.now()}`, name: subName, fileIds: [] }]
        };
      }));
      return { summary: `好，在「${parentCat.name}」下建了空的子文件夹「${subName}」。可以拖文件进去，或者让我把相关文件放进去。` };
    }

    // ---- 2) 新增分类："新增一个叫 X 的分类 / 加个 X 分类" ----
    const addMatch = raw.match(/(?:新增|新建|加一?个|添加)(?:一个)?(?:叫|名为|叫做)?[「『""]?(.+?)[」』""]?(?:的)?(?:分类|类别|文件夹)/);
    if (addMatch) {
      const name = addMatch[1].trim();
      if (name && name.length <= 20) {
        const newCat = {
          id: `cat_diy_${Date.now()}`,
          name,
          description: '用户在对话中新建',
          isLowValue: false,
          fileIds: [],
          files: [],
          subfolders: []
        };
        saveToHistory(categoriesByContent);
        setCategoriesByContent(prev => [newCat, ...prev]);
        return { summary: `好，加了一个空的「${name}」分类，你可以拖文件进去，或者告诉我把哪些文件放进去。` };
      }
    }

    // ---- 3) 删除分类："删除 X 分类 / 不要 X 这个分类了" ----
    const delMatch = raw.match(/(?:删除|删掉|去掉|不要)[「『""]?(.+?)[」』""]?(?:的)?(?:分类|类别|文件夹|这一类|这类)/);
    if (delMatch) {
      const name = delMatch[1].trim();
      const target = categoriesByContent.find(c => c.name === name || c.name.includes(name));
      if (target && !target.isLowValue) {
        const allIds = [...target.fileIds, ...target.subfolders.flatMap((s: any) => s.fileIds)];
        saveToHistory(categoriesByContent);
        setCategoriesByContent(prev =>
          prev.map(c => c.isLowValue ? { ...c, fileIds: [...new Set([...c.fileIds, ...allIds])] } : c)
            .filter(c => c.id !== target.id)
        );
        return { summary: `好的，删了「${target.name}」分类，里面 ${allIds.length} 个文件移到「低价值文件」让你再看一眼。` };
      }
    }

    // ---- 4) 重命名："把 X 改名叫 Y / X 改成 Y" ----
    const renameMatch = raw.match(/(?:把)?[「『""]?(.+?)[」』""]?\s*(?:改名叫|改名为|改叫|重命名为|改成|改为|叫做)\s*[「『""]?(.+?)[」』""]?$/);
    if (renameMatch) {
      const oldName = renameMatch[1].trim();
      const newName = renameMatch[2].trim();
      if (oldName.length <= 20 && newName.length <= 20 && oldName !== newName) {
        const target = categoriesByContent.find(c => c.name === oldName || c.name.includes(oldName));
        if (target) {
          saveToHistory(categoriesByContent);
          setCategoriesByContent(prev => prev.map(c => c.id === target.id ? { ...c, name: newName } : c));
          return { summary: `好，「${target.name}」改名叫「${newName}」了。` };
        }
      }
    }

    return null;
  }

  // 内部：按扩展名或文件名关键词把文件抽出来成为新分类
  function executeExtract(keyword: string, originalText: string): { summary: string } | null {
    if (!keyword) return null;
    // 把 keyword 识别为扩展名（pdf/docx/jpg等单词，或带点）或子串
    const matchAsExt = (file: RealFile) => {
      const ext = (file.extension || '').toLowerCase().replace(/^\./, '');
      const name = file.name.toLowerCase();
      return ext === keyword || name.endsWith('.' + keyword) || name.includes(keyword);
    };

    const matchedIds = realFiles.filter(matchAsExt).map(f => f.id);
    if (matchedIds.length === 0) {
      return { summary: `我没找到符合「${keyword}」的文件 😅 你确认下关键词？或者直接拖一下试试。` };
    }

    const matchedSet = new Set(matchedIds);
    const newCatName = `${keyword.toUpperCase()}`.length <= 6 ? keyword.toUpperCase() : keyword;

    saveToHistory(categoriesByContent);
    setCategoriesByContent(prev => {
      // 从所有分类中剥离 matchedIds
      const stripped = prev.map((c: any) => ({
        ...c,
        fileIds: c.fileIds.filter((id: string) => !matchedSet.has(id)),
        subfolders: c.subfolders.map((s: any) => ({
          ...s,
          fileIds: s.fileIds.filter((id: string) => !matchedSet.has(id))
        }))
      }));
      // 新建一个分类放抽出来的文件
      const newCat = {
        id: `cat_diy_${Date.now()}`,
        name: newCatName,
        description: `按指令抽出：${keyword}`,
        isLowValue: false,
        fileIds: matchedIds,
        files: [],
        subfolders: []
      };
      return [newCat, ...stripped];
    });

    return { summary: `好的，把 ${matchedIds.length} 个 ${keyword.toUpperCase()} 文件单独拎出来放到「${newCatName}」分类了。` };
  }

  function mergeCategories(existing: any[], newCats: any[]): any[] {
    const result = [...existing];
    let lowValueCategory = result.find(cat => cat.isLowValue);
    
    for (const newCat of newCats) {
      // 低价值文件单独放
      if (newCat.isLowValue) {
        if (lowValueCategory) {
          // 合并到低价值分类
          lowValueCategory.fileIds = [...new Set([...lowValueCategory.fileIds, ...newCat.fileIds])];
        } else {
          // 创建新的低价值分类
          lowValueCategory = {
            id: `cat_lowvalue_${Date.now()}`,
            name: '低价值文件',
            description: newCat.description || '长期未使用、默认命名或临时文件',
            isLowValue: true,
            fileIds: [...newCat.fileIds],
            subfolders: []
          };
          result.push(lowValueCategory);
        }
        continue;
      }
      
      // 检查是否已存在相似的分类
      const existingIndex = result.findIndex(cat => 
        !cat.isLowValue && (cat.name.includes(newCat.name) || newCat.name.includes(cat.name) ||
        cat.name.toLowerCase().replace(/\s/g, '') === newCat.name.toLowerCase().replace(/\s/g, ''))
      );
      
      if (existingIndex >= 0) {
        // 合并到现有分类
        const existingCat = result[existingIndex];
        
        // 合并子文件夹
        const mergedSubfolders = [...existingCat.subfolders];
        for (const newSub of newCat.subfolders || []) {
          const subExists = mergedSubfolders.find(s => 
            s.name.includes(newSub.name) || newSub.name.includes(s.name)
          );
          if (!subExists) {
            mergedSubfolders.push({
              id: `sub_${Date.now()}_${mergedSubfolders.length}`,
              name: newSub.name,
              fileIds: newSub.fileIds || []
            });
          }
        }
        
        // 合并文件ID
        const mergedFileIds = [...new Set([...existingCat.fileIds, ...newCat.fileIds])];
        
        result[existingIndex] = {
          ...existingCat,
          subfolders: mergedSubfolders,
          fileIds: mergedFileIds
        };
      } else {
        // 添加新分类
        result.push(newCat);
      }
    }
    
    // 将低价值分类移到末尾
    const lowValueCat = result.find(cat => cat.isLowValue);
    if (lowValueCat) {
      const filtered = result.filter(cat => !cat.isLowValue);
      filtered.push(lowValueCat);
      return filtered;
    }
    
    return result;
  }

  // 解读 AI 分类失败原因并给出友好提示 + 一键去设置
  function aiFailureMessage(rawMessage?: string): { content: string; actions: { label: string; kind: 'open-settings' }[] } {
    const msg = (rawMessage || '').toLowerCase();
    let reason = "我这边请求 AI 时出了点问题。";

    if (!apiKey && !baseURL) {
      reason = "看起来还没有配置 AI 接口 🔑 没有 Key 我没法调用大模型分析内容。";
    } else if (msg.includes('401') || msg.includes('unauthor') || msg.includes('invalid') || msg.includes('key')) {
      reason = "AI 接口提示 Key 无效或权限不对，多半是 API Key 填错了或已过期。";
    } else if (msg.includes('404') || msg.includes('not found') || msg.includes('model')) {
      reason = "AI 接口提示当前模型不可用，可能是模型名写错或这个 Base URL 不支持该模型。";
    } else if (msg.includes('timeout') || msg.includes('econn') || msg.includes('network') || msg.includes('fetch')) {
      reason = "连不上 AI 服务，可能是网络或 Base URL 不通。";
    } else if (msg.includes('rate') || msg.includes('429')) {
      reason = "AI 接口提示请求太频繁，稍等一下再试就好。";
    } else if (rawMessage) {
      reason = `AI 调用出错：${rawMessage}`;
    }

    return {
      content: `${reason}\n\n你可以打开设置检查 API Key、Base URL 和模型；改完再让我试一次。`,
      actions: [{ label: '打开设置', kind: 'open-settings' }]
    };
  }

  const handleSend = async (text: string, intentHint?: IntentType) => {
    if (!text.trim()) return;

    // 如果有待处理的上下文（用户之前选择了分类类型）
    if (pendingContext && selectedWorkspace) {
      addMessage({ role: 'user', content: text });
      setInputValue("");

      // 含蓄弃用意图（"这些都不要了"之类）：软引导，不走分类也不硬拒
      if (isVagueDiscardIntent(text)) {
        addMessage({
          role: 'ai',
          content: "听起来这些文件你不太想要了。出于安全考虑我不会直接删，建议这样做：\n\n• 让我**按内容分一下**，看看哪些是低价值的，再决定要不要清\n• 或者你**手动**打开文件夹自己挑（系统回收站可恢复，更稳）\n\n你想怎么做？",
          actions: [
            { label: '让我分一下，挑出低价值', kind: 'send-text', text: '按内容分类，并标出低价值文件' },
            { label: '打开文件夹手动处理', kind: 'send-text', text: '我自己处理' }
          ]
        });
        return;
      }

      // 检查是否为删除指令
      if (isDeleteCommand(text)) {
        addMessage({
          role: 'ai',
          content: "删文件这事我不替你做哈 🙅 不可恢复的操作风险太大。\n\n我能做的是：**帮你把可能没用的文件挑出来**（按内容分类时会标出「低价值文件」），你看完再自己决定要不要清。这样安全得多。",
          actions: [
            { label: '帮我挑出低价值文件', kind: 'send-text', text: '按内容分类，并标出低价值文件' }
          ]
        });
        return;
      }
      
      // 检查是否为非整理类指令（闲聊、问候、能力询问等）
      {
        const reply = classifyChitChat(text);
        if (reply) {
          addMessage({ role: 'ai', content: reply });
          return;
        }
      }

      let classificationType: 'type' | 'content' = 'content';
      
      // 解析用户回复
      const lowerText = text.toLowerCase().trim();
      if (lowerText === '1' || lowerText.includes('类型') || lowerText.includes('扩展名')) {
        classificationType = 'type';
      } else if (lowerText === '2' || lowerText.includes('内容') || lowerText.includes('主题')) {
        classificationType = 'content';
      }
      
      setIsExecuting(true);
      setIsLoading(true);

      try {
        // 检查加号按钮是否可用
        const testResponse = await fetch('http://localhost:3001/api/health');
        if (!testResponse.ok) {
          addMessage({ role: 'ai', content: "系统连接异常，请刷新页面重试。" });
          setIsExecuting(false);
          setIsLoading(false);
          setPendingContext(null);
          return;
        }
      } catch (e) {
        addMessage({ role: 'ai', content: "无法连接到服务器，请确保后端服务正在运行。" });
        setIsExecuting(false);
        setIsLoading(false);
        setPendingContext(null);
        return;
      }

      const { workspace, files: allFiles } = pendingContext;
      
      addMessage({ role: 'ai', content: `好，开始${classificationType === 'type' ? '按类型' : '按内容'}分析这 ${allFiles.length} 个文件，稍等十几秒……` });
      const classifyResult = await classifyFiles(allFiles, workspace, apiKey, baseURL, selectedModel, undefined, undefined, classificationType, userPreferences);

      if (!classifyResult.success) {
        addMessage({ role: 'ai', ...aiFailureMessage(classifyResult.message) });
        setIsExecuting(false);
        setIsLoading(false);
        setPendingContext(null);
        return;
      }

      let summary: { content: string; actions?: any[] } = { content: "我帮你把文件分好啦，右边看一下，没问题就「确认执行」。" };
      if (classifyResult.data?.categories) {
        const newCategories = classifyResult.data.categories.map((cat: any, index: number) => ({
          id: `cat_${index}_${Date.now()}`,
          name: cat.name,
          description: cat.description,
          isLowValue: cat.isLowValue || false,
          fileIds: cat.files?.map((f: any) => f.id || f.path) || [],
          files: cat.files || [],
          subfolders: cat.subfolders?.map((sub: any, subIndex: number) => ({
            id: `sub_${index}_${subIndex}`,
            name: sub.name,
            fileIds: sub.fileIds || []
          })) || []
        }));

        // 记录用户偏好：分类风格 + 非低价值的分类命名
        recordClassificationStyle(classificationType);
        recordCategoryUsage(newCategories.filter((c: any) => !c.isLowValue).map((c: any) => c.name));

        summary = formatClassificationSummary(newCategories, allFiles.length, (classifyResult.data as any)?._aiError || (classifyResult.data as any)?._fallbackReason);

        // 合并分类
        if (categoriesByContent.length > 0) {
          const mergedCategories = mergeCategories(categoriesByContent, newCategories);
          setCategoriesByContent(mergedCategories);
        } else {
          setCategoriesByContent(newCategories);
        }
      }

      // 确认加号按钮可用
      try {
        const testResponse = await fetch('http://localhost:3001/api/health');
        if (!testResponse.ok) {
          addMessage({ role: 'ai', content: "系统连接异常，请刷新页面重试。" });
        }
      } catch (e) {
        addMessage({ role: 'ai', content: "无法连接到服务器，请确保后端服务正在运行。" });
      }

      setIsExecuting(false);
      setIsLoading(false);
      setMaxAllowedStep(1);
      addMessage({ role: 'ai', content: summary.content, actions: summary.actions });
      setPendingContext(null);
      navigate("/");
      setTimeout(() => navigate("/smart-panel"), 500);

    } else {
      // 正常的处理流程
      addMessage({ role: 'user', content: text });
      setInputValue("");

      // 检查是否为删除指令
      if (isDeleteCommand(text)) {
        addMessage({
          role: 'ai',
          content: "删文件这事我不替你做哈 🙅 不可恢复的操作风险太大。\n\n我能做的是：**帮你把可能没用的文件挑出来**（按内容分类时会标出「低价值文件」），你看完再自己决定要不要清。这样安全得多。",
          actions: [
            { label: '帮我挑出低价值文件', kind: 'send-text', text: '按内容分类，并标出低价值文件' }
          ]
        });
        return;
      }

      // 检查是否为非整理类指令（闲聊、问候、能力询问等）
      {
        const reply = classifyChitChat(text);
        if (reply) {
          addMessage({ role: 'ai', content: reply });
          return;
        }
      }

      let workspace = selectedWorkspace;

      // 已经分好类时，优先尝试规则识别 DIY 指令（"把 PDF 拿出来"、"对学习再细分"之类）
      if (categoriesByContent.length > 0) {
        setIsLoading(true);
        try {
          const diy = await tryDiyOnCurrentCategories(text);
          if (diy) {
            addMessage({ role: 'ai', content: diy.summary, actions: (diy as any).actions });
            navigate('/smart-panel');
            return;
          }
        } finally {
          setIsLoading(false);
        }
      }

      // 检查是否需要工作流切换确认
      const hasActiveTask = isExecuting || categoriesByContent.length > 0;
      const wantsToSwitch = isWorkflowSwitchCommand(text);
      
      if (hasActiveTask && wantsToSwitch && !isSwitchingWorkflow) {
        // 保存待执行的指令，等待用户确认
        setPendingSwitchCommand(text);
        setIsSwitchingWorkflow(true);
        addMessage({
          role: 'ai',
          content: "你现在好像有任务在进行中。要切到这个新需求，我得把当前的进度丢掉，确定吗？",
          actions: [
            { label: '确认切换', kind: 'send-text', text: '确认' },
            { label: '取消', kind: 'send-text', text: '取消' }
          ]
        });
        return;
      }

      // 如果是用户确认切换工作流
      if (isSwitchingWorkflow && (text.toLowerCase() === '确认' || text.toLowerCase() === '是的')) {
        // 重置状态，开始新任务
        setIsSwitchingWorkflow(false);
        const command = pendingSwitchCommand;
        setPendingSwitchCommand(null);
        
        // 重置分类状态
        setCategoriesByContent([]);
        setCategoriesByType([]);
        setRealFiles([]);
        setPendingContext(null);
        
        if (command) {
          // 重新执行原指令
          handleSend(command);
        }
        return;
      }
      
      // 如果是用户取消切换
      if (isSwitchingWorkflow && (text.toLowerCase() === '取消' || text.toLowerCase() === '否')) {
        setIsSwitchingWorkflow(false);
        setPendingSwitchCommand(null);
        addMessage({ role: 'ai', content: "好嘞，继续刚才的事。" });
        return;
      }

      // 如果没有选择工作空间，尝试从指令中识别
      if (!workspace) {
        const detectedPathKey = detectWorkspaceFromCommand(text);
        if (detectedPathKey) {
          const resolvedPath = await resolveWorkspacePath(detectedPathKey);
          if (resolvedPath) {
            workspace = resolvedPath;
            setSelectedWorkspace(resolvedPath);
            addMessage({ role: 'system', content: `已锁定工作目录：${resolvedPath}` });
          } else {
            addMessage({ role: 'ai', content: "我没找到这个工作空间，麻烦点一下输入框左下角的📁图标手动选一下目录。" });
            return;
          }
        } else {
          addMessage({ role: 'ai', content: "我还不知道你想整理哪儿。可以点输入框左下角的📁图标选个目录，或者直接说「整理桌面」「整理下载文件夹」之类的。" });
          return;
        }
      }

      setIsExecuting(true);
      setIsLoading(true);

      try {
        addMessage({ role: 'ai', content: "好嘞，先扫一下这个目录……" });
        const scanResult = await scanDirectory(workspace);

        if (!scanResult?.success) {
          addMessage({ role: 'ai', content: "唔，扫描没成功 🙇 可能是路径不存在或权限不够，换个目录试一下？" });
          setIsExecuting(false);
          setIsLoading(false);
          return;
        }

        // 提取所有文件
        const allFiles: { id: string; name: string; path: string; stats?: any }[] = [];
        let fileIndex = 0;

        function extractFiles(node: any) {
          if (node.type === 'file') {
            allFiles.push({
              id: `file_${fileIndex++}`,
              name: node.name,
              path: node.path,
              stats: node.stats
            });
          } else if (node.children) {
            node.children.forEach(extractFiles);
          }
        }

        extractFiles(scanResult.data);

        // 将扫描到的文件设置到全局状态
        const realFileList = allFiles.map(file => ({
          id: file.id,
          name: file.name,
          path: file.path,
          type: file.type || 'unknown',
          extension: file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() || '' : '',
          size: file.stats?.size || 0,
          sizeFormatted: formatBytes(file.stats?.size || 0),
          modified: file.stats?.mtime || ''
        }));
        setRealFiles(realFileList);

        if (allFiles.length === 0) {
          addMessage({ role: 'ai', content: "这个目录是空的，没东西要整理 😊" });
          setIsExecuting(false);
          setIsLoading(false);
          return;
        }

        // 2. 从用户指令中提取分类要求
        const { customCategories, userRequest, classificationType, targetCategory, isReadingFile, targetFile } = extractClassificationRequest(text);

        // 如果是读取文件内容的请求，直接回答
        if (isReadingFile) {
          setIsExecuting(false);
          setIsLoading(false);
          
          // 查找匹配的文件
          let targetFiles = realFiles;
          if (targetFile) {
            targetFiles = realFiles.filter(f => f.name.includes(targetFile.replace(/\.[^.]+$/, '')));
          }
          
          if (targetFiles.length === 0) {
            addMessage({ 
              role: 'ai', 
              content: `抱歉，无法找到与"${targetFile || '该文件'}"匹配的文件。请确认文件名是否正确。` 
            });
            return;
          }
          
          // 调用后端读取文件内容
          try {
            const result = await readMultipleFilesContent(
              targetFiles.map(f => ({ name: f.name, path: f.path })),
              200
            );
            
            if (result.success && result.data?.files) {
              let responseText = `以下是找到的文件内容预览：\n\n`;
              result.data.files.forEach(file => {
                responseText += `📄 **${file.name}**\n\`\`\`\n${file.content}\n\`\`\`\n\n`;
              });
              responseText += `根据文件内容，我可以帮您进行更准确的分类。如果您需要整理这些文件，请告诉我您的分类需求。`;
              addMessage({ role: 'ai', content: responseText });
            } else {
              addMessage({ 
                role: 'ai', 
                content: `抱歉，读取文件内容时出现错误。请手动打开文件查看。` 
              });
            }
          } catch (e) {
            addMessage({ 
              role: 'ai', 
              content: `抱歉，无法读取文件内容。请手动打开文件查看。` 
            });
          }
          return;
        }

        // 3. 检查加号按钮是否可用
        try {
          const testResponse = await fetch('http://localhost:3001/api/health');
          if (!testResponse.ok) {
            addMessage({ role: 'ai', content: "系统连接异常，请刷新页面重试。" });
            setIsExecuting(false);
            setIsLoading(false);
            return;
          }
        } catch (e) {
          addMessage({ role: 'ai', content: "无法连接到服务器，请确保后端服务正在运行。" });
          setIsExecuting(false);
          setIsLoading(false);
          return;
        }

        // 4. 如果是模糊指令，询问用户确认
        if (classificationType === 'unknown') {
          setIsExecuting(false);
          setIsLoading(false);
          const styleHint = userPreferences?.classificationStyle === 'content'
            ? "（上次你用的是「按内容」，要不要还按这个？）"
            : userPreferences?.classificationStyle === 'type'
              ? "（上次你用的是「按类型」，要不要还按这个？）"
              : "";
          const byType = { label: '按类型', kind: 'send-text' as const, text: '按类型分类' };
          const byContent = { label: '按内容', kind: 'send-text' as const, text: '按内容分类' };
          // 按用户偏好把首选放在前面
          const orderedActions = userPreferences?.classificationStyle === 'type'
            ? [byType, byContent]
            : userPreferences?.classificationStyle === 'content'
              ? [byContent, byType]
              : [byType, byContent];
          addMessage({
            role: 'ai',
            content: `想怎么分？${styleHint}\n\n• **按文件类型** —— 文档归一堆、图片归一堆、压缩包归一堆，扩展名说了算\n• **按内容** —— 我读一眼内容，分出像「学习资料」「财务账单」「项目代码」这种用途分类`,
            actions: orderedActions
          });
          // 保存上下文，以便用户回复时继续执行
          setPendingContext({ workspace, files: allFiles });
          return;
        }

        // 清除之前的 pendingContext
        setPendingContext(null);

        // 保存当前分类（用于后续叠加）
        setExistingCategories([...categoriesByContent]);

        // 5. 如果是细分现有分类 - 检查是否提及现有分类名称
        const targetMatch = text.match(/(?:对|细分|继续分类)[""]?([^""，,。\s]+)[""]?(?:进一步分类|再分类|细分)/i);
        const targetCategoryFromText = targetMatch ? targetMatch[1] : targetCategory;
        
        if (targetCategoryFromText || (text.includes('进一步') || text.includes('细分') || text.includes('再分类'))) {
          // 检查是否有现有分类可以细分
          const currentCategories = categoriesByContent;
          let matchedCategory = null;
          
          if (currentCategories.length > 0) {
            // 尝试匹配现有分类
            for (const cat of currentCategories) {
              const catNameLower = cat.name.toLowerCase();
              // 检查是否提及了这个分类
              if (text.includes(cat.name) || 
                  (catNameLower.includes('markdown') && text.includes('md')) ||
                  (catNameLower.includes('word') && (text.includes('word') || text.includes('文档'))) ||
                  (catNameLower.includes('pdf') && text.includes('pdf')) ||
                  (catNameLower.includes('图片') && (text.includes('图片') || text.includes('图片'))) ||
                  (catNameLower.includes('视频') && text.includes('视频'))) {
                matchedCategory = cat;
                break;
              }
            }
          }
          
          if (matchedCategory) {
            const targetName = matchedCategory.name;
            addMessage({ role: 'ai', content: `正在对"${targetName}"类别中的文件进行内容细分...` });
            
            // 只对目标分类的文件进行细分 - 从 allFiles 中筛选出属于该分类的文件
            const targetFileIds = matchedCategory.fileIds || [];
            // 同时从子文件夹中获取文件ID
            matchedCategory.subfolders?.forEach((sub: any) => {
              if (sub.fileIds) {
                targetFileIds.push(...sub.fileIds);
              }
            });
            
            const targetFiles = allFiles.filter((f: any) => 
              targetFileIds.includes(f.id) || targetFileIds.includes(f.path)
            );
            
            if (targetFiles.length === 0) {
              addMessage({ role: 'ai', content: `"${targetName}"分类中没有找到可细分的文件。` });
              setIsExecuting(false);
              setIsLoading(false);
              return;
            }
            
            // 按内容进行细分
            const subclassResult = await classifyFiles(targetFiles, workspace, apiKey, baseURL, selectedModel, undefined, undefined, 'content', userPreferences);

            if (!subclassResult.success) {
              addMessage({ role: 'ai', ...aiFailureMessage(subclassResult.message) });
              setIsExecuting(false);
              setIsLoading(false);
              return;
            }

            // 更新分类数据 - 在现有分类基础上更新
            if (subclassResult.data?.categories && subclassResult.data.categories[0]?.subfolders) {
              const updatedCategories = categoriesByContent.map(cat => {
                if (cat.name === targetName || cat.name.includes(targetName) || targetName.includes(cat.name)) {
                  return {
                    ...cat,
                    subfolders: subclassResult.data.categories[0].subfolders.map((sub: any, subIndex: number) => ({
                      id: `sub_${Date.now()}_${subIndex}`,
                      name: sub.name,
                      fileIds: sub.fileIds || sub.files?.map((f: any) => f.id || f.path) || []
                    }))
                  };
                }
                return cat;
              });
              setCategoriesByContent(updatedCategories);
            }

            // 确认加号按钮可用
            try {
              const testResponse = await fetch('http://localhost:3001/api/health');
              if (!testResponse.ok) {
                addMessage({ role: 'ai', content: "系统连接异常，请刷新页面重试。" });
              }
            } catch (e) {
              addMessage({ role: 'ai', content: "无法连接到服务器，请确保后端服务正在运行。" });
            }

            setIsExecuting(false);
            setIsLoading(false);
            setMaxAllowedStep(1);
            addMessage({ role: 'ai', content: `已完成对"${targetName}"的细分！您可以在右侧查看新的分类结构。` });
            navigate("/");
            setTimeout(() => navigate("/smart-panel"), 500);
            return;
          }
        }

        // 6. 调用 AI 进行分类
        addMessage({ role: 'ai', content: `好，开始${classificationType === 'type' ? '按类型' : '按内容'}分析这 ${allFiles.length} 个文件，稍等十几秒……` });
        const classifyResult = await classifyFiles(allFiles, workspace, apiKey, baseURL, selectedModel, customCategories, userRequest, classificationType, userPreferences);

        if (!classifyResult.success) {
          addMessage({ role: 'ai', ...aiFailureMessage(classifyResult.message) });
          setIsExecuting(false);
          setIsLoading(false);
          return;
        }

        // 更新 Context 中的分类数据 - 合并模式
        let summary: { content: string; actions?: any[] } = { content: "我帮你把文件分好啦，右边看一下，没问题就「确认执行」。" };
        if (classifyResult.data?.categories) {
          const newCategories = classifyResult.data.categories.map((cat: any, index: number) => ({
            id: `cat_${index}_${Date.now()}`,
            name: cat.name,
            description: cat.description,
            isLowValue: cat.isLowValue || false,
            fileIds: cat.files?.map((f: any) => f.id || f.path) || [],
            files: cat.files || [],
            subfolders: cat.subfolders?.map((sub: any, subIndex: number) => ({
              id: `sub_${index}_${subIndex}`,
              name: sub.name,
              fileIds: sub.fileIds || []
            })) || []
          }));

          // 记录用户偏好：分类风格 + 非低价值的分类命名
          if (classificationType === 'type' || classificationType === 'content') {
            recordClassificationStyle(classificationType);
          }
          recordCategoryUsage(newCategories.filter((c: any) => !c.isLowValue).map((c: any) => c.name));

          summary = formatClassificationSummary(newCategories, allFiles.length, (classifyResult.data as any)?._aiError || (classifyResult.data as any)?._fallbackReason);

          // 合并分类：如果已有分类，则合并；否则使用新分类
          if (categoriesByContent.length > 0) {
            // 合并两个分类列表
            const mergedCategories = mergeCategories(categoriesByContent, newCategories);
            setCategoriesByContent(mergedCategories);
          } else {
            setCategoriesByContent(newCategories);
          }
        }

        // 导航到智能分析面板
        // 确认加号按钮可用
        try {
          const testResponse = await fetch('http://localhost:3001/api/health');
          if (!testResponse.ok) {
            addMessage({ role: 'ai', content: "系统连接异常，请刷新页面重试。" });
          }
        } catch (e) {
          addMessage({ role: 'ai', content: "无法连接到服务器，请确保后端服务正在运行。" });
        }

        setIsExecuting(false);
        setIsLoading(false);
        setMaxAllowedStep(1);
        addMessage({ role: 'ai', content: summary.content, actions: summary.actions });
        navigate("/");

        setTimeout(() => {
          navigate("/smart-panel");
        }, 500);

      } catch (error) {
        console.error("处理失败:", error);
        addMessage({ role: 'ai', content: "处理过程中出现错误，请重试。" });
        setIsExecuting(false);
        setIsLoading(false);
      } finally {
        // 确保 loading 状态被清除
      }
    }
  };

  const interruptExecution = () => {
    setIsExecuting(false);
    setIsLoading(false);
    addMessage({ role: 'system', content: "您已中断当前流程。" });
    navigate("/");
  };

  const handleReset = () => {
    setSelectedWorkspace(null);
    setCategoriesByContent([]);
    setCategoriesByType([]);
    setRealFiles([]);
    setCategoryHistory([]);
    setPendingContext(null);
    setIsExecuting(false);
    setIsLoading(false);
    setIsSwitchingWorkflow(false);
    setPendingSwitchCommand(null);
    addMessage({ role: 'system', content: "已重置到初始状态。" });
    navigate("/");
  };

  return (
    <div className="w-[360px] h-full bg-white border-r border-slate-200 flex flex-col flex-shrink-0 z-20 shadow-[2px_0_10px_rgba(0,0,0,0.02)]">
      {/* Header */}
      <div className="h-14 border-b border-slate-100 flex items-center justify-between px-4 bg-white shrink-0">
        <div className="flex items-center gap-2.5 cursor-pointer hover:bg-slate-50 p-1.5 rounded-lg transition-colors" onClick={handleReset} title="点击重置到初始状态">
          <div className="bg-blue-600 text-white p-1.5 rounded-lg shadow-sm">
            <MonsterIcon size={20} className="text-white" />
          </div>
          <div>
            <h1 className="font-semibold text-[14px] text-slate-800 leading-tight">小小怪文件整理助手</h1>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex items-start gap-2.5 ${msg.role === 'user' ? 'flex-row-reverse' : ''} ${msg.role === 'system' ? 'justify-center' : ''}`}
            >
              {msg.role !== 'system' && (
                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${
                  msg.role === 'ai' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                }`}>
                  {msg.role === 'ai' ? <MonsterIcon size={16} className="text-white" /> : <User size={14} />}
                </div>
              )}

              {msg.role === 'system' ? (
                <div className="bg-slate-200/60 text-slate-500 text-[11px] px-3 py-1.5 rounded-full flex items-center gap-1.5">
                  <CheckCircle2 size={12} />
                  {msg.content}
                </div>
              ) : (
                <div className={`px-3.5 py-2.5 rounded-2xl max-w-[85%] text-[13px] leading-relaxed shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white rounded-tr-sm'
                    : 'bg-white text-slate-700 border border-slate-200/60 rounded-tl-sm'
                }`}>
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                  {msg.role === 'ai' && msg.actions && msg.actions.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.actions.map((action, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            if (action.kind === 'open-settings') {
                              setIsSettingsOpen(true);
                            } else if (action.kind === 'send-text') {
                              handleSend(action.text);
                            }
                          }}
                          className="text-[12px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-full transition-colors"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={chatEndRef} className="h-2" />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-white border-t border-slate-100 flex flex-col gap-2 shrink-0">
        {/* 快捷路径选择弹窗 */}
        <AnimatePresence>
          {showQuickPaths && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute bottom-full left-0 mb-2 bg-white border border-slate-200 rounded-xl shadow-lg p-2 w-56"
              style={{ maxHeight: '280px' }}
            >
              <p className="text-[11px] text-slate-500 mb-2 px-1">选择工作空间：</p>
              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto mb-2">
                {quickPaths.map((item) => (
                  <button
                    key={item.name}
                    onClick={() => handleQuickPathSelect(item.path)}
                    className="flex items-center gap-1.5 px-2 py-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-lg text-[12px] text-slate-700 transition-colors"
                  >
                    <FolderOpen size={12} className="text-slate-400 flex-shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowQuickPaths(false)}
                className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[12px] rounded-lg transition-colors"
              >
                确认
              </button>
            </motion.div>
          )}
        </AnimatePresence>

         <div className="flex flex-wrap gap-1.5 mb-1 px-1">
           {SUGGESTIONS.map((suggestion, idx) => (
             <button
               key={idx}
               onClick={() => handleSend(suggestion.text)}
               className="text-[11px] bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-1 rounded-full transition-colors truncate max-w-full"
             >
               {suggestion.text}
             </button>
           ))}
         </div>

        <div className="relative flex items-end gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-1.5 transition-colors focus-within:border-blue-300 focus-within:bg-white shadow-sm">
          <button
            onClick={handleWorkspaceSelect}
            className={`p-2 rounded-xl transition-colors flex items-center justify-center shrink-0 ${
              selectedWorkspace ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:text-blue-600 hover:bg-slate-100'
            }`}
            title={showQuickPaths ? "关闭" : "选择工作空间"}
          >
            {isLoading ? <Loader2 size={18} className="animate-spin" /> : <FolderOpen size={18} />}
          </button>

          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                // 直接调用 handleSend，而不是通过 inputValue
                handleSend(inputValue);
              }
            }}
            placeholder="请输入整理指令"
            className="flex-1 max-h-24 min-h-[36px] bg-transparent border-none px-1 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none leading-relaxed"
            rows={1}
            disabled={isLoading || isExecuting}
          />

          {isLoading || isExecuting ? (
            <button
              onClick={interruptExecution}
              className="bg-red-50 text-red-600 hover:bg-red-100 p-2.5 rounded-xl transition-colors flex items-center justify-center shrink-0 mb-0.5 mr-0.5"
              title="打断执行"
            >
              <StopCircle size={16} />
            </button>
          ) : (
            <button
              onClick={() => handleSend(inputValue)}
              disabled={!inputValue.trim()}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white p-2.5 rounded-xl transition-colors flex items-center justify-center shadow-sm shrink-0 mb-0.5 mr-0.5"
            >
              <Send size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
