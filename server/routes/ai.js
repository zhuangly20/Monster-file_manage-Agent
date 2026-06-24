import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';
import { getFileCategory, readMultipleFilesContent } from '../utils/fileUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const router = express.Router();

/**
 * POST /api/ai/classify
 * 使用 AI 进行文件智能分类
 */
router.post('/classify', async (req, res) => {
  const { files, baseDir, apiKey, baseURL, model, customCategories, userRequest, classificationType, userPreferences } = req.body;
  try {
    const useApiKey = apiKey || process.env.OPENAI_API_KEY;
    const useBaseURL = baseURL || process.env.OPENAI_BASE_URL;
    const useModel = model || process.env.OPENAI_MODEL || 'gpt-4o';

    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: '文件列表为空'
      });
    }

    const fileContexts = await buildFileContexts(files, baseDir);

    if (!useApiKey) {
      return res.json({
        success: true,
        data: buildFallbackClassification(fileContexts, classificationType, customCategories, '未配置 API Key，已使用本地规则生成基础整理建议。')
      });
    }

    const config = { apiKey: useApiKey };
    if (useBaseURL) {
      config.baseURL = useBaseURL;
    }

    const openai = new OpenAI(config);

    console.log('正在调用 AI 进行文件分类分析...');
    console.log(`文件数量: ${files.length}, 模型: ${useModel}, 分类类型: ${classificationType || 'auto'}`);
    if (customCategories) {
      console.log(`用户指定分类: ${customCategories}`);
    }

    // 获取文件 ID 映射（用于分类结果的 fileIds）
    const fileIdMap = new Map(fileContexts.map((f) => [f.id, f]));
    const allFileIds = fileContexts.map((f) => f.id);

    // 构建系统提示词 - 根据分类类型选择不同的策略
    let systemPrompt = '';

    if (classificationType === 'type') {
      // 按文件类型分类 - 不标记低价值，所有文件按类型分组
      systemPrompt = `You are a professional file organization assistant.
You must categorize files based on their FILE EXTENSION/TYPE.

CRITICAL RULES:
1. Group files by their file extension/type (e.g., .txt, .docx, .pdf, images, videos, etc.)
2. EVERY file MUST be assigned to exactly one category (no low-value marking for type classification)
3. Each file should appear in exactly one category's fileIds array
4. Use clear category names based on file types:
   - "TXT文本" for .txt files
   - "Word文档" for .doc/.docx files
   - "PDF文档" for .pdf files
   - "Excel表格" for .xls/.xlsx files
   - "Markdown" for .md files
   - "图片素材" for image files (.jpg, .png, .gif, .webp, etc.)
   - "视频文件" for video files (.mp4, .avi, .mov, etc.)
   - "音频文件" for audio files (.mp3, .wav, etc.)
   - "压缩包" for archive files (.zip, .rar, .7z, etc.)
   - "代码文件" for code files (.js, .py, .html, .css, etc.)
5. Keep descriptions SHORT - maximum 15 Chinese characters
6. Do NOT mark any file as low-value in type classification mode`;

      if (customCategories && customCategories.length > 0) {
        systemPrompt += `\n7. Prioritize these user-requested types: "${customCategories.join('", "')}"`;
      }
    } else {
      // 按内容分类 - 低价值文件统一放到单独分类
      systemPrompt = `You are a professional file organization assistant.
You must categorize files based on their CONTENT, PURPOSE, path context, timestamps, and low-value signals.

CRITICAL RULES:
1. Analyze files by their name, parent folder, content summary, modified/accessed time, and inferred purpose
2. Generate category names based on the actual content/themes of the files
3. EVERY file MUST be assigned to exactly one category
4. Each file should appear in exactly one category's fileIds array
5. Keep descriptions SHORT - maximum 15 Chinese characters
6. Identify low-value files (long unused, temporary, default named, empty, tiny, backups/logs/cache) and put them in the "低价值文件" category
7. For each low-value file, provide a brief reason in lowValueReason
8. Examples of good categories (keep names short):
   - "学术论文" (academic papers - includes neuroscience/medical/CS papers)
   - "学业资料" (academic materials)
   - "项目代码" (project code)
   - "旅行照片" (travel photos)
   - "财务账单" (financial records)
   - "学习教程" (tutorials)
9. ACADEMIC PAPERS: filenames like "Author and Author - YYYY - Title", or containing words like "fMRI / EEG / cortex / neuro / cingulo / hippocamp / arxiv / biorxiv / journal / doi / cited" are ACADEMIC PAPERS, NOT lifestyle/photo files. Do not confuse "imaging / imagery" in neuroscience contexts with "image/photo".
10. Only categorize files as "生活影像 / 旅行照片" when the path or content explicitly mentions travel, vacation, family, pets, scenery, or contains image/video EXTENSIONS (.jpg/.png/.mp4 etc).`;

      if (customCategories && customCategories.length > 0) {
        systemPrompt += `\n11. Use these user-requested category themes as reference: "${customCategories.join('", "')}".
   Create category names similar to these themes.`;
      }
    }

    systemPrompt += `

Output format (MUST be valid JSON):
{
  "categories": [
    {
      "name": "Category name (max 10 chars)",
      "description": "Brief description (max 15 chars)",
      "isLowValue": false,
      "files": [{"id": "file_0", "name": "filename.ext", "path": "/full/path", "lowValueReason": "optional reason for low-value files"}]
    }
  ],
  "summary": "Brief summary"
}`;

    const prompt = buildClassificationPrompt(fileContexts, baseDir, customCategories, userRequest, classificationType, userPreferences);

    // 分批策略：单批 80 个文件，避免提示词过长导致截断或超时。
    // 主路径仍走单次调用（≤80），>80 文件时调用 classifyInBatches 合并结果。
    const BATCH_SIZE = 80;
    let classification;

    if (fileContexts.length > BATCH_SIZE) {
      console.log(`文件数 ${fileContexts.length} 超过单批上限 ${BATCH_SIZE}，启用分批分类。`);
      classification = await classifyInBatches({
        openai,
        useModel,
        systemPrompt,
        fileContexts,
        baseDir,
        customCategories,
        userRequest,
        classificationType,
        userPreferences,
        batchSize: BATCH_SIZE,
        fileIdMap,
        allFileIds
      });
    } else {
      const response = await openai.chat.completions.create({
        model: useModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' }
      });

      const content = response.choices[0].message.content;

      try {
        // 清理 markdown 代码块
        let jsonContent = content;
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
          jsonContent = jsonMatch[1];
        }

        classification = JSON.parse(jsonContent.trim());
      } catch (parseError) {
        console.error('AI 返回格式错误:', parseError);
        console.error('Raw content:', content);
        return res.status(500).json({
          success: false,
          message: 'AI 返回格式解析失败'
        });
      }
    }

    // 统一规整 classification（无论单批还是分批合并的结果）
    if (classification && classification.categories) {
      const classifiedIds = new Set();
      const lowValueReasons = new Map(fileContexts.map(file => [file.id, file.lowValueReasons.join('；')]));

      classification.categories = classification.categories.map((cat) => {
        const fileIds = cat.files?.map((f) => f.id) || cat.fileIds || [];
        fileIds.forEach(id => classifiedIds.add(id));

        const fullFiles = fileIds.map((id) => {
          const fileData = fileIdMap.get(id);
          const reason = lowValueReasons.get(id);
          if (fileData) {
            return {
              id: id,
              name: fileData.name,
              path: fileData.path,
              lowValueReason: cat.isLowValue && reason ? reason : undefined,
              reasons: fileData.decisionHints
            };
          }
          return { id: id, name: id.split(/[/\\]/).pop() || id, path: id };
        });

        return {
          name: cat.name,
          description: cat.description || '',
          isLowValue: cat.isLowValue || false,
          files: fullFiles,
          fileIds: fileIds,
          subfolders: cat.subfolders?.map((sub, subIndex) => ({
            id: `sub_${subIndex}`,
            name: sub.name || sub,
            description: sub.description || '',
            fileIds: sub.fileIds || []
          })) || []
        };
      });

      const uncategorizedIds = allFileIds.filter(id => !classifiedIds.has(id));
      if (uncategorizedIds.length > 0) {
        const uncategorizedFiles = uncategorizedIds.map(id => {
          const fileData = fileIdMap.get(id);
          return {
            id: id,
            name: fileData?.name || id,
            path: fileData?.path || id
          };
        });

        classification.categories.push({
          name: '待整理',
          description: `${uncategorizedIds.length}个待手动整理`,
          isLowValue: false,
          files: uncategorizedFiles,
          fileIds: uncategorizedIds,
          subfolders: []
        });
      }

      const hasLowValueCategory = classification.categories.some(cat => cat.isLowValue);
      if (!hasLowValueCategory) {
        classification.categories.push({
          name: '低价值文件',
          description: '长期未使用或建议清理的文件',
          isLowValue: true,
          files: [],
          fileIds: [],
          subfolders: []
        });
      }
    }

    res.json({
      success: true,
      data: classification
    });
  } catch (error) {
    console.error('AI 分类错误:', error);

    // 兜底前防御：files 可能为 undefined / 空
    if (!files || files.length === 0) {
      return res.status(500).json({
        success: false,
        message: `AI 分类失败：${error.message || '未知错误'}`
      });
    }

    // 把原始 AI 错误信息抽出来，方便前端展示真实原因
    const aiErrorMsg = error?.error?.message || error?.message || '未知错误';

    if (error.status === 401) {
      const fallback = buildFallbackClassification(await buildFileContexts(files, baseDir), classificationType, customCategories, 'API Key 无效或已过期，已使用本地规则生成基础整理建议。');
      fallback._fallback = true;
      fallback._fallbackReason = 'API Key 无效或已过期';
      fallback._aiError = aiErrorMsg;
      return res.json({ success: true, data: fallback });
    }

    const fallback = buildFallbackClassification(await buildFileContexts(files, baseDir), classificationType, customCategories, `AI 分类失败，已使用本地规则兜底：${aiErrorMsg}`);
    fallback._fallback = true;
    fallback._fallbackReason = aiErrorMsg;
    fallback._aiError = aiErrorMsg;
    res.json({ success: true, data: fallback });
  }
});

