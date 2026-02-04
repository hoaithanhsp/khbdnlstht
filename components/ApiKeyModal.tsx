import React, { useState, useEffect } from 'react';
import { Key, Save, X, Zap, Brain, Sparkles } from 'lucide-react';

interface ApiKeyModalProps {
    isOpen: boolean;
    onSave: (key: string, model?: string) => void;
    onClose: () => void;
    initialKey?: string;
    initialModel?: string;
}

const MODELS = [
    { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash', desc: 'Nhanh & Tốt (Mặc định)', icon: Zap, isDefault: true },
    { id: 'gemini-3-pro-preview', name: 'Gemini 3 Pro', desc: 'Suy nghĩ sâu / Chất lượng cao', icon: Brain, isDefault: false },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', desc: 'Ổn định dự phòng', icon: Sparkles, isDefault: false },
];

const ApiKeyModal: React.FC<ApiKeyModalProps> = ({ isOpen, onSave, onClose, initialKey = '', initialModel = 'gemini-3-flash-preview' }) => {
    const [key, setKey] = useState(initialKey);
    const [selectedModel, setSelectedModel] = useState(initialModel);

    useEffect(() => {
        setKey(initialKey);
    }, [initialKey]);

    useEffect(() => {
        setSelectedModel(initialModel);
    }, [initialModel]);

    if (!isOpen) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (key.trim()) {
            onSave(key.trim(), selectedModel);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden transform transition-all scale-100">
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                        <div className="bg-white/20 p-2 rounded-lg backdrop-blur-sm">
                            <Key className="text-white" size={24} />
                        </div>
                        <h3 className="text-xl font-bold text-white">Thiết lập Model & API Key</h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-white/80 hover:text-white transition-colors"
                    >
                        <X size={24} />
                    </button>
                </div>

                <div className="p-6">
                    {/* Model Selection */}
                    <div className="mb-6">
                        <label className="block text-sm font-medium text-slate-700 mb-3">
                            Chọn Model AI
                        </label>
                        <div className="grid grid-cols-1 gap-3">
                            {MODELS.map((model) => {
                                const IconComponent = model.icon;
                                return (
                                    <button
                                        key={model.id}
                                        type="button"
                                        onClick={() => setSelectedModel(model.id)}
                                        className={`flex items-center p-4 rounded-xl border-2 transition-all ${
                                            selectedModel === model.id
                                                ? 'border-blue-500 bg-blue-50'
                                                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        <div className={`p-2 rounded-lg mr-3 ${
                                            selectedModel === model.id ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            <IconComponent size={20} />
                                        </div>
                                        <div className="text-left flex-1">
                                            <div className="flex items-center">
                                                <span className={`font-medium ${selectedModel === model.id ? 'text-blue-700' : 'text-slate-700'}`}>
                                                    {model.name}
                                                </span>
                                                {model.isDefault && (
                                                    <span className="ml-2 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                                        Default
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-xs text-slate-500">{model.desc}</span>
                                        </div>
                                        {selectedModel === model.id && (
                                            <div className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                                                <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                </svg>
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <p className="text-slate-600 mb-4 text-sm">
                        Nhập Gemini API Key của bạn. Key sẽ được lưu trên trình duyệt (localStorage).
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                Gemini API Key
                            </label>
                            <input
                                type="password"
                                value={key}
                                onChange={(e) => setKey(e.target.value)}
                                placeholder="AIzaSy..."
                                className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all font-mono text-sm"
                                autoFocus
                            />
                        </div>

                        <div className="flex justify-end pt-2">
                            <button
                                type="submit"
                                disabled={!key.trim()}
                                className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg font-medium transition-all shadow-lg shadow-blue-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Save size={18} />
                                <span>Lưu cấu hình</span>
                            </button>
                        </div>
                    </form>

                    <div className="mt-6 pt-4 border-t border-slate-100 space-y-2 text-center">
                        <a
                            href="https://aistudio.google.com/apikey"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-sm text-blue-600 hover:text-blue-800 hover:underline font-medium"
                        >
                            👉 Lấy API key tại đây
                        </a>
                        <a
                            href="https://drive.google.com/drive/folders/1G6eiVeeeEvsYgNk2Om7FEybWf30EP1HN?usp=drive_link"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-xs text-slate-500 hover:text-blue-600 hover:underline"
                        >
                            📖 Xem hướng dẫn chi tiết cách lấy API key
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ApiKeyModal;
