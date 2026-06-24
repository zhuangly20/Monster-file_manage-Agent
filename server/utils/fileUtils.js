import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * 递归扫描目录
 */
async function scanDirectory(dirPath, depth = 0, maxDepth = 10) {
  if (depth > maxDepth) return null;

  const result = {
    name: path.basename(dirPath) || dirPath,
    path: dirPath,
    type: 'directory',
    children: [],
    stats: null
  };

  try {
    const stats = await fs.stat(dirPath);
    result.stats = {
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
      accessed: stats.atime
    };

    if (stats.isDirectory()) {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        // 跳过系统文件夹
        if (entry.name.startsWith('.') ||
            ['node_modules', '$RECYCLE.BIN', 'System Volume Information', 'AppData'].includes(entry.name)) {
          continue;
        }

        if (entry.isDirectory()) {
          const subDir = await scanDirectory(fullPath, depth + 1, maxDepth);
          if (subDir) result.children.push(subDir);
        } else if (entry.isFile()) {
          const fileStats = await fs.stat(fullPath);
          result.children.push({
            name: entry.name,
            path: fullPath,
            type: 'file',
            extension: path.extname(entry.name).toLowerCase(),
            stats: {
              size: fileStats.size,
              created: fileStats.birthtime,
              modified: fileStats.mtime,
              accessed: fileStats.atime
            }
          });
        }
      }
    }
  } catch (error) {
    console.error(`扫描目录失败: ${dirPath}`, error.message);
  }

  return result;
}

/**
 * 获取文件类型分类
 */
function getFileCategory(extension) {
  const categories = {
    image: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tiff'],
    video: ['.mp4', '.avi', '.mkv', '.mov', '.wmv', '.flv', '.webm', '.m4v'],
    audio: ['.mp3', '.wav', '.flac', '.aac', '.ogg', '.wma', '.m4a'],
    document: ['.doc', '.docx', '.pdf', '.txt', '.rtf', '.odt'],
    spreadsheet: ['.xls', '.xlsx', '.csv', '.ods'],
    presentation: ['.ppt', '.pptx', '.odp', '.key'],
    code: ['.js', '.ts', '.py', '.java', '.cpp', '.c', '.h', '.css', '.html', '.json', '.xml', '.md', '.jsx', '.tsx'],
    archive: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2'],
    executable: ['.exe', '.msi', '.bat', '.cmd', '.ps1', '.sh']
  };

  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(extension)) {
      return category;
    }
  }
  return 'other';
}

/**
 * 打开 Windows 目录选择对话框
 */
