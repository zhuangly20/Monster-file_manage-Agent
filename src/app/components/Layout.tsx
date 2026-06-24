import { Outlet, useLocation, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { 
  FolderSearch, 
  BrainCircuit, 
  ListChecks, 
  Wand2, 
  Bell, 
  UserCircle,
  ChevronRight,
  Settings,
  X,
  Loader2,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  History,
  Undo2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAppContext } from "../context/AppContext";
import { GlobalChat } from "./GlobalChat";
import { testConnection, fetchModels } from "../services/apiService";

function SettingsModal() {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    apiKey,
    setApiKey,
    baseURL,
    setBaseURL,
    selectedModel,
    setSelectedModel,
    availableModels,
    setAvailableModels,
    userPreferences,
    recordClassificationStyle
  } = useAppContext();

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelSearchTerm, setModelSearchTerm] = useState("");

  // 本地状态用于编辑
  const [localApiKey, setLocalApiKey] = useState("");
  const [localBaseURL, setLocalBaseURL] = useState("");

  // 过滤模型列表
  const filteredModels = availableModels.filter(model =>
    model.toLowerCase().includes(modelSearchTerm.toLowerCase())
  );

  // 同步外部状态到本地
  useEffect(() => {
    if (isSettingsOpen) {
      setLocalApiKey(apiKey || "");
      setLocalBaseURL(baseURL || "");
    }
  }, [isSettingsOpen, apiKey, baseURL]);

  const handleTestConnection = async () => {
    if (!localApiKey.trim()) {
      setTestResult({ success: false, message: "请输入 API Key" });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    setAvailableModels([]);

    try {
      const result = await testConnection(localApiKey, localBaseURL || undefined, selectedModel || undefined);

      if (result.success) {
        // 区分"端点通"和"模型可用"：modelOk 明确告知当前选中模型是否能调用
        const modelOk = (result as any).modelOk;
        if (modelOk === false) {
          // 端点通了，但当前模型不可用——给醒目提示
          setTestResult({ success: false, message: result.message || '当前模型不可用，请换一个再试' });
        } else {
          setTestResult({ success: true, message: result.message || '连接成功！' });
        }
        setApiKey(localApiKey);
        setBaseURL(localBaseURL);
        
        setIsLoadingModels(true);
        const modelsResult = await fetchModels(localApiKey, localBaseURL || undefined);
        
        if (modelsResult.success && modelsResult.models && modelsResult.models.length > 0) {
          setAvailableModels(modelsResult.models);
          const defaultModel = modelsResult.models.find(m => m.includes('gpt-4o')) || modelsResult.models.find(m => m.includes('gpt-4')) || modelsResult.models[0];
          setSelectedModel(defaultModel);
          setIsLoadingModels(false);
        } else if (modelsResult.success && modelsResult.models && modelsResult.models.length === 0) {
          const fallbackModels = ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'];
          setAvailableModels(fallbackModels);
          setSelectedModel('gpt-4o');
          setIsLoadingModels(false);
        } else {
          setIsLoadingModels(false);
        }
      } else {
        const errorMsg = result.error ? `${result.message} (${result.error})` : result.message;
        setTestResult({ success: false, message: errorMsg });
      }
    } catch (error) {
      console.error('连接测试异常:', error);
      setTestResult({ success: false, message: `连接测试失败: ${error.message || '请检查网络'}` });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    setApiKey(localApiKey);
    setBaseURL(localBaseURL);
    setIsSettingsOpen(false);
  };

  if (!isSettingsOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/20 z-50 flex items-center justify-center backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl shadow-xl w-[500px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-100 flex-shrink-0">
          <h2 className="font-semibold text-slate-800 flex items-center gap-2">
            <Settings size={18} className="text-slate-500" />
            系统设置
          </h2>
          <button 
            onClick={() => setIsSettingsOpen(false)}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        
        <div className="p-5 space-y-5 overflow-y-auto flex-1 min-h-0">
          {/* API 地址 */}
          <div>
            <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
              API 地址
            </label>
            <input 
              type="text"
              value={localBaseURL}
              onChange={(e) => setLocalBaseURL(e.target.value)}
              placeholder="https://api.openai.com/v1 (留空使用默认地址)"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
            />
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              支持 OpenAI 兼容 API。留空使用默认地址。
            </p>
          </div>

          {/* API Key */}
          <div>
            <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
              API Key
            </label>
            <input 
              type="password"
              value={localApiKey}
              onChange={(e) => setLocalApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
            />
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              在此配置您的 API Key。信息仅保存在本地。
            </p>
          </div>

          {/* 测试连接按钮 */}
          <div className="flex items-center gap-3">
            <button 
              onClick={handleTestConnection}
              disabled={isTesting || !localApiKey.trim()}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-[13px] font-medium transition-colors"
            >
              {isTesting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  测试中...
                </>
              ) : (
                <>
                  <RefreshCw size={14} />
                  测试连接
                </>
              )}
            </button>
            
            {testResult && (
              <div className={`flex items-center gap-2 text-[13px] ${testResult.success ? 'text-green-600' : 'text-red-500'}`}>
                {testResult.success ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                {testResult.message}
              </div>
            )}
          </div>

          {/* 模型选择 */}
          <div>
            <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
              选择模型 ({availableModels.length} 个可用)
            </label>
            {isLoadingModels ? (
              <div className="flex items-center gap-2 text-[13px] text-slate-500 py-2">
                <Loader2 size={14} className="animate-spin" />
                加载模型列表...
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="搜索模型..."
                  value={modelSearchTerm}
                  onChange={(e) => setModelSearchTerm(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                />
                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                  {availableModels.length === 0 ? (
                    <div className="px-3 py-2 text-[13px] text-slate-400">
                      点击"测试连接"获取模型
                    </div>
                  ) : filteredModels.length === 0 ? (
                    <div className="px-3 py-2 text-[13px] text-slate-400">
                      没有匹配的模型
                    </div>
                  ) : (
                    filteredModels.map(model => (
                      <div
                        key={model}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedModel(model);
                          console.log('选择模型:', model);
                        }}
                        className={`px-3 py-2 text-[13px] cursor-pointer transition-colors select-none ${
                          selectedModel === model
                            ? 'bg-blue-50 text-blue-700 font-medium'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        {model}
                      </div>
                    ))
                  )}
                </div>
                {selectedModel && (
                  <div className="text-[12px] text-slate-500">
                    当前选择: <span className="font-medium text-blue-600">{selectedModel}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 学习到的用户偏好 */}
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-[13px] font-medium text-slate-700 mb-2">
              我记住的整理习惯
            </label>
            {(userPreferences.preferredCategoryNames.length === 0 && !userPreferences.classificationStyle) ? (
              <p className="text-[12px] text-slate-400">还没记到东西。多用几次我就会知道你喜欢怎么分了～</p>
            ) : (
              <div className="space-y-2 text-[12px]">
                {userPreferences.classificationStyle && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">你偏好的分类方式</span>
                    <span className="font-medium text-blue-600">
                      {userPreferences.classificationStyle === 'type' ? '按文件类型' : '按内容/用途'}
                    </span>
                  </div>
                )}
                {userPreferences.preferredCategoryNames.length > 0 && (
                  <div>
                    <p className="text-slate-500 mb-1">常用分类名（按频次）</p>
                    <div className="flex flex-wrap gap-1.5">
                      {userPreferences.preferredCategoryNames.slice(0, 8).map((name) => (
                        <span key={name} className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full text-[11px] border border-blue-100">
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  onClick={() => {
                    if (confirm('确认清空已学到的整理习惯吗？下次会从零开始记。')) {
                      localStorage.removeItem('userPreferences');
                      location.reload();
                    }
                  }}
                  className="text-[11px] text-slate-400 hover:text-red-500 transition-colors mt-1"
                >
                  清空记忆
                </button>
              </div>
            )}
          </div>
        </div>
        
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-3 flex-shrink-0">
          <button 
            onClick={() => setIsSettingsOpen(false)}
            className="px-4 py-1.5 rounded-lg text-[13px] font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            取消
          </button>
          <button 
            onClick={handleSave}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg text-[13px] font-medium transition-colors"
          >
            保存设置
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { maxAllowedStep, setIsSettingsOpen, history, undoHistoryItem } = useAppContext();
  const [showHistory, setShowHistory] = useState(false);

  const workflowItems = [
    { path: "/", icon: <FolderSearch size={16} />, label: "工作区概况", stepIndex: 0 },
    { path: "/smart-panel", icon: <BrainCircuit size={16} />, label: "智能整理面板", stepIndex: 1 },
    { path: "/execute", icon: <Wand2 size={16} />, label: "确认执行", stepIndex: 2 },
  ];

  return (
    <div className="flex h-screen w-full bg-slate-50 text-slate-800 text-[13px] font-sans antialiased overflow-hidden">
      <SettingsModal />

      {/* 历史记录弹窗 */}
      <AnimatePresence>
        {showHistory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/20 z-50 flex items-start justify-end backdrop-blur-sm"
            onClick={() => setShowHistory(false)}
          >
            <motion.div
              initial={{ x: 300 }}
              animate={{ x: 0 }}
              exit={{ x: 300 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white h-full w-[380px] shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-semibold text-slate-800 flex items-center gap-2">
                  <History size={18} className="text-slate-500" />
                  操作历史
                </h2>
                <button
                  onClick={() => setShowHistory(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-4 overflow-y-auto h-[calc(100%-60px)]">
                {history.length === 0 ? (
                  <div className="text-center text-slate-400 py-8">
                    暂无操作记录
                  </div>
                ) : (
                  <div className="space-y-3">
                    {history.map((item) => (
                      <div
                        key={item.id}
                        className="bg-slate-50 rounded-lg p-3 border border-slate-100"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${
                              item.status === 'success' ? 'bg-green-500' :
                              item.status === 'failed' ? 'bg-red-500' :
                              item.status === 'pending' ? 'bg-yellow-500' :
                              'bg-slate-400'
                            }`} />
                            <span className="font-medium text-slate-700">{item.action}</span>
                          </div>
                          {item.status === 'success' && (
                            <button
                              onClick={() => undoHistoryItem(item.id)}
                              className="text-slate-400 hover:text-blue-600 p-1 rounded transition-colors"
                              title="撤销此操作"
                            >
                              <Undo2 size={14} />
                            </button>
                          )}
                        </div>
                        <p className="text-[12px] text-slate-500 ml-4">{item.details}</p>
                        <p className="text-[11px] text-slate-400 mt-1 ml-4">{item.date}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global AI Chat on the Left */}
      <GlobalChat />

      {/* Main Content Area on the Right */}
      <main className="flex-1 flex flex-col relative bg-slate-50 min-w-0">
        
        {/* Top Header with Horizontal Stepper */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 z-10 flex-shrink-0">
          <div className="flex items-center gap-1 flex-1">
            {workflowItems.map((item, index) => {
              const isActive = location.pathname === item.path;
              const isLocked = item.stepIndex > maxAllowedStep;
              const isCompleted = item.stepIndex < maxAllowedStep;
              
              return (
                <div key={item.path} className="flex items-center">
                  <div 
                    onClick={() => { if (!isLocked) navigate(item.path); }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full transition-all ${
                      isLocked ? "opacity-40 cursor-not-allowed" : "cursor-pointer hover:bg-slate-50"
                    } ${
                      isActive ? "bg-blue-50 text-blue-700 font-medium shadow-sm" : 
                      isCompleted ? "text-slate-700 font-medium" : "text-slate-500"
                    }`}
                  >
                    <div className={`p-1 rounded-full ${isActive ? 'bg-blue-100 text-blue-600' : isCompleted ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-400'}`}>
                      {item.icon}
                    </div>
                    <span>{item.label}</span>
                  </div>
                  
                  {index < workflowItems.length - 1 && (
                    <ChevronRight size={14} className="text-slate-300 mx-2" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-5 shrink-0 border-l border-slate-200 pl-6 ml-4">
            <button
              onClick={() => setShowHistory(true)}
              className="relative cursor-pointer hover:text-blue-600 transition-colors text-slate-500"
              title="操作历史"
            >
              <History size={18} />
              {history.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-blue-500 text-white text-[10px] rounded-full flex items-center justify-center border border-white">
                  {history.length > 9 ? '9+' : history.length}
                </span>
              )}
            </button>
            <Settings
              size={20}
              className="text-slate-400 cursor-pointer hover:text-blue-600 transition-colors"
              onClick={() => setIsSettingsOpen(true)}
            />
          </div>
        </header>

        {/* View Outlet Container */}
        <div className="flex-1 overflow-hidden flex flex-col relative">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="absolute inset-0 p-6 overflow-y-auto"
          >
            <Outlet />
          </motion.div>
        </div>
      </main>
    </div>
  );
}
