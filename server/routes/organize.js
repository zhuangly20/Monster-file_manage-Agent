import express from 'express';
import { ensureDir, moveFile, isDangerousPath, isSubPath } from '../utils/organizeUtils.js';

const router = express.Router();

/**
 * POST /api/organize/execute
 * 执行整理操作
 */
router.post('/execute', async (req, res) => {
  try {
    const { operations, targetBaseDir } = req.body;

    if (!operations || !Array.isArray(operations)) {
      return res.status(400).json({
        success: false,
        message: '缺少操作列表'
      });
    }

    // 安全检查
    for (const op of operations) {
      const targetPath = op.type === 'create_directory' ? op.path : op.targetPath;
      if (targetPath && isDangerousPath(targetPath)) {
        return res.status(400).json({
          success: false,
          message: `禁止操作：目标路径 ${targetPath} 可能包含系统目录`,
          dangerous: true
        });
      }
      if (targetBaseDir && targetPath && !isSubPath(targetBaseDir, targetPath)) {
        return res.status(400).json({
          success: false,
          message: `禁止操作：目标路径 ${targetPath} 不在工作目录内`,
          dangerous: true
        });
      }
    }

    const results = [];
    let successCount = 0;
    let failCount = 0;
    let renamedCount = 0;

    for (const op of operations) {
      if (op.type === 'create_directory') {
        const success = await ensureDir(op.path);
        results.push({
          type: op.type,
          path: op.path,
          success
        });
        success ? successCount++ : failCount++;
      } else if (op.type === 'move') {
        const result = await moveFile(op.sourcePath, op.targetPath);
        results.push({
          type: op.type,
          source: op.sourcePath,
          target: op.targetPath,
          ...result
        });
        if (result.renamed) renamedCount++;
        result.success ? successCount++ : failCount++;
      }
    }

    res.json({
      success: true,
      summary: {
        total: operations.length,
        success: successCount,
        failed: failCount,
        renamed: renamedCount
      },
      results
    });
  } catch (error) {
    console.error('整理执行错误:', error);
    res.status(500).json({
      success: false,
      message: '整理执行失败',
      error: error.message
    });
  }
});

/**
 * POST /api/organize/preview
 * 预览整理操作（不执行）
 */
router.post('/preview', async (req, res) => {
  try {
    const { classification, targetBaseDir } = req.body;

    // 生成预览操作列表
    const operations = [];

    // 为每个分类生成创建目录和移动文件操作
    for (const category of classification.categories) {
      const categoryPath = `${targetBaseDir}/${category.name}`;

      // 创建分类目录
      operations.push({
        type: 'create_directory',
        path: categoryPath,
        description: `创建分类目录: ${category.name}`
      });

      // 为子文件夹创建子目录
      for (const subfolder of category.subfolders || []) {
        const subfolderPath = `${categoryPath}/${subfolder.name}`;
        operations.push({
          type: 'create_directory',
          path: subfolderPath,
          description: `创建子目录: ${category.name}/${subfolder.name}`
        });

        // 添加移动文件操作
        for (const file of subfolder.files || []) {
          operations.push({
            type: 'move',
            sourcePath: file.path,
            targetPath: `${subfolderPath}/${file.name}`,
            description: `移动: ${file.name} -> ${category.name}/${subfolder.name}`
          });
        }
      }

      // 直接在分类目录下的文件
      for (const file of category.files || []) {
        operations.push({
          type: 'move',
          sourcePath: file.path,
          targetPath: `${categoryPath}/${file.name}`,
          description: `移动: ${file.name} -> ${category.name}`
        });
      }
    }

    res.json({
      success: true,
      operations
    });
  } catch (error) {
    console.error('预览生成错误:', error);
    res.status(500).json({
      success: false,
      message: '预览生成失败',
      error: error.message
    });
  }
});

export default router;
