import React from 'react';
import { BookOpen, GraduationCap, Settings, Key } from 'lucide-react';

interface HeaderProps {
  onOpenSettings: () => void;
}

const Header: React.FC<HeaderProps> = ({ onOpenSettings }) => {
  return (
    <header className="bg-blue-600 text-white shadow-lg">
      <div className="max-w-5xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-800 rounded-lg">
            <GraduationCap size={32} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">KẾ HOẠCH BÀI DẠY NĂNG LỰC SỐ</h1>
            <p className="text-blue-100 text-sm">Hỗ trợ tích hợp Năng lực số toàn cấp bởi Trần Hoài Thanh</p>
          </div>
        </div>
        <div className="flex items-center space-x-3">
          {/* API Key Settings Button with Red Guide Text */}
          <button
            onClick={onOpenSettings}
            className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 px-4 py-2 rounded-lg transition-colors"
            title="Cài đặt API Key"
          >
            <Key size={18} className="text-yellow-300" />
            <span className="hidden md:inline text-red-300 font-medium text-sm">
              Lấy API key để sử dụng app
            </span>
            <Settings size={18} className="text-white" />
          </button>
          <div className="hidden lg:flex items-center space-x-2 text-blue-100 bg-blue-700 px-4 py-2 rounded-full text-sm">
            <BookOpen size={16} />
            <span>Powered by Gemini</span>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
