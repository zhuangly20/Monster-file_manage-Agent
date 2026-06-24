import express from 'express';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import os from 'os';

dotenv.config();

const router = express.Router();

router.get('/user-paths', (req, res) => {
  const homeDir = os.homedir();
  res.json({
    success: true,
    paths: {
      home: homeDir,
      desktop: `${homeDir}\\Desktop`,
      downloads: `${homeDir}\\Downloads`,
      documents: `${homeDir}\\Documents`,
      pictures: `${homeDir}\\Pictures`,
      music: `${homeDir}\\Music`,
      videos: `${homeDir}\\Videos`
    }
  });
});

// 动态创建 OpenAI 客户端
function createOpenAIClient(apiKey, baseURL) {
  const config = { apiKey, timeout: 15000, maxRetries: 0 };
  if (baseURL) {
    config.baseURL = baseURL;
  }
  return new OpenAI(config);
}

/**
 * POST /api/settings/test
 * 测试 API 连接
 */
router.post('/test', async (req, res) => {
  const { apiKey, baseURL, model } = req.body;
  const useApiKey = apiKey || process.env.OPENAI_API_KEY;
  const useBaseURL = baseURL || process.env.OPENAI_BASE_URL;
  const useModel = model || process.env.OPENAI_MODEL;

  if (!useApiKey) {
    return res.status(400).json({
      success: false,
      message: 'API Key 不能为空'
    });
  }

  try {
    console.log(`正在测试 API 连接...`);
    console.log(`API Key: ${useApiKey.substring(0, 10)}...`);
    console.log(`Base URL: ${useBaseURL || '默认地址'}`);
    console.log(`Model: ${useModel || '(未指定，跳过模型实测)'}`);

    const client = createOpenAIClient(useApiKey, useBaseURL);

    // 步骤 1：list models，验证端点 + key 基础有效性
    const response = await client.models.list();
    console.log(`✓ models.list 成功，获取到 ${response.data.length} 个模型`);

    // 步骤 2：如果指定了模型，发一个极小 chat 请求，验证它真的可用（避免「list 通过但模型未激活」陷阱）
    let modelStatus = null;
    if (useModel) {
      try {
        console.log(`正在用模型 ${useModel} 发一个极小 chat 调用做实测...`);
        const chatResp = await client.chat.completions.create({
          model: useModel,
          messages: [{ role: 'user', content: 'ping' }],
          max_tokens: 1
        });
        if (chatResp?.choices?.length > 0) {
          modelStatus = { available: true };
          console.log(`✓ 模型 ${useModel} 实测通过`);
        }
      } catch (modelErr) {
        const msg = modelErr?.error?.message || modelErr?.message || String(modelErr);
        console.warn(`✗ 模型 ${useModel} 实测失败:`, msg);
        modelStatus = {
          available: false,
          error: msg
        };
      }
    }

    res.json({
      success: true,
      message: modelStatus
        ? (modelStatus.available
            ? `连接成功，模型 ${useModel} 可用`
            : `端点可达，但当前模型「${useModel}」不可用：${modelStatus.error}。请换一个模型再保存。`)
        : '连接成功（未指定模型，未做模型实测）',
      modelOk: modelStatus?.available ?? null,
      models: response.data.map(m => ({ id: m.id, created: m.created }))
    });
  } catch (error) {
    console.error('API 连接测试失败:', error.message);
    console.error('错误详情:', error);

    let errorMessage = '连接失败';
    let errorDetails = error.message;

    if (error.status === 401 || error.code === 'invalid_api_key') {
      errorMessage = 'API Key 无效或已过期';
    } else if (error.status === 403) {
      errorMessage = 'API Key 没有访问权限';
    } else if (error.status === 404) {
      errorMessage = `Base URL 不对：${useBaseURL || '默认地址'} 上找不到 /models 接口`;
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      errorMessage = `连不到 ${useBaseURL || '默认地址'}，确认地址是否正确、服务是否在跑`;
    } else if (
      error.code === 'ETIMEDOUT' ||
      error.code === 'ECONNRESET' ||
      error.name === 'APIConnectionTimeoutError' ||
      /timed out|ETIMEDOUT|ECONNRESET/i.test(error.message || '')
    ) {
      errorMessage = `连 ${useBaseURL || '默认地址'} 超时（15s）。多半是上游 AI 服务挂了，或这台机器到该地址不通（防火墙/代理/VPN）。可以打开设置改个 Base URL 再试。`;
    } else if (error.name === 'APIConnectionError' || (error.message || '').includes('fetch failed') || (error.message || '').includes('Connection error')) {
      errorMessage = `网络请求失败：${error.cause?.code || error.message}`;
    }

    res.status(400).json({
      success: false,
      message: errorMessage,
      error: errorDetails
    });
  }
});

/**
 * GET /api/settings/models
 * 获取可用模型列表
 */
router.get('/models', async (req, res) => {
  try {
    const apiKey = req.query.apiKey || process.env.OPENAI_API_KEY;
    const baseURL = req.query.baseURL || process.env.OPENAI_BASE_URL || null;

    if (!apiKey || apiKey === 'sk-your-api-key-here') {
      return res.status(400).json({
        success: false,
        message: '请先配置有效的 API Key'
      });
    }

    const client = createOpenAIClient(apiKey, baseURL);
    const models = await client.models.list();

    console.log(`获取到 ${models.data.length} 个模型`);
    console.log('所有模型:', models.data.map(m => m.id).join(', '));

    const allModels = models.data.map(m => ({
      id: m.id,
      created: m.created
    }));

    console.log(`返回所有 ${allModels.length} 个模型`);

    res.json({
      success: true,
      models: allModels
    });
  } catch (error) {
    console.error('获取模型列表失败:', error.message);

    res.status(400).json({
      success: false,
      message: '获取模型列表失败',
      error: error.message
    });
  }
});

export default router;