async function buildFileContexts(files, baseDir) {
  const lowValueReasons = analyzeLowValueFiles(files);
  const contentResults = await readMultipleFilesContent(
    files.map((file, index) => ({ ...file, id: file.id || `file_${index}` })),
    500
  );
  const contentMap = new Map(contentResults.map(item => [item.path, item.content]));

  return files.map((file, index) => {
    const id = file.id || `file_${index}`;
    const extension = path.extname(file.name || file.path || '').toLowerCase();
    const stats = file.stats || {};
    const parentDir = file.path ? path.basename(path.dirname(file.path)) : '';
    const relativeDir = baseDir && file.path ? path.relative(baseDir, path.dirname(file.path)) : parentDir;
    const lowValueText = lowValueReasons.get(id) || '';
    const decisionHints = [];
    if (contentMap.get(file.path)) decisionHints.push('已读取内容摘要');
    if (relativeDir && relativeDir !== '.') decisionHints.push(`目录上下文: ${relativeDir}`);
    if (lowValueText) decisionHints.push(`低价值线索: ${lowValueText}`);

    return {
      ...file,
      id,
      extension,
      category: getFileCategory(extension),
      parentDir,
      relativeDir: relativeDir || '.',
      contentPreview: contentMap.get(file.path) || '',
      lowValueReasons: lowValueText ? lowValueText.replace(/。$/, '').split('；').filter(Boolean) : [],
      decisionHints,
      stats
    };
  });
}

