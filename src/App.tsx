/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, ChangeEvent } from "react";
import { Upload, FileText, Loader2, Shield, Lock, CheckCircle, RefreshCcw, Info, Ghost, Grid2X2, Layers, Zap, Square } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { analyzeImage, type AnalysisResult } from "./services/geminiService";
import { RedactorCanvas, type RedactionStyle } from "./components/RedactorCanvas";

const REDACTION_STYLES: { id: RedactionStyle; name: string; icon: any; desc: string }[] = [
  { id: "solid", name: "纯黑遮盖", icon: Square, desc: "最高安全性，完全遮挡内容" },
  { id: "mosaic", name: "灰阶马赛克", icon: Grid2X2, desc: "经典马赛克，保持文档质感" },
  { id: "color-mosaic", name: "彩色马赛克", icon: Layers, desc: "保留色彩信息的模糊效果" },
  { id: "blur", name: "高斯模糊", icon: Ghost, desc: "平滑的视觉弱化效果" },
  { id: "noise", name: "随机噪点", icon: Zap, desc: "通过混乱噪点破坏识别" },
];

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [redactionStyle, setRedactionStyle] = useState<RedactionStyle>("solid");

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setError(null);
    setResult(null);
    
    // Create preview
    const reader = new FileReader();
    reader.onload = (event) => {
      setPreview(event.target?.result as string);
    };
    reader.readAsDataURL(selectedFile);
  }, []);

  const processImage = async () => {
    if (!preview || !file) return;

    setIsProcessing(true);
    setError(null);

    try {
      const analysis = await analyzeImage(preview, file.type);
      setResult(analysis);
    } catch (err) {
      console.error(err);
      setError("Analysis failed. Please try again or check your file format.");
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  };

  const getCategoryLabel = (cat: string) => {
    const mapping: Record<string, string> = {
      "Tax": "税务相关 (Tax)",
      "Bill": "账单相关 (Bill)",
      "Identification": "身份证明 (ID)",
      "Medical": "医疗相关 (Medical)",
      "Financial": "财务相关 (Financial)",
      "Legal": "法律相关 (Legal)",
      "Other": "其他类型 (Other)"
    };
    return mapping[cat] || cat;
  };

  return (
    <div className="min-h-screen px-4 py-12 md:px-8 max-w-5xl mx-auto flex flex-col gap-12">
      {/* Header */}
      <header className="flex flex-col gap-4 text-center items-center">
        <div className="w-16 h-16 rounded-2xl bg-zinc-100 flex items-center justify-center mb-2 shadow-[0_0_40px_rgba(255,255,255,0.1)]">
          <Shield className="w-8 h-8 text-zinc-950" />
        </div>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-transparent">
          PrivacyGuard AI
        </h1>
        <p className="text-zinc-400 max-w-xl text-lg">
          智能识别图片中的敏感信息并自动打码。自动归类税务、账单等文档。
        </p>
      </header>

      <main className="flex flex-col gap-8">
        <AnimatePresence mode="wait">
          {!preview ? (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="relative"
            >
              <label className="flex flex-col items-center justify-center w-full h-80 glass-card border-dashed border-2 border-zinc-800 hover:border-zinc-600 transition-all cursor-pointer group">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <div className="p-4 rounded-full bg-zinc-900 group-hover:scale-110 transition-transform duration-300 mb-4">
                    <Upload className="w-8 h-8 text-zinc-500 group-hover:text-zinc-100" />
                  </div>
                  <p className="mb-2 text-xl font-medium text-zinc-300">
                    点击或拖拽图片到这里
                  </p>
                  <p className="text-sm text-zinc-500">
                    支持 JPG, PNG, WEBP (建议不超过 5MB)
                  </p>
                </div>
                <input 
                  type="file" 
                  className="hidden" 
                  accept="image/*" 
                  onChange={handleFileUpload}
                />
              </label>
            </motion.div>
          ) : (
            <motion.div
              key="preview"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col gap-6"
            >
              {!result && !isProcessing ? (
                <div className="flex flex-col gap-6">
                  <div className="glass-card p-4 flex justify-center bg-black/40">
                    <img 
                      src={preview} 
                      alt="Preview" 
                      className="max-h-[60vh] rounded-lg shadow-xl"
                    />
                  </div>
                  <div className="flex justify-center gap-4">
                    <button onClick={reset} className="btn-secondary">
                      更换图片
                    </button>
                    <button 
                      onClick={processImage} 
                      className="btn-primary flex items-center gap-2"
                      disabled={isProcessing}
                    >
                      <Lock className="w-4 h-4" />
                      开始 AI 脱敏分析
                    </button>
                  </div>
                </div>
              ) : null}

              {isProcessing && (
                <div className="glass-card p-12 flex flex-col items-center gap-6">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  >
                    <Loader2 className="w-12 h-12 text-zinc-400" />
                  </motion.div>
                  <div className="text-center">
                    <h3 className="text-xl font-semibold mb-2">正在分析文档...</h3>
                    <p className="text-zinc-500">
                      Gemini 正在识别敏感区域与文档类型
                    </p>
                  </div>
                </div>
              )}

              {result && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="grid grid-cols-1 lg:grid-cols-4 gap-8"
                >
                  <div className="lg:col-span-3 flex flex-col gap-4">
                    <h3 className="text-lg font-semibold flex items-center gap-2 text-zinc-300">
                      <CheckCircle className="w-5 h-5 text-emerald-400" />
                      交互式脱敏预览
                    </h3>
                    <RedactorCanvas 
                      imageSrc={preview} 
                      initialAreas={result.sensitiveAreas} 
                      redactionStyle={redactionStyle}
                    />
                  </div>

                  <div className="flex flex-col gap-6">
                    {/* Category & Status */}
                    <div className="glass-card p-5 flex flex-col gap-5 border-zinc-700/50">
                      <div>
                        <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em] mb-3">
                          文档类型 (Category)
                        </h4>
                        <div className="inline-flex px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-100 font-medium border border-zinc-700 text-sm">
                          {getCategoryLabel(result.category)}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em] mb-3">
                          打码样式 (Styles)
                        </h4>
                        <div className="flex flex-col gap-2">
                          {REDACTION_STYLES.map((style) => {
                            const Icon = style.icon;
                            const isActive = redactionStyle === style.id;
                            return (
                              <button
                                key={style.id}
                                onClick={() => setRedactionStyle(style.id)}
                                className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all text-left ${
                                  isActive 
                                    ? "bg-zinc-100 border-zinc-100 text-zinc-950" 
                                    : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600"
                                }`}
                              >
                                <Icon className={`w-4 h-4 ${isActive ? "text-zinc-950" : "text-zinc-500"}`} />
                                <div>
                                  <div className="text-xs font-bold">{style.name}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-zinc-800">
                        <button 
                          onClick={reset} 
                          className="w-full btn-secondary flex items-center justify-center gap-2 py-2 text-xs"
                        >
                          <RefreshCcw className="w-3.5 h-3.5" />
                          处理下一张
                        </button>
                      </div>
                    </div>

                    <div className="glass-card p-4 bg-zinc-900/50 border-zinc-800">
                       <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em] mb-3">
                          AI 智能总结
                        </h4>
                        <p className="text-zinc-400 leading-relaxed text-xs italic">
                          "{result.summary}"
                        </p>
                    </div>
                  </div>
                </motion.div>
              )}

              {error && (
                <div className="glass-card p-6 bg-red-500/10 border-red-500/20 text-red-400 text-center">
                  <p className="font-medium">{error}</p>
                  <button onClick={reset} className="mt-4 text-sm underline opacity-70 hover:opacity-100">
                    重试
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="mt-auto py-8 border-t border-zinc-900 text-center text-zinc-600 text-xs">
        <p>© 2026 PrivacyGuard AI - 基于 Google Gemini 提供动力</p>
      </footer>
    </div>
  );
}
