import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import {
  Play, CheckCircle2, Loader2, ArrowLeft, Terminal, LayoutDashboard,
  AlertTriangle, FolderPlus, Move, Check, FileWarning
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { executeOrganization, OrganizeOperation } from '../../services/apiService';

export function ReviewExecuteView() {
  const navigate = useNavigate();
  const { currentIntent, addHistoryItem, addMessage, categoriesByContent, categoriesByType, categorizationMode, selectedWorkspace, realFiles, selectedFileIds } = useAppContext();

  const [status, setStatus] = useState<'idle' | 'executing' | 'success' | 'error'>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [operations, setOperations] = useState<OrganizeOperation[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);

  const activeCategories = categorizationMode === 'content' ? categoriesByContent : categoriesByType;
  const selectedFileIdSet = new Set(selectedFileIds);

  // 生成整理操作列表
  useEffect(() => {
    if (selectedWorkspace && activeCategories.length > 0) {
      generateOperations();
    }
  }, [selectedWorkspace, activeCategories, selectedFileIds]);

  const generateOperations = () => {
    setIsGenerating(true);
    const ops: OrganizeOperation[] = [];

    // 创建文件路径到新位置的映射
    const fileMap = new Map<string, { name: string; path: string }>();
    realFiles.forEach(file => {
      fileMap.set(file.id, { name: file.name, path: file.path });
    });

    activeCategories.forEach(category => {
      if (category.isLowValue) return; // 低价值文件不移动

      const selectedIdsInCategory = [
        ...category.fileIds,
        ...category.subfolders.flatMap(subfolder => subfolder.fileIds)
      ].filter(fileId => selectedFileIdSet.has(fileId));

      if (selectedIdsInCategory.length === 0) return;

      // 为每个分类创建目录
      const categoryPath = `${selectedWorkspace}\\${category.name}`;
      ops.push({
        type: 'create_directory',
        path: categoryPath,
        description: `创建分类目录: ${category.name}`
      });

      // 处理直接在该分类下的文件
      category.fileIds.forEach(fileId => {
        if (!selectedFileIdSet.has(fileId)) return;
        const file = fileMap.get(fileId);
        if (file) {
          ops.push({
            type: 'move',
            sourcePath: file.path,
            targetPath: `${categoryPath}\\${file.name}`,
            description: `移动: ${file.name} -> ${category.name}`
          });
        }
      });

      // 处理子文件夹
      category.subfolders.forEach(subfolder => {
        const subfolderPath = `${categoryPath}\\${subfolder.name}`;
        ops.push({
          type: 'create_directory',
          path: subfolderPath,
          description: `创建子目录: ${category.name}\\${subfolder.name}`
        });

        subfolder.fileIds.forEach(fileId => {
          if (!selectedFileIdSet.has(fileId)) return;
          const file = fileMap.get(fileId);
          if (file) {
            ops.push({
              type: 'move',
              sourcePath: file.path,
              targetPath: `${subfolderPath}\\${file.name}`,
              description: `移动: ${file.name} -> ${category.name}\\${subfolder.name}`
            });
          }
        });
      });
    });

    setOperations(ops);
    setIsGenerating(false);
  };

  const handleExecute = async () => {
    setStatus('executing');
    setLogs([
      '[系统] 初始化文件操作环境...',
      '[系统] 校验目标路径和文件冲突策略...',
      `[系统] 共需执行 ${operations.length} 个操作，其中移动 ${moveOps.length} 个文件`
    ]);

    try {
      const result = await executeOrganization(operations, selectedWorkspace);

      if (result.success) {
        const renamedCount = result.summary?.renamed || result.results?.filter(item => item.renamed).length || 0;
        const failedItems = result.results?.filter(item => !item.success) || [];
        setLogs(prev => [
          ...prev,
          ...((result.results || []).map(item => {
            if (!item.success) return `[失败] ${item.source || item.path}: ${item.error || '未知错误'}`;
            if (item.renamed) return `[重命名] ${item.target} -> ${item.finalTargetPath}`;
            return `[成功] ${item.type === 'move' ? item.source : item.path}`;
          })),
          `[${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] ✓ 执行完成`,
          `[系统] 成功: ${result.summary?.success || 0}, 失败: ${result.summary?.failed || 0}, 重命名: ${renamedCount}`
        ]);
        setStatus(failedItems.length > 0 ? 'error' : 'success');

        const summary = `执行完成：移动 ${moveOps.length} 个文件，创建 ${createDirOps.length} 个目录，重命名避让 ${renamedCount} 个冲突。`;
        addMessage({ role: 'ai', content: summary });

        addHistoryItem({
          action: currentIntent === 'CLEANUP' ? '清理闲置与无用文件' :
                  currentIntent === 'CREATE_AND_MOVE' ? '新建分类文件夹并移动' : '执行智能目录整理',
          details: summary,
          status: 'success'
        });
      } else {
        setLogs(prev => [...prev, `[错误] ${result.message}`]);
        setStatus('error');
      }
    } catch (error) {
      setLogs(prev => [...prev, `[错误] 执行失败: ${error}`]);
      setStatus('error');
    }
  };

  const moveOps = operations.filter(op => op.type === 'move');
  const createDirOps = operations.filter(op => op.type === 'create_directory');
  const lowValueCount = activeCategories
    .filter(category => category.isLowValue)
    .reduce((count, category) => count + category.fileIds.length + category.subfolders.reduce((sum, subfolder) => sum + subfolder.fileIds.length, 0), 0);

  if (!selectedWorkspace) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500">
        <AlertTriangle size={48} className="text-amber-500 mb-4" />
        <h2 className="text-lg font-medium text-slate-700">未选择工作空间</h2>
        <p className="text-[13px]">请先在左侧选择工作空间</p>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
        >
          返回首页
        </button>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col max-w-4xl mx-auto w-full">
      <div className="mb-6 flex-shrink-0">
        <button
          onClick={() => navigate('/smart-panel')}
          className="flex items-center gap-1.5 text-slate-500 hover:text-slate-800 mb-3 transition-colors"
          disabled={status === 'executing'}
        >
          <ArrowLeft size={14} /> 返回修改整理建议
        </button>
        <h1 className="text-xl font-semibold text-slate-800">安全执行与确认</h1>
        <p className="text-slate-500 mt-0.5">确认执行将真实应用结构变更，系统将在执行期间锁定相关文件。</p>
      </div>

      <div className="flex-1 flex gap-5 min-h-0">
        {/* Main Panel */}
        <div className="flex-1 flex flex-col justify-center">
          {status === 'idle' && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white p-8 rounded-md shadow-sm border border-slate-200 flex flex-col items-center justify-center h-full"
            >
              <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-5 border border-blue-100">
                <Play size={28} fill="currentColor" className="ml-1" />
              </div>
              <h2 className="text-lg font-semibold text-slate-800 mb-4">执行环境已就绪</h2>

              {isGenerating ? (
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 size={18} className="animate-spin" />
                  正在生成操作列表...
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-4 mb-6 w-full max-w-md">
                    <div className="bg-slate-50 p-3 rounded-lg text-center">
                      <FolderPlus size={20} className="text-emerald-500 mx-auto mb-1" />
                      <p className="text-2xl font-semibold text-slate-800">{createDirOps.length}</p>
                      <p className="text-xs text-slate-500">创建目录</p>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-lg text-center">
                      <Move size={20} className="text-blue-500 mx-auto mb-1" />
                      <p className="text-2xl font-semibold text-slate-800">{moveOps.length}</p>
                      <p className="text-xs text-slate-500">移动文件</p>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-lg text-center">
                      <FileWarning size={20} className="text-amber-500 mx-auto mb-1" />
                      <p className="text-2xl font-semibold text-slate-800">{lowValueCount}</p>
                      <p className="text-xs text-slate-500">保留低价值</p>
                    </div>
                  </div>

                  <p className="text-slate-500 mb-6 max-w-xs">
                    即将执行 <b>{operations.length}</b> 个操作，仅移动您在上一步勾选的文件。目标重名时会自动重命名，不会覆盖原文件。
                  </p>

                  <button
                    onClick={handleExecute}
                    disabled={operations.length === 0}
                    className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white px-6 py-2.5 rounded-md font-semibold text-sm shadow-sm transition-all"
                  >
                    开始安全执行
                  </button>
                </>
              )}
            </motion.div>
          )}

          {status === 'executing' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white p-8 rounded-md shadow-sm border border-blue-200 text-center flex flex-col items-center justify-center h-full"
            >
              <Loader2 size={40} className="text-blue-600 animate-spin mb-5" />
              <h2 className="text-base font-semibold text-slate-800 mb-2">系统正在处理文件...</h2>
              <p className="text-slate-500">为保障数据一致性，请勿关闭当前窗口或强行终止进程。</p>
            </motion.div>
          )}

          {status === 'success' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-emerald-50 p-8 rounded-md shadow-sm border border-emerald-200 text-center flex flex-col items-center justify-center h-full"
            >
              <CheckCircle2 size={50} className="text-emerald-600 mb-5" />
              <h2 className="text-lg font-semibold text-emerald-900 mb-2">目录整理已完成</h2>
              <p className="text-emerald-700/80 mb-6">
                已成功移动 {moveOps.length} 个文件。您的目录结构现已变得清晰有序。
              </p>

              <div className="flex justify-center gap-3">
                <button
                  onClick={() => navigate('/')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-md font-medium transition-all shadow-sm"
                >
                  整理其他目录
                </button>
                <button
                  onClick={() => navigate('/history')}
                  className="bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50 px-4 py-2 rounded-md font-medium transition-all shadow-sm flex items-center gap-1.5"
                >
                  <LayoutDashboard size={14} /> 查看操作历史
                </button>
              </div>
            </motion.div>
          )}

          {status === 'error' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-red-50 p-8 rounded-md shadow-sm border border-red-200 text-center flex flex-col items-center justify-center h-full"
            >
              <AlertTriangle size={50} className="text-red-600 mb-5" />
              <h2 className="text-lg font-semibold text-red-900 mb-2">执行过程中出现问题</h2>
              <p className="text-red-700/80 mb-6">部分操作未能成功完成，请查看右侧日志了解详情。</p>

              <div className="flex justify-center gap-3">
                <button
                  onClick={() => navigate('/smart-panel')}
                  className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-md font-medium transition-all shadow-sm"
                >
                  返回检查
                </button>
                <button
                  onClick={() => {
                    setStatus('idle');
                    setLogs([]);
                  }}
                  className="bg-white text-red-700 border border-red-300 hover:bg-red-50 px-4 py-2 rounded-md font-medium transition-all shadow-sm"
                >
                  重试
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Console / Status Side Panel */}
        <div className="w-[340px] flex-shrink-0">
          <div className="bg-slate-900 rounded-md shadow-sm border border-slate-700 h-full flex flex-col overflow-hidden text-slate-300">
            <div className="border-b border-slate-700 bg-slate-800 p-2.5 flex items-center gap-1.5 flex-shrink-0">
              <Terminal size={14} className="text-slate-400" />
              <span className="font-mono font-medium">执行终端日志 (Console)</span>
            </div>
            <div className="flex-1 p-3 overflow-y-auto font-mono text-slate-300 space-y-1.5 text-[11px] leading-relaxed">
              {logs.length === 0 ? (
                <p className="text-slate-500 italic">等待执行...</p>
              ) : (
                logs.map((log, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -5 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={log.includes('错误') || log.includes('Error') ? 'text-red-400' : ''}
                  >
                    {log}
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
