import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { useDrag, useDrop } from "react-dnd";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight, BrainCircuit, GripVertical, Check,
  FileImage, FileVideo, FileArchive, FileText, File,
  Trash2, FolderOpen, Plus, Edit2, FolderPlus, Layers, Loader2, Undo2,
  ChevronDown, ChevronRight, Minimize2, Maximize2
} from "lucide-react";
import { useAppContext, RealFile } from "../../context/AppContext";
import { classifyFiles } from "../../services/apiService";

const ItemTypes = {
  FILE: "file",
};

const getFileIcon = (extension: string) => {
  const ext = extension.toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg'].includes(ext)) {
    return <FileImage size={16} className="text-blue-500" />;
  }
  if (['.mp4', '.avi', '.mkv', '.mov', '.wmv'].includes(ext)) {
    return <FileVideo size={16} className="text-purple-500" />;
  }
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) {
    return <FileArchive size={16} className="text-amber-500" />;
  }
  if (['.doc', '.docx', '.pdf', '.txt', '.rtf'].includes(ext)) {
    return <FileText size={16} className="text-emerald-500" />;
  }
  if (['.xls', '.xlsx', '.csv'].includes(ext)) {
    return <FileText size={16} className="text-cyan-500" />;
  }
  return <File size={16} className="text-slate-400" />;
};

const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

interface DraggableFileProps {
  file: RealFile;
  categoryId: string;
  subfolderId?: string;
  isSelected: boolean;
  lowValueReason?: string;
  onToggle: (id: string) => void;
}

