import React, { useEffect, useRef, useState, useCallback } from "react";
import { type SensitiveArea } from "../services/geminiService";
import { Download, ShieldCheck, Eye, EyeOff, Eraser, Square, Info } from "lucide-react";

export type RedactionStyle = "solid" | "mosaic" | "color-mosaic" | "blur" | "noise";

interface ManagedArea extends SensitiveArea {
  id: string;
  isVisible: boolean;
  isManual?: boolean;
}

interface RedactorCanvasProps {
  imageSrc: string;
  initialAreas: SensitiveArea[];
  redactionStyle: RedactionStyle;
}

export function RedactorCanvas({ imageSrc, initialAreas, redactionStyle }: RedactorCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [managedAreas, setManagedAreas] = useState<ManagedArea[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);
  const [currentBox, setCurrentBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    const aiAreas = initialAreas.map((area, index) => ({
      ...area,
      id: `ai-${index}-${Date.now()}`,
      isVisible: true,
      isManual: false,
    }));
    setManagedAreas(aiAreas);
  }, [initialAreas]);

  const drawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const img = new Image();
    img.src = imageSrc;
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      managedAreas.forEach((area) => {
        if (!area.isVisible) return;
        applyRedactionStyle(ctx, area, redactionStyle, img);
      });

      if (currentBox) {
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 4;
        ctx.strokeRect(currentBox.x, currentBox.y, currentBox.w, currentBox.h);
        ctx.fillStyle = "rgba(74, 222, 128, 0.2)";
        ctx.fillRect(currentBox.x, currentBox.y, currentBox.w, currentBox.h);
      }
    };
  }, [imageSrc, managedAreas, redactionStyle, currentBox]);

  useEffect(() => {
    drawAll();
  }, [drawAll]);

  const applyRedactionStyle = (
    ctx: CanvasRenderingContext2D, 
    area: ManagedArea, 
    style: RedactionStyle,
    originalImg: HTMLImageElement
  ) => {
    const [ymin, xmin, ymax, xmax] = area.box_2d;
    const x = (xmin / 1000) * ctx.canvas.width;
    const y = (ymin / 1000) * ctx.canvas.height;
    const w = ((xmax - xmin) / 1000) * ctx.canvas.width;
    const h = ((ymax - ymin) / 1000) * ctx.canvas.height;

    if (w <= 0 || h <= 0) return;

    switch (style) {
      case "solid":
        ctx.fillStyle = "#000000";
        ctx.fillRect(x, y, w, h);
        break;
      
      case "mosaic":
      case "color-mosaic": {
        const size = Math.max(8, Math.floor(Math.min(w, h) / 12));
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = w;
        tempCanvas.height = h;
        const tempCtx = tempCanvas.getContext('2d')!;
        tempCtx.drawImage(originalImg, x, y, w, h, 0, 0, w, h);
        
        const imageData = tempCtx.getImageData(0, 0, w, h);
        const data = imageData.data;
        
        for (let j = 0; j < h; j += size) {
          for (let i = 0; i < w; i += size) {
            const pixelIndex = (Math.min(Math.floor(j), h - 1) * Math.floor(w) + Math.min(Math.floor(i), w - 1)) * 4;
            const r = data[pixelIndex];
            const g = data[pixelIndex + 1];
            const b = data[pixelIndex + 2];
            
            ctx.fillStyle = style === "mosaic" 
              ? `rgb(${(r+g+b)/3}, ${(r+g+b)/3}, ${(r+g+b)/3})`
              : `rgb(${r}, ${g}, ${b})`;
              
            ctx.fillRect(x + i, y + j, size, size);
          }
        }
        break;
      }
      
      case "blur":
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.filter = 'blur(15px)';
        ctx.drawImage(originalImg, 0, 0);
        ctx.restore();
        break;

      case "noise": {
        const imageData = ctx.createImageData(Math.floor(w), Math.floor(h));
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const val = Math.random() * 255;
          data[i] = val;
          data[i+1] = val;
          data[i+2] = val;
          data[i+3] = 255;
        }
        ctx.putImageData(imageData, x, y);
        break;
      }
    }
  };

  const getCanvasCoords = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const coords = getCanvasCoords(e);
    if (!coords) return;

    const canvas = canvasRef.current!;
    const clickedAreaIndex = managedAreas.findIndex(area => {
      const [ymin, xmin, ymax, xmax] = area.box_2d;
      const ax = (xmin / 1000) * canvas.width;
      const ay = (ymin / 1000) * canvas.height;
      const aw = ((xmax - xmin) / 1000) * canvas.width;
      const ah = ((ymax - ymin) / 1000) * canvas.height;
      return coords.x >= ax && coords.x <= ax + aw && coords.y >= ay && coords.y <= ay + ah;
    });

    if (clickedAreaIndex !== -1) {
      const newAreas = [...managedAreas];
      newAreas[clickedAreaIndex].isVisible = !newAreas[clickedAreaIndex].isVisible;
      setManagedAreas(newAreas);
      return;
    }

    setIsDrawing(true);
    setStartPos(coords);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !startPos) return;
    const coords = getCanvasCoords(e);
    if (!coords) return;

    const x = Math.min(startPos.x, coords.x);
    const y = Math.min(startPos.y, coords.y);
    const w = Math.abs(startPos.x - coords.x);
    const h = Math.abs(startPos.y - coords.y);
    
    setCurrentBox({ x, y, w, h });
  };

  const handleMouseUp = () => {
    if (isDrawing && currentBox && currentBox.w > 5 && currentBox.h > 5) {
      const canvas = canvasRef.current!;
      const newArea: ManagedArea = {
        id: `manual-${Date.now()}`,
        type: "Manual",
        box_2d: [
          (currentBox.y / canvas.height) * 1000,
          (currentBox.x / canvas.width) * 1000,
          ((currentBox.y + currentBox.h) / canvas.height) * 1000,
          ((currentBox.x + currentBox.w) / canvas.width) * 1000,
        ],
        isVisible: true,
        isManual: true,
      };
      setManagedAreas([...managedAreas, newArea]);
    }
    setIsDrawing(false);
    setStartPos(null);
    setCurrentBox(null);
  };

  const toggleAll = (visible: boolean) => {
    setManagedAreas(managedAreas.map(a => ({ ...a, isVisible: visible })));
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `redacted_${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 glass-card bg-zinc-900/80">
        <div className="flex gap-2">
          <button
            onClick={() => toggleAll(true)}
            className="px-3 py-1.5 text-xs font-medium bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors flex items-center gap-2"
          >
            <Eye className="w-3.5 h-3.5 text-zinc-400" /> 全部显示
          </button>
          <button
            onClick={() => toggleAll(false)}
            className="px-3 py-1.5 text-xs font-medium bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors flex items-center gap-2"
          >
            <EyeOff className="w-3.5 h-3.5 text-zinc-400" /> 全部隐藏
          </button>
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={() => setManagedAreas(managedAreas.filter(a => !a.isManual))}
            className="px-3 py-1.5 text-xs font-medium text-red-400 bg-red-400/10 rounded-lg hover:bg-red-400/20 transition-colors flex items-center gap-2"
          >
            <Eraser className="w-3.5 h-3.5" /> 清除手动
          </button>
          <button
            onClick={handleDownload}
            className="px-3 py-1.5 text-xs font-bold bg-zinc-100 text-zinc-950 rounded-lg hover:bg-white transition-colors flex items-center gap-2"
          >
            <Download className="w-3.5 h-3.5" /> 导出
          </button>
        </div>
      </div>

      <div 
        className="relative glass-card overflow-hidden cursor-crosshair bg-black/40 group select-none flex flex-col items-center"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div className="max-w-full overflow-auto p-4 flex justify-center min-h-[400px] items-center">
          <canvas 
            ref={canvasRef} 
            className="max-w-full h-auto rounded shadow-2xl pointer-events-none"
          />
        </div>
        
        <div className="absolute inset-x-0 bottom-0 py-2 bg-black/40 backdrop-blur-sm border-t border-zinc-800 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <Info className="w-3 h-3 text-zinc-400" />
          <span className="text-[10px] text-zinc-400">
            点击已遮盖区域显示/隐藏 • 在空白处点击并拖拽添加手动遮罩
          </span>
        </div>
      </div>
      
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 p-3 glass-card bg-emerald-500/5 border-emerald-500/20 text-emerald-400">
          <ShieldCheck className="w-4 h-4" />
          <span className="text-xs font-medium">
            {managedAreas.filter(a => a.isVisible).length} 处已生效 ({managedAreas.filter(a => a.isManual).length} 手动)
          </span>
        </div>
      </div>
    </div>
  );
}