/**
 * 分批调用 AI 分类并合并同名分类。
 * 每批失败时不影响其它批，最终未分类的文件由外层统一兜底到"待整理"。
 */
async function classifyInBatches({
  openai,
  useModel,
  systemPrompt,
  fileContexts,
  baseDir,
  customCategories,
  userRequest,
  classificationType,
  userPreferences,
  batchSize
}) {
  const batches = [];
  for (let i = 0; i < fileContexts.length; i += batchSize) {
    batches.push(fileContexts.slice(i, i + batchSize));
  }

  const CONCURRENCY = 3;
  const batchResults = [];
  for (let i = 0; i < batches.length; i += CONCURRENCY) {
    const slice = batches.slice(i, i + CONCURRENCY);
    const settled = await Promise.allSettled(slice.map((batch, idx) => {
      const batchIndex = i + idx;
      console.log(`分批 ${batchIndex + 1}/${batches.length}: ${batch.length} 个文件`);
      const prompt = buildClassificationPrompt(batch, baseDir, customCategories, userRequest, classificationType, userPreferences);
      return openai.chat.completions.create({
        model: useModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' }
      });
    }));

    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        batchResults.push({ index: i + idx, response: result.value });
      } else {
        console.error(`分批 ${i + idx + 1} 调用失败:`, result.reason?.message);
      }
    });
  }

  // 合并所有批次的 categories
  const mergedByName = new Map();
  for (const { response } of batchResults) {
    const raw = response.choices?.[0]?.message?.content || '';
    let parsed;
    try {
      const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
      parsed = JSON.parse((jsonMatch ? jsonMatch[1] : raw).trim());
    } catch (e) {
      console.error('分批结果解析失败，跳过:', e.message);
      continue;
    }
    if (!parsed?.categories) continue;

    for (const cat of parsed.categories) {
      const key = (cat.name || '').trim() || '待整理';
      if (!mergedByName.has(key)) {
        mergedByName.set(key, {
          name: key,
          description: cat.description || '',
          isLowValue: !!cat.isLowValue,
          files: [],
          fileIds: [],
          subfolders: []
        });
      }
      const target = mergedByName.get(key);
      const fileIds = cat.files?.map(f => f.id) || cat.fileIds || [];
      for (const id of fileIds) {
        if (!target.fileIds.includes(id)) {
          target.fileIds.push(id);
          target.files.push({ id });
        }
      }
      if (Array.isArray(cat.subfolders)) {
        for (const sub of cat.subfolders) {
          const existing = target.subfolders.find(s => s.name === sub.name);
          if (existing) {
            for (const sid of sub.fileIds || []) {
              if (!existing.fileIds.includes(sid)) existing.fileIds.push(sid);
            }
          } else {
            target.subfolders.push({ name: sub.name, fileIds: sub.fileIds || [] });
          }
        }
      }
    }
  }

  return {
    categories: [...mergedByName.values()],
    summary: `已对 ${fileContexts.length} 个文件分 ${batches.length} 批分析并合并。`
  };
}

