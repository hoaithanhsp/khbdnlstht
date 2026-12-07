import React from 'react';
import { Award, ExternalLink } from 'lucide-react';

interface SkknAppItem {
  id: string;
  title: string;
  description: string;
  image: string;
  url: string;
  tag: string;
  tagClass: string;
}

const SKKN_APPS: SkknAppItem[] = [
  {
    id: 'skkn-2027-pro',
    title: 'SKKN 2027 Pro - Chuẩn NĐ30',
    description: 'Viết và kiểm định SKKN chuẩn NĐ30, đúng mẫu Sở GDĐT.',
    image: '/skkn-apps/skkn2027pro.jpg',
    url: 'https://skkn2027pro.vercel.app/',
    tag: 'SKKN 2027',
    tagClass: 'text-teal-700 bg-teal-100/90',
  },
  {
    id: 'tro-ly-chuyen-de',
    title: 'Viết Chuyên đề chuyên môn',
    description: 'Hỗ trợ AI viết chuyên đề chuyên môn cho mọi cấp học.',
    image: '/skkn-apps/chuyende.jpg',
    url: 'https://trolyvietchuyendepro.vercel.app/',
    tag: 'Chuyên đề',
    tagClass: 'text-sky-700 bg-sky-100/90',
  },
  {
    id: 'tro-ly-khkt',
    title: 'Tool viết Đề tài KHKT 2026',
    description: 'Hỗ trợ AI viết đề tài Khoa học kĩ thuật các cấp học.',
    image: '/skkn-apps/khkt.jpg',
    url: 'https://trolyvietkhkt2026.vercel.app/',
    tag: 'KHKT 2026',
    tagClass: 'text-emerald-700 bg-emerald-100/90',
  },
  {
    id: 'thi-gvg',
    title: 'Viết Biện pháp GVG - GVCN Giỏi',
    description: '47 phương pháp & kĩ thuật dạy học mới nhất cho kỳ thi.',
    image: '/skkn-apps/vietbienphap.jpg',
    url: 'https://trolyvietbienphap.vercel.app/',
    tag: 'Thi GVG',
    tagClass: 'text-indigo-700 bg-indigo-100/90',
  },
  {
    id: 'tro-ly-skkn',
    title: 'Trợ lý Thẩm định SKKN',
    description: 'Kiểm tra đạo văn, mức độ AI và hỗ trợ sửa tự động.',
    image: '/skkn-apps/thamdinh-skkn.jpg',
    url: 'https://ktskknpro.vercel.app/',
    tag: 'Thẩm định',
    tagClass: 'text-purple-700 bg-purple-100/90',
  },
  {
    id: 'skkn-2026-pro',
    title: 'SKKN 2026 Pro - Chuẩn các Sở',
    description: 'Viết SKKN chuẩn mọi mẫu Sở/Phòng GD&ĐT cho GV.',
    image: '/skkn-apps/skkn2026pro.jpg',
    url: 'https://skkn2026pro.vercel.app/',
    tag: 'SKKN 2026',
    tagClass: 'text-blue-700 bg-blue-100/90',
  },
  {
    id: 'skkn-2026-hp',
    title: 'SKKN 2026 - Mẫu Sở Hải Phòng',
    description: 'Viết SKKN chuẩn mẫu Sở Hải Phòng và nhiều Sở khác.',
    image: '/skkn-apps/skkn2026-haiphong.jpg',
    url: 'https://vietskkn2026.vercel.app/',
    tag: 'Hải Phòng',
    tagClass: 'text-blue-700 bg-blue-100/90',
  },
  {
    id: 'skkn-2025',
    title: 'SKKN 2025 - Viết SKKN tự động',
    description: 'Chuẩn mẫu Bộ GD&ĐT, văn phong sư phạm, tiết kiệm 90%.',
    image: '/skkn-apps/skkn2025.jpg',
    url: 'https://skknprotht2025.vercel.app/',
    tag: 'SKKN 2025',
    tagClass: 'text-blue-700 bg-blue-100/90',
  },
];

const SkknAppsPromo: React.FC = () => {
  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-blue-100 overflow-hidden no-print">
      <div className="shrink-0 bg-gradient-to-r from-blue-800 to-blue-700 px-4 py-2.5 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="font-bold text-[15px] leading-tight truncate">
              Trợ lý SKKN • KHKT • GVG
            </h3>
          </div>
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide bg-white/15 text-blue-50 px-2 py-0.5 rounded-full border border-white/25">
            {SKKN_APPS.length} App AI
          </span>
        </div>
        <p className="text-[11px] text-blue-100/90 mt-0.5">
          Viết SKKN, đề tài KHKT, chuyên đề &amp; biện pháp GVG
        </p>
      </div>

      <div className="flex-1 p-2.5 flex flex-col justify-between gap-1.5">
        {SKKN_APPS.map((app) => (
          <a
            key={app.id}
            href={app.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-2.5 px-2 py-1.5 rounded-lg border border-blue-100/90 bg-slate-50/70 hover:bg-blue-50/90 hover:border-blue-300 hover:shadow-sm transition-all duration-200"
          >
            <div className="w-[62px] h-[44px] rounded-md overflow-hidden border border-slate-200/90 bg-white shrink-0">
              <img
                src={app.image}
                alt={app.title}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded leading-none ${app.tagClass}`}>
                  {app.tag}
                </span>
                <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-blue-600 shrink-0 transition-colors" />
              </div>
              <h4 className="mt-0.5 text-[12px] font-bold text-blue-950 group-hover:text-blue-700 leading-tight">
                {app.title}
              </h4>
              <p className="mt-0.5 text-[10.5px] text-slate-600 leading-snug">
                {app.description}
              </p>
            </div>
          </a>
        ))}
      </div>

      <div className="shrink-0 border-t border-blue-100 bg-blue-50/70 px-3 py-2">
        <a
          href="https://giaovienai.vercel.app/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 text-xs font-bold text-blue-700 hover:text-blue-900 transition-colors"
        >
          <span>Xem trọn bộ tại giaovienai.vercel.app</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>
    </div>
  );
};

export default SkknAppsPromo;
