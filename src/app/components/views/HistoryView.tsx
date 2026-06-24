import { History, CheckCircle2, XCircle, Clock, RotateCcw } from "lucide-react";
import { useAppContext } from "../../context/AppContext";

export function HistoryView() {
  const { history, undoHistoryItem } = useAppContext();

  return (
    <div className="h-full flex flex-col gap-4 max-w-4xl mx-auto w-full">
      <div className="flex items-center gap-2 flex-shrink-0">
        <History size={20} className="text-slate-700" />
        <h1 className="text-lg font-semibold text-slate-800">操作历史</h1>
      </div>
      
      <div className="flex-1 bg-white border border-slate-200 rounded-md shadow-sm overflow-auto p-4">
        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <History size={48} className="mb-2 opacity-20" />
            <p>暂无操作记录</p>
          </div>
        ) : (
          <div className="space-y-4">
            {history.map((item) => (
              <div key={item.id} className="flex gap-4 p-4 rounded-md border border-slate-100 bg-slate-50">
                <div className="mt-1">
                  {item.status === "success" && <CheckCircle2 size={18} className="text-emerald-500" />}
                  {item.status === "failed" && <XCircle size={18} className="text-red-500" />}
                  {item.status === "pending" && <Clock size={18} className="text-blue-500" />}
                  {item.status === "undone" && <RotateCcw size={18} className="text-slate-400" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-medium text-slate-800">{item.action}</h3>
                    <span className="text-slate-400 text-[11px]">{item.date}</span>
                    {item.status === "undone" && (
                      <span className="bg-slate-200 text-slate-600 text-[10px] px-1.5 py-0.5 rounded">已撤回</span>
                    )}
                  </div>
                  <p className="text-slate-600 text-[12px]">{item.details}</p>
                </div>
                {item.status === "success" && (
                  <button 
                    onClick={() => undoHistoryItem(item.id)}
                    className="text-[12px] text-blue-600 hover:text-blue-800 self-start mt-1 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                  >
                    撤回
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