/**
 * 构建分类提示词
 */
function buildClassificationPrompt(files, baseDir, customCategories, userRequest, classificationType, userPreferences) {
  // 单批文件数已由外层调度控制；此处显示全部传入文件。
  const limitedFiles = files;

  let fileList = limitedFiles.map((file, index) => {
    const sizeStr = formatBytes(file.stats?.size || 0);
    const modified = file.stats?.modified
      ? new Date(file.stats.modified).toLocaleDateString('zh-CN')
      : '未知';

    const accessed = file.stats?.accessed
      ? new Date(file.stats.accessed).toLocaleDateString('zh-CN')
      : '未知';
    const lowValue = file.lowValueReasons.length > 0 ? file.lowValueReasons.join('；') : '无';
    const content = file.contentPreview ? file.contentPreview.replace(/\s+/g, ' ').slice(0, 450) : '无可读摘要';

    return `${index}. [${file.id}] ${file.name}
路径上下文: ${file.relativeDir}
类型: ${file.extension || '无扩展名'} / ${file.category}
大小: ${sizeStr} | 修改: ${modified} | 访问: ${accessed}
低价值线索: ${lowValue}
内容摘要: ${content}`;
  }).join('\n');

  let prompt = `请分析以下文件列表，并将它们分类。`;

  // 根据分类类型添加不同的提示
  if (classificationType === 'type') {
    prompt = `请分析以下文件列表，并按文件扩展名/类型进行分类。`;
  }

  // 如果用户指定了分类要求
  if (customCategories && customCategories.length > 0) {
    prompt += `\n\n用户要求按以下类别分类: ${customCategories.join('、')}。`;
    if (userRequest) {
      prompt += `\n用户的完整需求: "${userRequest}"`;
    }
    prompt += `\n\n请根据用户的类别要求对文件进行分类，类别名称可以适当调整但要保持与用户要求一致。`;
  } else if (classificationType !== 'type') {
    prompt += `\n\n请根据文件内容和主题进行智能分类。`;
    // 即使用户没指定 customCategories，userRequest 也可能含有重要上下文（例如二次细分任务说明）
    if (userRequest) {
      prompt += `\n\n用户的具体要求: "${userRequest}"\n务必严格遵循上面的要求。`;
    }
  }

  // 注入用户历史偏好，提升命名一致性与个性化
  if (userPreferences) {
    const { preferredCategoryNames, recentCategories, classificationStyle, keepLowValue } = userPreferences;
    const hints = [];
    if (Array.isArray(preferredCategoryNames) && preferredCategoryNames.length > 0) {
      hints.push(`用户偏好的分类命名风格（请尽量复用这些名字以保持命名一致）：${preferredCategoryNames.slice(0, 10).join('、')}`);
    }
    if (Array.isArray(recentCategories) && recentCategories.length > 0) {
      hints.push(`用户最近使用过的分类：${recentCategories.slice(0, 10).join('、')}`);
    }
    if (classificationStyle) {
      hints.push(`用户更倾向的分类方式：${classificationStyle === 'type' ? '按类型' : '按内容/用途'}`);
    }
    if (typeof keepLowValue === 'boolean') {
      hints.push(keepLowValue
        ? '用户倾向保留低价值文件（仅标注，不要建议清理）'
        : '用户对低价值文件容忍度较低（请清晰标注并放到独立分类）');
    }
    if (hints.length > 0) {
      prompt += `\n\n用户偏好上下文（仅供命名和分类风格参考，不是硬规则）：\n- ${hints.join('\n- ')}`;
    }
  }

  prompt += `

工作目录: ${baseDir || '未指定'}

文件上下文列表 (共 ${files.length} 个文件，显示前 ${limitedFiles.length} 个):
${fileList}

请返回 JSON 格式的分类结果（类别名称最多10个字符，描述最多15个字符）:
{
  "categories": [
    {
      "name": "分类名称（≤10字）",
      "description": "简要描述（≤15字）",
      "isLowValue": false,
      "files": [
        {"id": "file_0", "name": "文件名.扩展名", "path": "/完整路径"}
      ]
    }
  ],
  "summary": "分类总结"
}

重要提醒:
1. 必须使用正确的文件 ID 格式: "file_0", "file_1", "file_2" 等，对应上面的编号
2. 每个文件必须在某个分类的 files 数组中出现一次
3. 类别名称要简洁，描述要简短
4. 对每个分类，请在 description 中概括主要依据，例如内容关键词、目录上下文或时间线索`;

  if (classificationType === 'type') {
    prompt += `
3. 按文件扩展名分类，如：.txt->TXT文本, .docx/.doc->Word文档, .pdf->PDF文档, .xlsx/.xls->Excel表格
4. .jpg/.png/.gif等->图片素材, .mp4/.avi等->视频文件, .zip/.rar等->压缩包
5. 为每种存在的文件类型创建对应分类
6. 按类型分类时，不标记低价值文件`;
  } else if (customCategories && customCategories.length > 0) {
    prompt += `
3. 如果用户指定了类别要求，按用户要求分类，类别名称可以相似但不必完全一致
4. 不要创建用户要求之外的分类`;
  } else {
    prompt += `
3. 根据文件内容生成有意义的分类名称
4. 无法归类的文件必须包含在"待整理"分类中`;
  }

  prompt += `
5. 识别低价值文件：长期未使用(超过6个月未更新)、默认命名(新建文档等)、临时文件等，并设置 isLowValue: true
6. 对于低价值文件，在 files 数组项中写入 lowValueReason`;

  return prompt;
}

