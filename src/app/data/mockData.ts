export const MOCK_FILES = [
  { 
    id: 'f1', 
    name: '2025年Q3财务报表_最终版.xlsx', 
    type: 'spreadsheet', 
    size: '2.4 MB', 
    lastAccessed: '昨天', 
    frequency: '高频访问',
    context: '位于桌面/待办目录',
    scenario: '工作文档', 
    priority: '高 (建议归档至工作区)',
    status: 'active' 
  },
  { 
    id: 'f2', 
    name: 'IMG_9021.JPG', 
    type: 'image', 
    size: '4.1 MB', 
    lastAccessed: '2023-01-05', 
    frequency: '长期未访问',
    context: '位于下载/微信图片目录',
    scenario: '临时生活照片', 
    priority: '低 (建议复核/清理)',
    status: 'stale' 
  },
  { 
    id: 'f3', 
    name: 'IMG_9021_副本.JPG', 
    type: 'image', 
    size: '4.1 MB', 
    lastAccessed: '2023-01-05', 
    frequency: '长期未访问',
    context: '与原图同级目录',
    scenario: '冗余备份', 
    priority: '极低 (内容完全重复)',
    status: 'stale' 
  },
  { 
    id: 'f4', 
    name: '产品一期_竞品分析.docx', 
    type: 'document', 
    size: '1.2 MB', 
    lastAccessed: '本周', 
    frequency: '中频访问',
    context: '包含明确的项目关键词',
    scenario: '工作文档', 
    priority: '中 (建议归入对应项目)',
    status: 'active' 
  },
  { 
    id: 'f5', 
    name: 'node_modules_backup.zip', 
    type: 'archive', 
    size: '245 MB', 
    lastAccessed: '2年前', 
    frequency: '零访问',
    context: '位于废弃代码目录下',
    scenario: '开发临时归档', 
    priority: '低 (高空间占用，建议清理)',
    status: 'archived' 
  },
  { 
    id: 'f6', 
    name: '周会录屏_20251110.mp4', 
    type: 'video', 
    size: '150 MB', 
    lastAccessed: '2周前', 
    frequency: '低频访问',
    context: '包含时间戳特征',
    scenario: '会议记录', 
    priority: '中 (建议移至视频存档)',
    status: 'active' 
  },
  { 
    id: 'f7', 
    name: '未命名文档.txt', 
    type: 'text', 
    size: '12 KB', 
    lastAccessed: '半年以上', 
    frequency: '零访问',
    context: '桌面散落文件',
    scenario: '临时随笔', 
    priority: '低 (缺乏明确语义)',
    status: 'review' 
  },
  { 
    id: 'f8', 
    name: '报销凭证_打车.pdf', 
    type: 'pdf', 
    size: '450 KB', 
    lastAccessed: '上个月', 
    frequency: '低频访问',
    context: '位于下载目录',
    scenario: '工作文档/财务', 
    priority: '中 (可与财务报表归属同类)',
    status: 'active' 
  }
];

export const MOCK_ACTIONS = [
  { id: 'a1', fileId: 'f1', targetFolder: '工作目录/财务管理', reason: '基于文件内容和标题判定为财务重要文档', type: 'move' },
  { id: 'a2', fileId: 'f8', targetFolder: '工作目录/财务管理', reason: '与财务报表具有高度上下文相关性', type: 'move' },
  { id: 'a3', fileId: 'f4', targetFolder: '工作目录/产品项目', reason: '识别到具体的项目前缀', type: 'move' },
  { id: 'a6', fileId: 'f6', targetFolder: '工作目录/会议录屏', reason: '视音频大文件，具有日期特征', type: 'move' },
];

export const MOCK_LOW_VALUE_FILES = [
  { id: 'f2', fileId: 'f2', reason: '长期未访问，且疑似生活琐碎照片' },
  { id: 'f3', fileId: 'f3', reason: '完全一致的副本冗余文件' },
  { id: 'f5', fileId: 'f5', reason: '历史开发依赖包，占用大量空间' },
  { id: 'f7', fileId: 'f7', reason: '缺乏具体语义且长期废置的临时文件' },
];

export const MOCK_SEMANTIC_GROUPS = [
  {
    groupName: '财务与报销记录',
    description: '分散在桌面的报表与下载目录的凭证，用途同属于财务工作。',
    files: ['f1', 'f8']
  },
  {
    groupName: '项目资料',
    description: '工作相关的文档与会议记录。',
    files: ['f4', 'f6']
  }
];