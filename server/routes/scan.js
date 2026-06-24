import express from 'express';
import { scanDirectory, getFileCategory, openDirectoryDialog, readFileContent, readMultipleFilesContent } from '../utils/fileUtils.js';

const router = express.Router();
router.post('/dialog', async (req, res) => {
  try {
    const selectedPath = await openDirectoryDialog();

    if (!selectedPath) {
      return res.json({
        success: false,
        message: 'cancelled'
      });
    }

    res.json({
      success: true,
      path: selectedPath
    });
  } catch (error) {
    console.error('目录选择错误:', error);
    res.status(500).json({
      success: false,
      message: '目录选择失败',
      error: error.message
    });
  }
});

/**
 * POST /api/scan
 * 扫描指定目录
 */
router.post('/', async (req, res) => {
  try {
    const { directoryPath } = req.body;

    if (!directoryPath) {
      return res.status(400).json({
        success: false,
        message: '缺少目录路径参数'
      });
    }

    const result = await scanDirectory(directoryPath);

    if (!result) {
      return res.status(400).json({
        success: false,
        message: '目录扫描失败'
      });
    }

    // 统计信息
    const stats = {
      totalFiles: 0,
      totalDirectories: 0,
      totalSize: 0,
      categories: {}
    };

    function countItems(node) {
      if (node.type === 'file') {
        stats.totalFiles++;
        stats.totalSize += node.stats?.size || 0;
        const category = getFileCategory(node.extension);
        stats.categories[category] = (stats.categories[category] || 0) + 1;
      } else if (node.type === 'directory' && node.children) {
        stats.totalDirectories++;
        node.children.forEach(countItems);
      }
    }

    countItems(result);

    res.json({
      success: true,
      data: result,
      stats: {
        ...stats,
        totalSizeFormatted: formatBytes(stats.totalSize)
      }
    });
  } catch (error) {
    console.error('扫描错误:', error);
    res.status(500).json({
      success: false,
      message: '目录扫描失败',
      error: error.message
    });
  }
});

/**
 * 格式化文件大小
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * POST /api/scan/read-file
 * 读取文件内容
 */
router.post('/read-file', async (req, res) => {
  try {
    const { filePath, maxChars = 150 } = req.body;

    if (!filePath) {
      return res.status(400).json({
        success: false,
        message: '缺少文件路径参数'
      });
    }

    const result = await readFileContent(filePath, maxChars);

    res.json({
      success: result.success,
      data: result.success ? { content: result.content } : null,
      message: result.success ? undefined : result.error
    });
  } catch (error) {
    console.error('读取文件错误:', error);
    res.status(500).json({
      success: false,
      message: '读取文件失败',
      error: error.message
    });
  }
});

/**
 * POST /api/scan/read-files
 * 批量读取文件内容
 */
router.post('/read-files', async (req, res) => {
  try {
    const { files, maxCharsPerFile = 150 } = req.body;

    if (!files || !Array.isArray(files)) {
      return res.status(400).json({
        success: false,
        message: '缺少文件路径列表参数'
      });
    }

    const results = await readMultipleFilesContent(files, maxCharsPerFile);

    res.json({
      success: true,
      data: { files: results }
    });
  } catch (error) {
    console.error('批量读取文件错误:', error);
    res.status(500).json({
      success: false,
      message: '批量读取文件失败',
      error: error.message
    });
  }
});

export default router;