function buildFallbackClassification(files, classificationType, customCategories, summary) {
  const categoryMap = new Map();
  const lowValueFiles = [];

  for (const file of files) {
    const isLowValue = classificationType !== 'type' && file.lowValueReasons.length > 0;
    if (isLowValue) {
      lowValueFiles.push(file);
      continue;
    }

    const categoryName = getFallbackCategoryName(file, classificationType, customCategories);
    if (!categoryMap.has(categoryName)) {
      categoryMap.set(categoryName, {
        name: categoryName,
        description: getFallbackDescription(file, classificationType),
        isLowValue: false,
        files: [],
        fileIds: [],
        subfolders: []
      });
    }

    const category = categoryMap.get(categoryName);
    category.files.push({
      id: file.id,
      name: file.name,
      path: file.path,
      reasons: file.decisionHints
    });
    category.fileIds.push(file.id);
  }

  const categories = [...categoryMap.values()];
  categories.push({
    name: '低价值文件',
    description: lowValueFiles.length > 0 ? '长期未用/临时/空文件' : '暂无明显低价值文件',
    isLowValue: true,
    files: lowValueFiles.map(file => ({
      id: file.id,
      name: file.name,
      path: file.path,
      lowValueReason: file.lowValueReasons.join('；'),
      reasons: file.decisionHints
    })),
    fileIds: lowValueFiles.map(file => file.id),
    subfolders: []
  });

  return { categories, summary };
}

