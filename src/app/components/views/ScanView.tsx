import { useState, useEffect } from "react";
import { Folder, HardDrive, FileText, Image as ImageIcon, Archive, Film, Music, Code, File, RefreshCw, Home, Download, FileCode, Image, Video, Music2, FolderOpen, Monitor } from "lucide-react";
import { useAppContext } from "../../context/AppContext";
import { scanDirectory, ScanResult, selectDirectory } from "../../services/apiService";

// 文件分类标签映射
const categoryLabels: Record<string, string> = {
  image: "图片",
  video: "视频",
  audio: "音乐",
  document: "文档",
  spreadsheet: "表格",
  presentation: "演示文稿",
  code: "代码",
  archive: "压缩包",
  executable: "可执行文件",
  other: "其他"
};

// 文件分类图标映射
const categoryIcons: Record<string, React.ReactNode> = {
  image: <ImageIcon size={16} />,
  video: <Film size={16} />,
  audio: <Music size={16} />,
  document: <FileText size={16} />,
  spreadsheet: <FileCode size={16} />,
  presentation: <FileCode size={16} />,
  code: <Code size={16} />,
  archive: <Archive size={16} />,
  executable: <File size={16} />,
  other: <File size={16} />
};

// 文件分类颜色映射
const categoryColors: Record<string, string> = {
  image: "bg-blue-500",
  video: "bg-purple-500",
  audio: "bg-pink-500",
  document: "bg-emerald-500",
  spreadsheet: "bg-amber-500",
  presentation: "bg-orange-500",
  code: "bg-cyan-500",
  archive: "bg-yellow-500",
  executable: "bg-red-500",
  other: "bg-slate-400"
};

interface QuickPath {
  name: string;
  key: string;
  icon: React.ReactNode;
  path: string;
}

export function ScanView() {
  const { selectedWorkspace, setSelectedWorkspace } = useAppContext();
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [quickPaths, setQuickPaths] = useState<QuickPath[]>([]);

  // 加载用户目录
  useEffect(() => {
    const loadQuickPaths = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/settings/user-paths');
        const data = await response.json();
        if (data.success && data.paths) {
          const pathMap: QuickPath[] = [
            { name: '桌面', key: 'desktop', icon: <Monitor size={16} />, path: data.paths.desktop || '' },
            { name: '下载', key: 'downloads', icon: <Download size={16} />, path: data.paths.downloads || '' },
            { name: '文档', key: 'documents', icon: <FileCode size={16} />, path: data.paths.documents || '' },
            { name: '图片', key: 'pictures', icon: <Image size={16} />, path: data.paths.pictures || '' },
            { name: '视频', key: 'videos', icon: <Video size={16} />, path: data.paths.videos || '' },
            { name: '音乐', key: 'music', icon: <Music2 size={16} />, path: data.paths.music || '' },
          ];
          setQuickPaths(pathMap);
        }
      } catch (error) {
        console.error('获取用户目录失败:', error);
      }
    };
    loadQuickPaths();
  }, []);

  useEffect(() => {
    if (selectedWorkspace) {
      handleScan(selectedWorkspace);
    }
  }, [selectedWorkspace]);

  const handleSelectDirectory = (path: string) => {
    setSelectedWorkspace(path);
  };

  const handleScan = async (path: string) => {
    setIsScanning(true);
    const result = await scanDirectory(path);
    setScanResult(result);
    setIsScanning(false);
  };

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  if (!selectedWorkspace) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-slate-500">
        <Folder size={48} className="text-slate-300 mb-4" />
        <h2 className="text-lg font-medium text-slate-700 mb-1">未选择工作空间</h2>
        <p className="text-[13px] mb-4">请选择一个文件夹开始扫描</p>

        {/* 常用目录快捷按钮 */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {quickPaths.map((item) => (
            <button
              key={item.key}
              onClick={() => handleSelectDirectory(item.path)}
              disabled={!item.path}
              className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {item.icon}
              <span className="text-slate-700">{item.name}</span>
            </button>
          ))}
        </div>

        <button
          onClick={async () => {
            try {
              const response = await fetch('http://localhost:3001/api/scan/dialog', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
              });
              const data = await response.json();
              if (data.success && data.path) {
                handleSelectDirectory(data.path);
              } else if (data.message !== 'cancelled') {
                alert(data.message || '无法获取目录路径');
              }
            } catch (err) {
              alert('无法连接后端服务');
            }
          }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium"
        >
          <FolderOpen size={16} />
          浏览其他目录
        </button>
      </div>
    );
  }

  const stats = scanResult?.stats;
  const totalSize = stats?.totalSizeFormatted || "扫描中...";
  const totalFiles = stats?.totalFiles?.toLocaleString() || "...";
  const totalDirs = stats?.totalDirectories?.toLocaleString() || "...";

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-lg font-medium text-slate-800">工作区概况</h2>
          <p className="text-slate-500 text-[13px] truncate max-w-md" title={selectedWorkspace}>
            当前目录: {selectedWorkspace}
          </p>
        </div>
        <button
          onClick={() => handleScan(selectedWorkspace)}
          disabled={isScanning}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition-colors text-sm"
        >
          <RefreshCw size={14} className={isScanning ? "animate-spin" : ""} />
          {isScanning ? "扫描中..." : "重新扫描"}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
            <HardDrive size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-[12px] font-medium">总占用空间</p>
            <p className="text-2xl font-semibold text-slate-800">{isScanning ? "..." : totalSize}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <FileText size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-[12px] font-medium">文件总数</p>
            <p className="text-2xl font-semibold text-slate-800">{isScanning ? "..." : totalFiles}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center">
            <Folder size={24} />
          </div>
          <div>
            <p className="text-slate-500 text-[12px] font-medium">文件夹数</p>
            <p className="text-2xl font-semibold text-slate-800">{isScanning ? "..." : totalDirs}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
          <h3 className="font-medium text-slate-800">主要文件类型分布</h3>
        </div>
        <div className="p-5">
          {isScanning ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <RefreshCw size={20} className="animate-spin mr-2" />
              正在扫描目录...
            </div>
          ) : stats?.categories && Object.keys(stats.categories).length > 0 ? (
            <div className="space-y-4">
              {Object.entries(stats.categories)
                .sort(([, a], [, b]) => b - a)
                .map(([category, count]) => {
                  const total = Object.values(stats.categories).reduce((sum, c) => sum + c, 0);
                  const percent = Math.round((count / total) * 100);
                  const label = categoryLabels[category] || category;
                  const size = Math.round((stats.totalSize * count / total));

                  return (
                    <div key={category}>
                      <div className="flex justify-between items-center mb-1.5">
                        <div className="flex items-center gap-2 text-[13px] text-slate-700">
                          <span className="text-slate-400">{categoryIcons[category] || <File size={16} />}</span>
                          {label}
                        </div>
                        <span className="text-[12px] font-medium text-slate-600">
                          {count} 个 ({percent}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${categoryColors[category] || "bg-slate-400"}`}
                          style={{ width: `${percent}%` }}
                        ></div>
                      </div>
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-400">
              暂无文件数据
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
