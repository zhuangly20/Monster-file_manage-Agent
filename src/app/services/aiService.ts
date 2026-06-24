/**
 * AI Service Integration
 * 
 * Provides an interface to connect to a Large Language Model (LLM)
 * for semantic analysis and file categorization.
 */

// Define the resulting category structure
export interface AISubfolder {
  id: string;
  name: string;
  fileIds: string[];
}

export interface AICategory {
  id: string;
  name: string;
  description: string;
  isLowValue?: boolean;
  fileIds: string[];
  subfolders: AISubfolder[];
  extensions?: string[];
  files?: AICategoryFile[]; // 支持带低价值原因的完整文件信息
}

export interface AICategoryFile {
  id: string;
  name: string;
  path: string;
  lowValueReason?: string;
  reasons?: string[];
}