function DraggableFile({ file, categoryId, subfolderId, isSelected, lowValueReason, onToggle }: DraggableFileProps) {
  const [{ isDragging }, dragRef] = useDrag(() => ({
    type: ItemTypes.FILE,
    item: { fileId: file.id, sourceCategoryId: categoryId, sourceSubfolderId: subfolderId },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  return (
    <div
      ref={dragRef}
      className={`flex items-center gap-1.5 px-2 py-1 rounded transition-all ${
        isDragging ? 'opacity-50' : 'opacity-100'
      } ${
        isSelected ? 'bg-blue-50/80 border border-blue-100' : 'bg-white border border-transparent hover:bg-slate-50'
      } cursor-grab active:cursor-grabbing group`}
      title={lowValueReason ? `${file.name}\n低价值线索：${lowValueReason}` : file.name}
    >
      <button
        onClick={() => onToggle(file.id)}
        className={`flex-shrink-0 w-3.5 h-3.5 rounded-sm flex items-center justify-center border transition-colors ${
          isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 text-transparent hover:border-blue-400 bg-white'
        }`}
      >
        <Check size={10} strokeWidth={3} />
      </button>
      <span className="flex-shrink-0">{getFileIcon(file.extension)}</span>
      <span className={`flex-1 min-w-0 truncate text-[12px] ${isSelected ? 'text-slate-800' : 'text-slate-600'} ${lowValueReason ? 'text-slate-500' : ''}`}>
        {file.name}
      </span>
      <span className="text-[10px] text-slate-400 flex-shrink-0">{file.sizeFormatted}</span>
      {lowValueReason && (
        <Trash2 size={10} className="text-red-400 flex-shrink-0" />
      )}
    </div>
  );
}

interface SubfolderDropZoneProps {
  subfolder: { id: string; name: string; fileIds: string[] };
  categoryId: string;
  files: RealFile[];
  selectedFiles: Set<string>;
  lowValueReasonMap?: Map<string, string>;
  onToggleFile: (id: string) => void;
  onMoveFile: (fileId: string, srcCat: string, tgtCat: string, srcSub?: string, tgtSub?: string) => void;
  onDeleteSubfolder: (catId: string, subId: string) => void;
}

function SubfolderDropZone({ subfolder, categoryId, files, selectedFiles, lowValueReasonMap, onToggleFile, onMoveFile, onDeleteSubfolder }: SubfolderDropZoneProps) {
  const [{ isOver }, dropRef] = useDrop(() => ({
    accept: ItemTypes.FILE,
    drop: (item: { fileId: string, sourceCategoryId: string, sourceSubfolderId?: string }) => {
      if (item.sourceCategoryId !== categoryId || item.sourceSubfolderId !== subfolder.id) {
        onMoveFile(item.fileId, item.sourceCategoryId, categoryId, item.sourceSubfolderId, subfolder.id);
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  const subFiles = files.filter(f => subfolder.fileIds.includes(f.id));

  return (
    <div
      ref={dropRef}
      className={`border rounded mb-1.5 overflow-hidden transition-colors ${isOver ? 'border-blue-400 bg-blue-50/50' : 'border-slate-200 bg-white'}`}
    >
      <div className="flex items-center justify-between px-1.5 py-1 bg-slate-50 border-b border-slate-100 group">
        <div className="flex items-center gap-1 text-slate-700 font-medium text-[11px] min-w-0">
          <FolderOpen size={12} className="text-amber-500 flex-shrink-0" />
          <span className="truncate" title={subfolder.name}>{subfolder.name}</span>
          <span className="text-slate-400 text-[10px] flex-shrink-0">({subfolder.fileIds.length})</span>
        </div>
        <button
          onClick={() => onDeleteSubfolder(categoryId, subfolder.id)}
          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-all p-0.5"
          title="删除子文件夹"
        >
          <Trash2 size={10} />
        </button>
      </div>
      <div className="p-1 space-y-0.5 min-h-[28px]">
        {subFiles.map(file => (
          <DraggableFile
            key={file.id}
            file={file}
            categoryId={categoryId}
            subfolderId={subfolder.id}
            isSelected={selectedFiles.has(file.id)}
            lowValueReason={lowValueReasonMap?.get(file.id)}
            onToggle={onToggleFile}
          />
        ))}
        {subFiles.length === 0 && (
          <div className="text-[10px] text-slate-400 text-center py-1">空</div>
        )}
      </div>
    </div>
  );
}

interface CategoryColumnProps {
  category: { id: string; name: string; description: string; isLowValue?: boolean; fileIds: string[]; subfolders: { id: string; name: string; fileIds: string[] }[]; files?: { id: string; name: string; path: string; lowValueReason?: string }[] };
  files: RealFile[];
  selectedFiles: Set<string>;
  collapsed: boolean;
  onToggleCollapse: (id: string) => void;
  onToggleFile: (id: string) => void;
  onMoveFile: (fileId: string, srcCat: string, tgtCat: string, srcSub?: string, tgtSub?: string) => void;
  onSelectAll: (categoryId: string, select: boolean) => void;
  onRenameCategory: (id: string, newName: string) => void;
  onDeleteCategory: (id: string) => void;
  onAddSubfolder: (id: string, name: string) => void;
  onDeleteSubfolder: (catId: string, subId: string) => void;
}

function CategoryColumn({
  category, files, selectedFiles, collapsed, onToggleCollapse, onToggleFile, onMoveFile, onSelectAll,
  onRenameCategory, onDeleteCategory, onAddSubfolder, onDeleteSubfolder
}: CategoryColumnProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(category.name);

  const [{ isOver }, dropRef] = useDrop(() => ({
    accept: ItemTypes.FILE,
    drop: (item: { fileId: string, sourceCategoryId: string, sourceSubfolderId?: string }, monitor) => {
      if (monitor.didDrop()) return;
      if (item.sourceCategoryId !== category.id || item.sourceSubfolderId !== undefined) {
        onMoveFile(item.fileId, item.sourceCategoryId, category.id, item.sourceSubfolderId, undefined);
      }
    },
    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
    }),
  }));

  // 创建文件ID到低价值原因的映射
  const lowValueReasonMap = new Map<string, string>();
  if (category.files) {
    category.files.forEach(f => {
      if (f.lowValueReason) {
        lowValueReasonMap.set(f.id, f.lowValueReason);
      }
    });
  }

  const allFileIds = [
    ...category.fileIds,
    ...category.subfolders.flatMap(s => s.fileIds)
  ];
  const allCategoryFilesSelected = allFileIds.length > 0 && allFileIds.every(id => selectedFiles.has(id));
  const categoryFiles = files.filter(f => category.fileIds.includes(f.id));

  const handleRename = () => {
    if (editName.trim()) {
      onRenameCategory(category.id, editName.trim());
    } else {
      setEditName(category.name);
    }
    setIsEditing(false);
  };

  return (
    <div
      ref={dropRef}
      className={`flex flex-col bg-white rounded-lg border flex-shrink-0 w-[220px] ${collapsed ? '' : 'h-full'} overflow-hidden transition-colors ${
        isOver ? 'border-blue-400 bg-blue-50/30' : category.isLowValue ? 'border-red-100' : 'border-slate-200'
      }`}
    >
      <div className={`px-2.5 py-2 border-b flex-shrink-0 group ${category.isLowValue ? 'bg-red-50/50 border-red-100' : 'bg-slate-50/50 border-slate-100'}`}>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onToggleCollapse(category.id)}
            className="flex-shrink-0 text-slate-400 hover:text-slate-700 transition-colors"
            title={collapsed ? '展开' : '折叠'}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </button>
          {category.isLowValue ? <Trash2 size={14} className="text-red-500 flex-shrink-0" /> : <FolderOpen size={14} className="text-blue-500 flex-shrink-0" />}

          {isEditing ? (
            <input
              autoFocus
              value={editName}
              onChange={e => setEditName(e.target.value)}
              onBlur={handleRename}
              onKeyDown={e => e.key === 'Enter' && handleRename()}
              className="flex-1 min-w-0 font-medium text-[13px] bg-white border border-blue-300 rounded px-1 py-0.5 outline-none"
            />
          ) : (
            <h3
              className={`flex-1 min-w-0 truncate font-medium text-[13px] ${category.isLowValue ? 'text-red-700' : 'text-slate-800'}`}
              title={category.name}
            >
              {category.name}
            </h3>
          )}

          <span className="bg-white border border-slate-200 text-slate-500 text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0">
            {allFileIds.length}
          </span>

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
            {!category.isLowValue && (
              <>
                <button onClick={() => setIsEditing(true)} className="p-0.5 text-slate-400 hover:text-blue-600 rounded" title="重命名"><Edit2 size={12} /></button>
                <button
                  onClick={() => {
                    const name = prompt("请输入新子文件夹名称：", "新建文件夹");
                    if (name) onAddSubfolder(category.id, name);
                  }}
                  className="p-0.5 text-slate-400 hover:text-blue-600 rounded" title="新建子文件夹"
                ><FolderPlus size={12} /></button>
                <button
                  onClick={() => { if(confirm("确定删除该分类吗？")) onDeleteCategory(category.id) }}
                  className="p-0.5 text-slate-400 hover:text-red-600 rounded" title="删除分类"
                ><Trash2 size={12} /></button>
              </>
            )}
          </div>
        </div>

        {!collapsed && category.description && (
          <p className="text-[11px] text-slate-500 leading-snug mt-1.5 line-clamp-2">
            {category.description}
          </p>
        )}

        {!collapsed && allFileIds.length > 0 && (
          <button
            onClick={() => onSelectAll(category.id, !allCategoryFilesSelected)}
            className="mt-1.5 text-[11px] text-blue-600 hover:text-blue-700 font-medium transition-colors"
          >
            {allCategoryFilesSelected ? "取消全选" : "全选本类"}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="flex-1 overflow-y-auto p-1.5 bg-slate-50/30">
          <AnimatePresence>
            {category.subfolders.map(sub => (
              <SubfolderDropZone
                key={sub.id}
                subfolder={sub}
                categoryId={category.id}
                files={files}
                selectedFiles={selectedFiles}
                lowValueReasonMap={lowValueReasonMap}
                onToggleFile={onToggleFile}
                onMoveFile={onMoveFile}
                onDeleteSubfolder={onDeleteSubfolder}
              />
            ))}

            <div className="space-y-0.5 mt-1 min-h-[36px]">
              {categoryFiles.map(file => (
                <DraggableFile
                  key={file.id}
                  file={file}
                  categoryId={category.id}
                  isSelected={selectedFiles.has(file.id)}
                  lowValueReason={lowValueReasonMap.get(file.id)}
                  onToggle={onToggleFile}
                />
              ))}
              {categoryFiles.length === 0 && category.subfolders.length === 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="h-14 flex items-center justify-center border border-dashed border-slate-200 rounded text-slate-400 text-[11px]"
                >
                  拖文件到这里
                </motion.div>
              )}
            </div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

export function SmartAnalysisView() {
  const navigate = useNavigate();
  const {
    setMaxAllowedStep,
    categorizationMode,
    setCategorizationMode,
    categoriesByContent,
    setCategoriesByContent,
    categoriesByType,
    setCategoriesByType,
    realFiles,
    setRealFiles,
    selectedWorkspace,
    addMessage,
    apiKey,
    baseURL,
    selectedModel,
    categoryHistory,
    setCategoryHistory,
    setSelectedFileIds
  } = useAppContext();

  const [loading, setLoading] = useState(false);
  const [isClassifying, setIsClassifying] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  // 撤回栈：保存当前模式的分类快照。每次 mutate 前 push。
  // 注意：categoryHistory 在 Context 里是共享的，AI 重分类已会用 saveToHistory；
  // 这里覆盖式使用，同模式下进栈最多 30 步。
  const MAX_UNDO = 30;
  const snapshot = (cats: any[]) => JSON.parse(JSON.stringify(cats));

  // 包装：变更前进栈，再执行 updater
  const mutateCategories = (updater: (prev: any[]) => any[]) => {
    if (categorizationMode === 'content') {
      setCategoryHistory(prev => {
        const next = [...prev, snapshot(categoriesByContent)];
        return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
      });
      setCategoriesByContent(prev => updater(prev));
    } else {
      setCategoryHistory(prev => {
        const next = [...prev, snapshot(categoriesByType)];
        return next.length > MAX_UNDO ? next.slice(next.length - MAX_UNDO) : next;
      });
      setCategoriesByType(prev => updater(prev));
    }
  };

  // 撤回上一步
  const undoLast = () => {
    if (categoryHistory.length === 0) {
      addMessage({ role: 'system', content: '没有可撤回的操作。' });
      return;
    }
    const last = categoryHistory[categoryHistory.length - 1];
    if (categorizationMode === 'content') {
      setCategoriesByContent(last);
    } else {
      setCategoriesByType(last);
    }
    setCategoryHistory(prev => prev.slice(0, -1));
    addMessage({ role: 'system', content: '已撤回上一步。' });
  };

  // 折叠 / 展开
  const toggleCollapse = (id: string) => {
    setCollapsedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const collapseAll = () => {
    const activeCats = categorizationMode === 'content' ? categoriesByContent : categoriesByType;
    setCollapsedIds(new Set(activeCats.map((c: any) => c.id)));
  };
  const expandAll = () => setCollapsedIds(new Set());

  // AI 分类处理（保留原行为）
  const handleAIClassify = async () => {
    if (!selectedWorkspace || realFiles.length === 0) return;

    // 进栈一次，以便撤回到 AI 重新分类前
    setCategoryHistory(prev => [...prev, snapshot(categorizationMode === 'content' ? categoriesByContent : categoriesByType)].slice(-MAX_UNDO));

    setIsClassifying(true);
    addMessage({ role: 'ai', content: "正在调用 AI 进行智能分类分析，请稍候..." });

    try {
      const result = await classifyFiles(realFiles, selectedWorkspace, apiKey, baseURL, selectedModel);

      if (result.success && result.data?.categories) {
        const mappedCategories = result.data.categories.map((cat, index) => ({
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

        setCategoriesByContent(mappedCategories);
        addMessage({ role: 'ai', content: `AI 分类完成！共识别出 ${mappedCategories.length} 个分类。请在下方查看分类结果。` });
      } else {
        addMessage({ role: 'ai', content: `AI 分类失败：${result.message || "请检查 API 配置"}` });
      }
    } catch (error) {
      console.error("AI 分类错误:", error);
      addMessage({ role: 'ai', content: "AI 分类过程中出现错误。" });
    } finally {
      setIsClassifying(false);
    }
  };

  // 自动初始化按类型分类
  useEffect(() => {
    if (realFiles.length > 0 && categoriesByType.length === 0) {
      // 生成按类型分类
      const typeMap: Record<string, string[]> = {
        document: [],
        image: [],
        video: [],
        audio: [],
        archive: [],
        code: [],
        other: []
      };

      realFiles.forEach(file => {
        const ext = file.extension.toLowerCase();
        if (['.doc', '.docx', '.pdf', '.txt', '.rtf', '.xls', '.xlsx'].includes(ext)) {
          typeMap.document.push(file.id);
        } else if (['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg'].includes(ext)) {
          typeMap.image.push(file.id);
        } else if (['.mp4', '.avi', '.mkv', '.mov', '.wmv'].includes(ext)) {
          typeMap.video.push(file.id);
        } else if (['.mp3', '.wav', '.flac', '.aac'].includes(ext)) {
          typeMap.audio.push(file.id);
        } else if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) {
          typeMap.archive.push(file.id);
        } else if (['.js', '.ts', '.py', '.java', '.cpp', '.html', '.css', '.json'].includes(ext)) {
          typeMap.code.push(file.id);
        } else {
          typeMap.other.push(file.id);
        }
      });

      const typeCategories = [
        { id: "t_doc", name: "文档资料", description: "包含文档、表格等办公文件", isLowValue: false, fileIds: typeMap.document, subfolders: [], extensions: ['.doc', '.docx', '.pdf', '.txt', '.rtf', '.xls', '.xlsx'] },
        { id: "t_image", name: "图片素材", description: "包含照片、图片等视觉素材", isLowValue: false, fileIds: typeMap.image, subfolders: [], extensions: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg'] },
        { id: "t_video", name: "视频文件", description: "包含视频、录屏等媒体文件", isLowValue: false, fileIds: typeMap.video, subfolders: [], extensions: ['.mp4', '.avi', '.mkv', '.mov', '.wmv'] },
        { id: "t_audio", name: "音频文件", description: "包含音频、音乐等声音文件", isLowValue: false, fileIds: typeMap.audio, subfolders: [], extensions: ['.mp3', '.wav', '.flac', '.aac'] },
        { id: "t_archive", name: "压缩包", description: "包含压缩文件", isLowValue: false, fileIds: typeMap.archive, subfolders: [], extensions: ['.zip', '.rar', '.7z', '.tar', '.gz'] },
        { id: "t_code", name: "代码文件", description: "包含源代码文件", isLowValue: false, fileIds: typeMap.code, subfolders: [], extensions: ['.js', '.ts', '.py', '.java', '.cpp', '.html', '.css', '.json'] },
        { id: "t_cleanup", name: "低价值文件", description: "包含长期未访问的无用文件", isLowValue: true, fileIds: typeMap.other, subfolders: [], extensions: [] }
      ].filter(cat => cat.fileIds.length > 0);

      setCategoriesByType(typeCategories);
    }
  }, [realFiles]);

  // 更新默认选择
  useEffect(() => {
    if (realFiles.length > 0) {
      const activeCats = categorizationMode === 'content' ? categoriesByContent : categoriesByType;
      const defaultSelected = new Set<string>();
      activeCats.forEach(cat => {
        if (!cat.isLowValue) {
          cat.fileIds.forEach(id => defaultSelected.add(id));
          cat.subfolders.forEach(sub => sub.fileIds.forEach(id => defaultSelected.add(id)));
        }
      });
      setSelectedFiles(defaultSelected);
    }
  }, [categorizationMode, categoriesByContent, categoriesByType, realFiles.length]);

  const activeCategories = categorizationMode === 'content' ? categoriesByContent : categoriesByType;

  const handleToggleFile = (id: string) => {
    const newSet = new Set(selectedFiles);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedFiles(newSet);
  };

  const handleSelectAllCategory = (categoryId: string, select: boolean) => {
    const newSet = new Set(selectedFiles);
    const category = activeCategories.find(c => c.id === categoryId);
    if (category) {
      category.fileIds.forEach(id => select ? newSet.add(id) : newSet.delete(id));
      category.subfolders.forEach(sub => sub.fileIds.forEach(id => select ? newSet.add(id) : newSet.delete(id)));
    }
    setSelectedFiles(newSet);
  };

  const handleMoveFile = (fileId: string, srcCatId: string, tgtCatId: string, srcSubId?: string, tgtSubId?: string) => {
    mutateCategories(prev => {
      return prev.map(cat => {
        const newCat = { ...cat, subfolders: cat.subfolders.map((s: any) => ({...s, fileIds: [...s.fileIds]})) };

        if (cat.id === srcCatId) {
          if (srcSubId) {
            const sub = newCat.subfolders.find((s: any) => s.id === srcSubId);
            if (sub) sub.fileIds = sub.fileIds.filter((id: string) => id !== fileId);
          } else {
            newCat.fileIds = newCat.fileIds.filter((id: string) => id !== fileId);
          }
        }

        if (cat.id === tgtCatId) {
          if (tgtSubId) {
            const sub = newCat.subfolders.find((s: any) => s.id === tgtSubId);
            if (sub && !sub.fileIds.includes(fileId)) sub.fileIds.push(fileId);
          } else {
            if (!newCat.fileIds.includes(fileId)) newCat.fileIds.push(fileId);
          }
        }
        return newCat;
      });
    });
  };

  const handleRenameCategory = (id: string, newName: string) => {
    mutateCategories(prev => prev.map(c => c.id === id ? { ...c, name: newName } : c));
  };

  const handleDeleteCategory = (id: string) => {
    mutateCategories(prev => {
      const toDelete = prev.find(c => c.id === id);
      if (!toDelete) return prev;

      const allFiles = [...toDelete.fileIds, ...toDelete.subfolders.flatMap((s: any) => s.fileIds)];

      return prev.map(c => {
        if (c.isLowValue) {
          return { ...c, fileIds: [...new Set([...c.fileIds, ...allFiles])] };
        }
        return c;
      }).filter(c => c.id !== id);
    });
  };

  const handleAddCategory = () => {
    const name = prompt("请输入新分类名称：", "自定义分类");
    if (name) {
      // 询问用户是否要按扩展名筛选
      const extStr = prompt("请输入该分类包含的文件扩展名（用逗号分隔，如：.txt,.pdf），留空则包含所有文件：", "");
      let extensions: string[] = [];
      if (extStr && extStr.trim()) {
        extensions = extStr.split(',').map(e => e.trim().toLowerCase()).filter(e => e);
      }

      const newCategory = {
        id: `cat_${Date.now()}`,
        name,
        description: extensions.length > 0 ? `包含 ${extensions.join(', ')} 类型文件` : "用户自定义分类",
        isLowValue: false,
        fileIds: extensions.length > 0 ? realFiles.filter(f => extensions.some(ext => f.extension.toLowerCase().endsWith(ext))).map(f => f.id) : [],
        subfolders: [],
        extensions: extensions
      };

      mutateCategories(prev => [newCategory, ...prev]);
    }
  };

  const handleAddSubfolder = (catId: string, name: string) => {
    mutateCategories(prev => prev.map(c => {
      if (c.id === catId) {
        return {
          ...c,
          subfolders: [...c.subfolders, { id: `sub_${Date.now()}`, name, fileIds: [] }]
        };
      }
      return c;
    }));
  };

  const handleDeleteSubfolder = (catId: string, subId: string) => {
    mutateCategories(prev => prev.map(c => {
      if (c.id === catId) {
        const sub = c.subfolders.find((s: any) => s.id === subId);
        if (sub) {
          return {
            ...c,
            fileIds: [...c.fileIds, ...sub.fileIds],
            subfolders: c.subfolders.filter((s: any) => s.id !== subId)
          };
        }
      }
      return c;
    }));
  };

  const handleNext = () => {
    setSelectedFileIds([...selectedFiles]);
    setMaxAllowedStep(2);
    navigate('/execute');
  };

  if (realFiles.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-4">
        <BrainCircuit size={48} className="text-slate-300" />
        <h2 className="text-lg font-medium text-slate-700">暂无文件数据</h2>
        <p className="text-[13px]">请先在左侧选择工作空间并扫描目录</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0 gap-3">
        <p className="text-slate-500 text-[12px] min-w-0 truncate">
          共 {realFiles.length} 个文件 · {activeCategories.length} 个分类 · 拖拽调整 / 改名 / 增删，<strong className="text-slate-700">或者直接在左边告诉我</strong>
        </p>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={collapseAll}
            className="bg-white hover:bg-slate-50 text-slate-600 px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors border border-slate-200 text-[12px]"
            title="全部折叠"
          >
            <Minimize2 size={12} /> 折叠
          </button>
          <button
            onClick={expandAll}
            className="bg-white hover:bg-slate-50 text-slate-600 px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors border border-slate-200 text-[12px]"
            title="全部展开"
          >
            <Maximize2 size={12} /> 展开
          </button>
          <button
            onClick={undoLast}
            disabled={categoryHistory.length === 0}
            className="bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 text-slate-600 px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition-colors border border-slate-200 text-[12px]"
            title={`撤回上一步 (${categoryHistory.length})`}
          >
            <Undo2 size={12} /> 撤回{categoryHistory.length > 0 && ` (${categoryHistory.length})`}
          </button>

          <button
            disabled={selectedFiles.size === 0}
            onClick={handleNext}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-500 text-white px-4 py-1.5 rounded-lg font-medium flex items-center gap-1 transition-colors shadow-sm text-[12px]"
          >
            确认执行 ({selectedFiles.size}) <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Kanban Board Layout */}
      <div className="flex-1 min-h-0 overflow-x-auto pb-3 pt-1">
        <div className="flex gap-2.5 h-full px-1 items-start">
          {activeCategories.map(category => (
            <CategoryColumn
              key={category.id}
              category={category}
              files={realFiles}
              selectedFiles={selectedFiles}
              collapsed={collapsedIds.has(category.id)}
              onToggleCollapse={toggleCollapse}
              onToggleFile={handleToggleFile}
              onMoveFile={handleMoveFile}
              onSelectAll={handleSelectAllCategory}
              onRenameCategory={handleRenameCategory}
              onDeleteCategory={handleDeleteCategory}
              onAddSubfolder={handleAddSubfolder}
              onDeleteSubfolder={handleDeleteSubfolder}
            />
          ))}

          {/* Add New Category Button */}
          <div className="flex-shrink-0 w-[40px] flex items-start justify-center pt-1">
            <button
              onClick={handleAddCategory}
              className="w-9 h-9 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50 flex items-center justify-center shadow-sm transition-all"
              title="新建大类"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