async function openDirectoryDialog() {
  const osTmpdir = os.tmpdir();
  const tempFile = path.join(osTmpdir, `folder_dialog_${Date.now()}.txt`);
  const scriptFile = path.join(osTmpdir, `folder_dialog_${Date.now()}.ps1`);
  const escapedResultPath = tempFile.replace(/'/g, "''");

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class NativeMethods {
  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@

$resultFile = '${escapedResultPath}'
$owner = New-Object System.Windows.Forms.Form
$owner.StartPosition = 'CenterScreen'
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.ShowInTaskbar = $false
$owner.TopMost = $true
$owner.Opacity = 0

$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = '请选择工作目录'
$dialog.ShowNewFolderButton = $true
if ($dialog.PSObject.Properties.Name -contains 'UseDescriptionForTitle') {
  $dialog.UseDescriptionForTitle = $true
}

try {
  $owner.Show()
  $owner.Activate()
  $owner.BringToFront()
  [NativeMethods]::SetForegroundWindow($owner.Handle) | Out-Null

  if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) {
    [System.IO.File]::WriteAllText($resultFile, $dialog.SelectedPath, [System.Text.Encoding]::UTF8)
  }
}
finally {
  $dialog.Dispose()
  $owner.Close()
  $owner.Dispose()
}
`;

  // Windows PowerShell 5.1 需要 BOM 才能稳定识别脚本中的中文。
  await fs.writeFile(scriptFile, `\ufeff${psScript}`, 'utf8');

  try {
    console.log('Opening folder dialog with PowerShell...');
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', scriptFile],
      { timeout: 120000, windowsHide: false }
    );

    let selectedPath;
    try {
      const content = await fs.readFile(tempFile, 'utf8');
      selectedPath = content.replace(/^\uFEFF/, '').trim();
    } catch {
      selectedPath = null;
    }

    if (selectedPath && selectedPath.length > 0) {
      console.log('Selected path:', selectedPath);
      return selectedPath;
    }
    return null;
  } catch (error) {
    console.error('Directory selection failed:', error.message);
    return null;
  } finally {
    try {
      await fs.unlink(tempFile);
    } catch { /* ignore */ }
    try {
      await fs.unlink(scriptFile);
    } catch { /* ignore */ }
  }
}

function isPdfPasswordError(error) {
  const message = error?.message || '';
  return error?.name === 'PasswordException' ||
    message.includes('No password') ||
    message.includes('Incorrect Password');
}

/**
 * 读取文件内容（支持文本、PDF、DOCX、XLSX）
 */
async function readFileContent(filePath, maxChars = 150) {
  const ext = path.extname(filePath).toLowerCase();
  
  try {
    if (['.txt', '.md', '.json', '.js', '.ts', '.html', '.css', '.xml', '.csv'].includes(ext)) {
      // 纯文本文件
      const content = await fs.readFile(filePath, 'utf8');
      return content.substring(0, maxChars);
    } else if (ext === '.pdf') {
      // PDF 文件
      try {
        const { PDFParse } = await import('pdf-parse');
        const dataBuffer = await fs.readFile(filePath);
        const parser = new PDFParse({ data: dataBuffer });
        try {
          const pdfData = await parser.getText({ first: 1, pageJoiner: '' }); // 只解析第一页
          return pdfData.text.substring(0, maxChars);
        } finally {
          await parser.destroy();
        }
      } catch (e) {
        if (isPdfPasswordError(e)) {
          return `[PDF文件] ${path.basename(filePath)} - 文件受密码保护，无法解析内容`;
        }
        console.error('PDF 解析失败:', e.message);
        return `[PDF文件] ${path.basename(filePath)} - 无法解析内容，请手动打开查看`;
      }
    } else if (['.docx'].includes(ext)) {
      // DOCX 文件
      try {
        const mammoth = await import('mammoth');
        const result = await mammoth.extractRawText({ path: filePath });
        return result.value.substring(0, maxChars);
      } catch (e) {
        console.error('DOCX 解析失败:', e.message);
        return `[Word文档] ${path.basename(filePath)} - 无法解析内容，请手动打开查看`;
      }
    } else if (['.xlsx', '.xls'].includes(ext)) {
      // Excel 文件：读取前几个工作表的前几行，避免把大表格全部送入模型。
      try {
        const xlsxModule = await import('xlsx');
        const xlsx = xlsxModule.default ?? xlsxModule;
        const workbook = xlsx.readFile(filePath, { cellDates: true });
        const rows = [];
        for (const sheetName of workbook.SheetNames.slice(0, 3)) {
          const sheet = workbook.Sheets[sheetName];
          const data = xlsx.utils.sheet_to_json(sheet, { header: 1, blankrows: false }).slice(0, 12);
          rows.push(`工作表 ${sheetName}: ${data.map(row => row.join(' | ')).join(' / ')}`);
        }
        return rows.join('\n').substring(0, maxChars);
      } catch (e) {
        console.error('Excel 解析失败:', e.message);
        return `[Excel表格] ${path.basename(filePath)} - 无法解析内容，请手动打开查看`;
      }
    } else {
      return `[${ext.slice(1).toUpperCase()}文件] ${path.basename(filePath)} - 该类型文件不支持内容预览`;
    }
  } catch (error) {
    console.error('读取文件失败:', error.message);
    return `读取文件失败: ${error.message}`;
  }
}

/**
 * 读取多个文件的内容
 */
async function readMultipleFilesContent(files, maxCharsPerFile = 150) {
  const results = [];
  for (const file of files) {
    const content = await readFileContent(file.path, maxCharsPerFile);
    results.push({
      id: file.id,
      name: file.name,
      path: file.path,
      content: content
    });
  }
  return results;
}

export { scanDirectory, getFileCategory, openDirectoryDialog, readFileContent, readMultipleFilesContent };