function getFallbackCategoryName(file, classificationType, customCategories) {
  if (customCategories?.length) {
    const text = `${file.name} ${file.contentPreview} ${file.relativeDir}`.toLowerCase();
    const matched = customCategories.find(category => text.includes(String(category).toLowerCase()));
    if (matched) return matched;
  }

  if (classificationType !== 'type') {
    const text = `${file.name} ${file.contentPreview} ${file.relativeDir}`.toLowerCase();
    const name = (file.name || '').toLowerCase();

    // 1) 学术 / 论文（优先级最高，避免 imaging / imagery 被误抓为生活影像）
    //    强信号：作者-年份-标题 格式（"Coste and Kleinschmidt - 2016 - ..."）、知名学术词
    const academicStrong = /\b(19|20)\d{2}\b.*-.*[a-z]/.test(name) ||
      /(?:^|[\s_\-])(?:and|et al\.?)(?:[\s_\-])/i.test(name);
    const academicWords = /论文|文献|学位|毕业设计|课程|笔记|教程|讲义|教材|研究|实验|课题|参考文献|reference|arxiv|biorxiv|preprint|journal|proceedings|conference|thesis|dissertation|abstract|citation|doi|cingulo|neuro|cortex|cortical|fmri|eeg|hippocamp/i.test(text);
    if (academicStrong || academicWords) return '学习资料';

    // 2) 财务
    if (/财务|发票|账单|报销|预算|合同|工资|薪资|invoice|budget|finance|receipt|salary/.test(text)) return '财务资料';

    // 3) 会议 / 工作记录
    if (/会议|纪要|录屏|周报|月报|meeting|minutes|standup|retro/.test(text)) return '会议资料';

    // 4) 项目 / 代码
    if (/项目|需求|开发|接口|联调|客户|prd|project|src|bug|sprint|backlog/.test(text)) return '项目资料';

    // 5) 生活影像（严格匹配：用词边界 + 强信号词）
    //    用 \b 避免 imaging/imagery/images 被误抓
    if (/照片|旅行|生活|度假|出游|聚会|家人|宠物|风景|trip|vacation|holiday/.test(text) ||
        /\b(?:photo|photos|selfie)\b/.test(text)) return '生活影像';
  }

  const names = {
    image: '图片素材',
    video: '视频文件',
    audio: '音频文件',
    document: '文档资料',
    spreadsheet: '表格数据',
    presentation: '演示文稿',
    code: '代码文件',
    archive: '压缩归档',
    executable: '可执行文件',
    other: '待整理'
  };
  return names[file.category] || '待整理';
}

function getFallbackDescription(file, classificationType) {
  if (classificationType === 'type') {
    return `${file.extension || '未知'} 类型归类`;
  }
  return file.decisionHints.slice(0, 2).join('；') || '基于名称和内容';
}

/**
 * 分析低价值文件并给出原因
 */
function analyzeLowValueFiles(files) {
  const reasons = new Map();
  const now = Date.now();
  const sixMonthsAgo = now - (180 * 24 * 60 * 60 * 1000); // 6个月前
  
  files.forEach((file, index) => {
    const reasonsList = [];
    const fileId = `file_${index}`;
    const modified = file.stats?.modified ? new Date(file.stats.modified).getTime() : null;
    
    // 检查1: 文件修改时间超过6个月
    if (modified && modified < sixMonthsAgo) {
      const monthsAgo = Math.floor((now - modified) / (30 * 24 * 60 * 60 * 1000));
      reasonsList.push(`文件已超过 ${monthsAgo} 个月未更新`);
    }
    
    // 检查2: 文件名是否为默认命名
    const defaultNames = ['新建 文本文档', '新建 Microsoft Word 文档', '新建 Microsoft Excel 工作表', 
                          '新建文档', 'new document', 'untitled', '未命名', 'tmp', 'temp',
                          '新建 文件', '新建文件夹'];
    if (defaultNames.some(name => file.name.toLowerCase().includes(name.toLowerCase()))) {
      reasonsList.push('文件名未修改，保持默认命名');
    }
    
    // 检查3: 文件扩展名是临时文件
    const tempExtensions = ['.tmp', '.temp', '.bak', '.old', '.cache', '.log'];
    if (tempExtensions.includes(path.extname(file.name).toLowerCase())) {
      reasonsList.push('临时文件');
    }
    
    // 检查4: 空文件或极小的弱语义文件。正常短文档不应只因字节数小就被判低价值。
    if (file.stats?.size === 0) {
      reasonsList.push('文件为空');
    } else if (file.stats?.size && file.stats.size < 20 && !isReadableWorkFile(file.name)) {
      reasonsList.push('文件极小，可能无用');
    }
    
    if (reasonsList.length > 0) {
      reasons.set(fileId, reasonsList.join('；') + '。');
    }
  });
  
  return reasons;
}

function isReadableWorkFile(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  return ['.txt', '.md', '.doc', '.docx', '.pdf', '.xls', '.xlsx', '.csv', '.js', '.ts', '.html', '.css', '.json'].includes(ext);
}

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

export default router;
