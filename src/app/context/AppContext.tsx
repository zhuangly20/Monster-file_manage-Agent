import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { AICategory } from "../services/aiService";

export type MessageAction =
  | { label: string; kind: 'open-settings' }
  | { label: string; kind: 'send-text'; text: string };

export type Message = {
  id: string;
  role: 'ai' | 'user' | 'system';
  content: string;
  actions?: MessageAction[];
};

export type IntentType = "CLASSIFY" | "CLEANUP" | "CREATE_AND_MOVE" | "UNKNOWN";

export type HistoryItem = {
  id: string;
  date: string;
  action: string;
  details: string;
  status: "success" | "failed" | "pending" | "undone";
};

export type CategorizationMode = "content" | "type";

export interface UserPreferences {
  preferredCategoryNames: string[];
  recentCategories: string[];
  classificationStyle?: 'type' | 'content';
  keepLowValue?: boolean;
}

const DEFAULT_USER_PREFERENCES: UserPreferences = {
  preferredCategoryNames: [],
  recentCategories: []
};

export interface RealFile {
  id: string;
  name: string;
  path: string;
  type: string;
  extension: string;
  size: number;
  sizeFormatted: string;
  modified: string;
  context?: string;
}

interface AppContextType {
  maxAllowedStep: number;
  setMaxAllowedStep: (step: number) => void;
  currentIntent: IntentType;
  setCurrentIntent: (intent: IntentType) => void;
  history: HistoryItem[];
  addHistoryItem: (item: Omit<HistoryItem, "id" | "date">) => void;
  undoHistoryItem: (id: string) => void;
  messages: Message[];
  addMessage: (msg: Omit<Message, "id">) => void;
  isExecuting: boolean;
  setIsExecuting: (isExecuting: boolean) => void;
  selectedWorkspace: string | null;
  setSelectedWorkspace: (workspace: string | null) => void;
  apiKey: string;
  setApiKey: (key: string) => void;
  baseURL: string;
  setBaseURL: (url: string) => void;
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  availableModels: string[];
  setAvailableModels: (models: string[]) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (isOpen: boolean) => void;
  categorizationMode: CategorizationMode;
  setCategorizationMode: (mode: CategorizationMode) => void;
  categoriesByContent: AICategory[];
  setCategoriesByContent: (categories: AICategory[] | ((prev: AICategory[]) => AICategory[])) => void;
  categoriesByType: AICategory[];
  setCategoriesByType: (categories: AICategory[] | ((prev: AICategory[]) => AICategory[])) => void;
  realFiles: RealFile[];
  setRealFiles: (files: RealFile[]) => void;
  scanResult: any;
  setScanResult: (result: any) => void;
  selectedFileIds: string[];
  setSelectedFileIds: (ids: string[]) => void;
  // 分类历史记录（用于撤回）
  categoryHistory: AICategory[][];
  setCategoryHistory: React.Dispatch<React.SetStateAction<AICategory[][]>>;
  // 用户偏好（用于个性化分类）
  userPreferences: UserPreferences;
  recordClassificationStyle: (style: 'type' | 'content') => void;
  recordCategoryUsage: (categoryNames: string[]) => void;
  setKeepLowValue: (keep: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [maxAllowedStep, setMaxAllowedStep] = useState<number>(0);
  const [currentIntent, setCurrentIntent] = useState<IntentType>("UNKNOWN");
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<string | null>(null);

  const [apiKey, setApiKey] = useState<string>(() => {
    return localStorage.getItem('apiKey') || "";
  });
  const [baseURL, setBaseURL] = useState<string>(() => {
    return localStorage.getItem('baseURL') || "";
  });
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    return localStorage.getItem('selectedModel') || "kimi-k2.6";
  });
  const [availableModels, setAvailableModels] = useState<string[]>(() => {
    const saved = localStorage.getItem('availableModels');
    return saved ? JSON.parse(saved) : [];
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  useEffect(() => {
    localStorage.setItem('apiKey', apiKey);
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem('baseURL', baseURL);
  }, [baseURL]);

  useEffect(() => {
    localStorage.setItem('selectedModel', selectedModel);
  }, [selectedModel]);

  useEffect(() => {
    localStorage.setItem('availableModels', JSON.stringify(availableModels));
  }, [availableModels]);

  const [categorizationMode, setCategorizationMode] = useState<CategorizationMode>("content");
  const [categoriesByContent, setCategoriesByContent] = useState<AICategory[]>([]);
  const [categoriesByType, setCategoriesByType] = useState<AICategory[]>([]);

  // 分类历史记录（用于撤回）
  const [categoryHistory, setCategoryHistory] = useState<AICategory[][]>([]);

  // 真实文件数据
  const [realFiles, setRealFiles] = useState<RealFile[]>([]);
  const [scanResult, setScanResult] = useState<any>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);

  const [messages, setMessages] = useState<Message[]>(() => {
    // 根据已学习的偏好，给一个更"认识你"的欢迎语
    let prefs: UserPreferences = DEFAULT_USER_PREFERENCES;
    try {
      const saved = localStorage.getItem('userPreferences');
      if (saved) prefs = { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(saved) };
    } catch { /* ignore */ }

    const hasPref = (prefs.preferredCategoryNames?.length || 0) > 0 || !!prefs.classificationStyle;
    if (!hasPref) {
      return [
        { id: "init", role: "ai", content: "你好，我是小小怪，专门帮你理一理乱糟糟的文件夹。点一下输入框左下角的📁选个目录，或者直接告诉我「帮我整理桌面」「按类型分一下下载文件夹」都行。" }
      ];
    }
    const styleText = prefs.classificationStyle === 'type' ? '按类型' : '按内容';
    const namesText = prefs.preferredCategoryNames.slice(0, 3).join('、');
    const intro = namesText
      ? `欢迎回来～上次你常用「${namesText}」这类分类，习惯${styleText}分。`
      : `欢迎回来～你之前习惯${styleText}分类。`;
    return [
      { id: "init", role: "ai", content: `${intro}选个目录我就开干，或者直接告诉我整理需求。` }
    ];
  });

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('history', JSON.stringify(history));
  }, [history]);

  // 用户偏好（持久化）
  const [userPreferences, setUserPreferences] = useState<UserPreferences>(() => {
    try {
      const saved = localStorage.getItem('userPreferences');
      if (saved) {
        return { ...DEFAULT_USER_PREFERENCES, ...JSON.parse(saved) };
      }
    } catch { /* ignore */ }
    return DEFAULT_USER_PREFERENCES;
  });

  useEffect(() => {
    localStorage.setItem('userPreferences', JSON.stringify(userPreferences));
  }, [userPreferences]);

  const recordClassificationStyle = (style: 'type' | 'content') => {
    setUserPreferences(prev => ({ ...prev, classificationStyle: style }));
  };

  const recordCategoryUsage = (categoryNames: string[]) => {
    if (!categoryNames || categoryNames.length === 0) return;
    setUserPreferences(prev => {
      // recentCategories：保留最近 10 个，去重
      const recent = [...categoryNames, ...prev.recentCategories].filter(
        (name, idx, arr) => name && arr.indexOf(name) === idx
      ).slice(0, 10);
      // preferredCategoryNames：按出现频次，取前 8 个
      const all = [...prev.preferredCategoryNames, ...categoryNames];
      const freq = new Map<string, number>();
      all.forEach(n => freq.set(n, (freq.get(n) || 0) + 1));
      const preferred = [...freq.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name]) => name);
      return { ...prev, recentCategories: recent, preferredCategoryNames: preferred };
    });
  };

  const setKeepLowValue = (keep: boolean) => {
    setUserPreferences(prev => ({ ...prev, keepLowValue: keep }));
  };

  const addHistoryItem = (item: Omit<HistoryItem, "id" | "date">) => {
    const newItem: HistoryItem = {
      ...item,
      id: Date.now().toString(),
      date: new Date().toLocaleString()
    };
    setHistory(prev => [newItem, ...prev]);
  };

  const undoHistoryItem = (id: string) => {
    setHistory(prev => prev.map(item =>
      item.id === id ? { ...item, status: "undone", details: item.details + " (已撤回)" } : item
    ));
    addMessage({ role: 'system', content: "已撤回上一步操作。" });
  };

  const addMessage = (item: Omit<Message, "id">) => {
    const newItem: Message = {
      ...item,
      id: Date.now().toString() + Math.random().toString(36).substring(7)
    };
    setMessages(prev => [...prev, newItem]);
  };

  return (
    <AppContext.Provider value={{
      maxAllowedStep,
      setMaxAllowedStep,
      currentIntent,
      setCurrentIntent,
      history,
      addHistoryItem,
      undoHistoryItem,
      messages,
      addMessage,
      isExecuting,
      setIsExecuting,
      selectedWorkspace,
      setSelectedWorkspace,
      apiKey,
      setApiKey,
      baseURL,
      setBaseURL,
      selectedModel,
      setSelectedModel,
      availableModels,
      setAvailableModels,
      isSettingsOpen,
      setIsSettingsOpen,
      categorizationMode,
      setCategorizationMode,
      categoriesByContent,
      setCategoriesByContent,
      categoriesByType,
      setCategoriesByType,
      realFiles,
      setRealFiles,
      scanResult,
      setScanResult,
      selectedFileIds,
      setSelectedFileIds,
      categoryHistory,
      setCategoryHistory,
      userPreferences,
      recordClassificationStyle,
      recordCategoryUsage,
      setKeepLowValue
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error("useAppContext must be used within an AppProvider");
  }
  return context;
}
