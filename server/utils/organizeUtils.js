import fs from 'fs/promises';
import path from 'path';

/**
 * 创建目录（如果不存在）
 */
async function ensureDir(dirPath) {
  try {
    await fs.mkdir(dirPath, { recursive: true });
    return true;
  } catch (error) {
    console.error(`创建目录失败: ${dirPath}`, error);
    return false;
  }
}

/**
 * 移动文件
 */
async function moveFile(sourcePath, targetPath) {
  try {
    const sourceStats = await fs.stat(sourcePath);
    if (!sourceStats.isFile()) {
      return { success: false, error: '源路径不是文件' };
    }

    const targetDir = path.dirname(targetPath);
    await ensureDir(targetDir);

    const finalTargetPath = await getAvailableTargetPath(targetPath);
    let renamed = false;

    try {
      await fs.rename(sourcePath, finalTargetPath);
    } catch (error) {
      if (error.code !== 'EXDEV') {
        throw error;
      }
      await fs.copyFile(sourcePath, finalTargetPath);
      await fs.unlink(sourcePath);
    }

    renamed = path.normalize(finalTargetPath) !== path.normalize(targetPath);

    return {
      success: true,
      finalTargetPath,
      renamed,
      message: renamed ? '目标存在，已自动重命名避免覆盖' : undefined
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function getAvailableTargetPath(targetPath) {
  try {
    await fs.access(targetPath);
  } catch {
    return targetPath;
  }

  const parsed = path.parse(targetPath);
  for (let index = 1; index < 1000; index++) {
    const candidate = path.join(parsed.dir, `${parsed.name} (${index})${parsed.ext}`);
    try {
      await fs.access(candidate);
    } catch {
      return candidate;
    }
  }

  throw new Error('无法生成不冲突的目标文件名');
}

function isSubPath(basePath, targetPath) {
  if (!basePath || !targetPath) return false;
  const relative = path.relative(path.resolve(basePath), path.resolve(targetPath));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/**
 * 获取不安全的目标路径（防止覆盖系统目录）
 */
function isDangerousPath(targetPath) {
  const dangerousPaths = [
    'C:\\Windows',
    'C:\\Program Files',
    'C:\\Program Files (x86)',
    'C:\\System32',
    'C:\\ProgramData\\Microsoft'
  ];

  const normalizedPath = path.normalize(targetPath).toLowerCase();

  for (const dangerous of dangerousPaths) {
    if (normalizedPath.startsWith(dangerous.toLowerCase())) {
      return true;
    }
  }

  return false;
}

export { ensureDir, moveFile, isDangerousPath, isSubPath };
