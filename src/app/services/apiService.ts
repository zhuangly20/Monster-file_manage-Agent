/**
 * API Service - 后端通信层
 * 连接前端与 Node.js 后端服务
 */

const API_BASE_URL = 'http://localhost:3001/api';

export interface FileStats {
  size: number;
  created: string;
  modified: string;
  accessed: string;
}

export interface FileNode {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'directory';
  extension?: string;
  stats?: FileStats;
  children?: FileNode[];
}

export interface ScanResult {
  success: boolean;
  data: FileNode;
  stats: {
    totalFiles: number;
    totalDirectories: number;
    totalSize: number;
    totalSizeFormatted: string;
    categories: Record<string, number>;
  };
  message?: string;
}

export interface ClassificationCategory {
  name: string;
  description: string;
  isLowValue?: boolean;
  subfolders: {
    name: string;
    description?: string;
    fileIds: string[];
  }[];
  files: {
    id: string;
    name: string;
    path: string;
    lowValueReason?: string;
    reasons?: string[];
  }[];
}

export interface ClassificationResult {
  success: boolean;
  data?: {
    categories: ClassificationCategory[];
    summary?: string;
  };
  message?: string;
}

export interface OrganizeOperation {
  type: 'create_directory' | 'move';
  path?: string;
  sourcePath?: string;
  targetPath?: string;
  description?: string;
}

export interface OrganizeResult {
  success: boolean;
  summary?: {
    total: number;
    success: number;
    failed: number;
    renamed?: number;
  };
  operations?: OrganizeOperation[];
  results?: {
    type: string;
    path?: string;
    source?: string;
    target?: string;
    finalTargetPath?: string;
    renamed?: boolean;
    success: boolean;
    error?: string;
    message?: string;
  }[];
  message?: string;
}

/**
 * 选择目录（打开系统对话框）
 */
export async function selectDirectory(): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000);

    const response = await fetch(`${API_BASE_URL}/scan/dialog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const data = await response.json();

    if (data.success) {
      return data.path;
    }
    console.warn('目录选择返回:', data.message);
    return null;
  } catch (error) {
    if (error.name === 'AbortError') {
      console.error('目录选择超时');
    } else {
      console.error('目录选择失败:', error);
    }
    return null;
  }
}

/**
 * 扫描目录
 */
export async function scanDirectory(directoryPath: string): Promise<ScanResult | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ directoryPath })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('目录扫描失败:', error);
    return null;
  }
}

export interface UserPreferences {
  preferredCategoryNames?: string[];
  recentCategories?: string[];
  classificationStyle?: 'type' | 'content';
  keepLowValue?: boolean;
}

/**
 * AI 智能分类
 */
export async function classifyFiles(
  files: { id: string; name: string; path: string; stats?: FileStats }[],
  baseDir: string,
  apiKey?: string,
  baseURL?: string,
  model?: string,
  customCategories?: string[],
  userRequest?: string,
  classificationType?: 'type' | 'content',
  userPreferences?: UserPreferences
): Promise<ClassificationResult> {
  try {
    const payload: Record<string, unknown> = {
      files,
      baseDir,
      customCategories,
      userRequest,
      classificationType,
      userPreferences
    };

    if (apiKey) {
      payload.apiKey = apiKey;
    }
    if (baseURL) {
      payload.baseURL = baseURL;
    }
    if ((apiKey || baseURL) && model) {
      payload.model = model;
    }

    const response = await fetch(`${API_BASE_URL}/ai/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('AI 分类失败:', error);
    return {
      success: false,
      message: 'AI 分类请求失败，请检查后端服务是否运行'
    };
  }
}

/**
 * 读取单个文件内容
 */
export async function readFileContent(filePath: string, maxChars: number = 150): Promise<{ success: boolean; content?: string; message?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/scan/read-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath, maxChars })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('读取文件失败:', error);
    return {
      success: false,
      message: '读取文件失败'
    };
  }
}

/**
 * 读取多个文件内容
 */
export async function readMultipleFilesContent(files: { name: string; path: string }[], maxCharsPerFile: number = 150): Promise<{ success: boolean; data?: { files: { name: string; path: string; content: string }[] }; message?: string }> {
  try {
    const response = await fetch(`${API_BASE_URL}/scan/read-files`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files, maxCharsPerFile })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('批量读取文件失败:', error);
    return {
      success: false,
      message: '批量读取文件失败'
    };
  }
}

/**
 * 预览整理操作
 */
export async function previewOrganization(
  classification: ClassificationResult['data'],
  targetBaseDir: string
): Promise<OrganizeResult> {
  try {
    const response = await fetch(`${API_BASE_URL}/organize/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classification, targetBaseDir })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('预览生成失败:', error);
    return {
      success: false,
      message: '预览生成失败'
    };
  }
}

/**
 * 执行整理操作
 */
export async function executeOrganization(
  operations: OrganizeOperation[],
  targetBaseDir?: string
): Promise<OrganizeResult> {
  try {
    const response = await fetch(`${API_BASE_URL}/organize/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations, targetBaseDir })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('整理执行失败:', error);
    return {
      success: false,
      message: '整理执行失败'
    };
  }
}

/**
 * 健康检查
 */
export async function healthCheck(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    const data = await response.json();
    return data.status === 'ok';
  } catch {
    return false;
  }
}

/**
 * 测试 API 连接
 */
export interface TestConnectionResult {
  success: boolean;
  message: string;
  models?: { id: string; created: number }[];
  error?: string;
}

export async function testConnection(apiKey: string, baseURL?: string, model?: string): Promise<TestConnectionResult> {
  try {
    const response = await fetch(`${API_BASE_URL}/settings/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, baseURL: baseURL || null, model: model || null })
    });

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('连接测试失败:', error);
    return {
      success: false,
      message: '连接测试失败，请检查网络'
    };
  }
}

/**
 * 获取可用模型列表
 */
export async function fetchModels(apiKey: string, baseURL?: string): Promise<{ success: boolean; models?: string[]; message?: string }> {
  try {
    const params = new URLSearchParams({ apiKey });
    if (baseURL) {
      params.append('baseURL', baseURL);
    }

    const response = await fetch(`${API_BASE_URL}/settings/models?${params}`);
    const data = await response.json();

    if (data.success) {
      return {
        success: true,
        models: data.models.map(m => m.id)
      };
    }

    return {
      success: false,
      message: data.message || '获取模型列表失败'
    };
  } catch (error) {
    console.error('获取模型列表失败:', error);
    return {
      success: false,
      message: '获取模型列表失败'
    };
  }
}
