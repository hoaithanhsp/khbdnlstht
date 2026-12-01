import React, { useState, useEffect } from 'react';
import { Subject } from '../types';

interface LessonFormProps {
  subject: Subject | string;
  setSubject: (val: Subject | string) => void;
  grade: number | string;
  setGrade: (val: number | string) => void;
}

const standardSubjects = Object.values(Subject).filter(s => s !== Subject.OTHER);

const LessonForm: React.FC<LessonFormProps> = ({
  subject,
  setSubject,
  grade,
  setGrade,
}) => {
  // Mode selection state for Subject dropdown
  const isCustomSubjectInitial = typeof subject === 'string' && (!standardSubjects.includes(subject as any) || subject === Subject.OTHER);
  const [subjectMode, setSubjectMode] = useState<string>(
    isCustomSubjectInitial ? Subject.OTHER : subject
  );
  const [customSubjectText, setCustomSubjectText] = useState<string>(
    isCustomSubjectInitial && subject !== Subject.OTHER ? subject : ""
  );

  // Mode selection state for Grade dropdown
  const isPreschoolInitial = typeof grade === 'string' && String(grade).toLowerCase().includes('mầm non');
  const [gradeMode, setGradeMode] = useState<string>(
    isPreschoolInitial ? "MAM_NON" : String(grade)
  );
  const [customGradeText, setCustomGradeText] = useState<string>(
    isPreschoolInitial
      ? String(grade).replace(/^Mầm non\s*\((.*)\)$/i, '$1').replace(/^Mầm non\s*-\s*/i, '').replace(/^Mầm non/i, '').trim()
      : ""
  );

  // Sync state if props change externally
  useEffect(() => {
    if (typeof subject === 'string' && !standardSubjects.includes(subject as any)) {
      setSubjectMode(Subject.OTHER);
      setCustomSubjectText(subject === Subject.OTHER ? "" : subject);
    } else {
      setSubjectMode(subject);
    }
  }, [subject]);

  useEffect(() => {
    if (typeof grade === 'string' && String(grade).toLowerCase().includes('mầm non')) {
      setGradeMode("MAM_NON");
      const extracted = String(grade).replace(/^Mầm non\s*\((.*)\)$/i, '$1').replace(/^Mầm non\s*-\s*/i, '').replace(/^Mầm non/i, '').trim();
      setCustomGradeText(extracted);
    } else {
      setGradeMode(String(grade));
    }
  }, [grade]);

  // Handle Subject Select
  const handleSubjectSelect = (val: string) => {
    setSubjectMode(val);
    if (val === Subject.OTHER) {
      setSubject(customSubjectText.trim() || Subject.OTHER);
    } else {
      setSubject(val as Subject);
    }
  };

  // Handle Custom Subject Input
  const handleCustomSubjectChange = (val: string) => {
    setCustomSubjectText(val);
    setSubject(val.trim() || Subject.OTHER);
  };

  // Handle Grade Select
  const handleGradeSelect = (val: string) => {
    setGradeMode(val);
    if (val === "MAM_NON") {
      const formatted = customGradeText.trim()
        ? `Mầm non (${customGradeText.trim()})`
        : "Mầm non";
      setGrade(formatted);
    } else {
      setGrade(Number(val));
    }
  };

  // Handle Custom Grade Input
  const handleCustomGradeChange = (val: string) => {
    setCustomGradeText(val);
    const formatted = val.trim()
      ? `Mầm non (${val.trim()})`
      : "Mầm non";
    setGrade(formatted);
  };

  return (
    <div className="h-full bg-white p-6 rounded-xl shadow-sm border border-blue-100 flex flex-col justify-center">
      <div className="flex items-center mb-4">
        <div className="h-8 w-1 bg-blue-600 rounded-full mr-3"></div>
        <h2 className="text-lg font-semibold text-blue-900">Thông tin Kế hoạch bài dạy</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Subject */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">
            Môn học <span className="text-red-500 font-bold">*</span>
          </label>
          <select
            value={subjectMode}
            onChange={(e) => handleSubjectSelect(e.target.value)}
            className="block w-full rounded-lg border-slate-200 bg-slate-50 border p-2.5 text-slate-700 focus:border-blue-500 focus:ring-blue-500 transition-colors font-medium"
          >
            {standardSubjects.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
            <option value={Subject.OTHER}>✨ Môn học khác...</option>
          </select>

          {/* Input cho Môn học khác */}
          {subjectMode === Subject.OTHER && (
            <div className="mt-2.5 space-y-1 animate-fade-in">
              <label className="block text-xs font-medium text-blue-800">
                Tên môn học cụ thể <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="text"
                value={customSubjectText}
                onChange={(e) => handleCustomSubjectChange(e.target.value)}
                placeholder="Nhập tên môn học (ví dụ: Mỹ Thuật, Âm Nhạc, Kỹ Năng Sống...)"
                className="block w-full rounded-lg border-blue-300 bg-blue-50/50 p-2.5 text-slate-800 focus:border-blue-500 focus:ring-blue-500 text-sm transition-all shadow-sm"
                required
              />
              <p className="text-[11px] text-blue-600 font-medium">
                💡 Giáo viên tự nhập tên môn học chưa có sẵn trong danh sách.
              </p>
            </div>
          )}
        </div>

        {/* Grade */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700">
            Khối lớp <span className="text-red-500 font-bold">*</span>
          </label>
          <select
            value={gradeMode}
            onChange={(e) => handleGradeSelect(e.target.value)}
            className="block w-full rounded-lg border-slate-200 bg-slate-50 border p-2.5 text-slate-700 focus:border-blue-500 focus:ring-blue-500 transition-colors font-medium"
          >
            <option value="MAM_NON">👶 Mầm non</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
              <option key={g} value={g}>Lớp {g}</option>
            ))}
          </select>

          {/* Input cho Mầm non */}
          {gradeMode === "MAM_NON" && (
            <div className="mt-2.5 space-y-1 animate-fade-in">
              <label className="block text-xs font-medium text-blue-800">
                Nhập lớp hoặc độ tuổi (Mầm non) <span className="text-red-500 font-bold">*</span>
              </label>
              <input
                type="text"
                value={customGradeText}
                onChange={(e) => handleCustomGradeChange(e.target.value)}
                placeholder="Nhập tên lớp hoặc tuổi (ví dụ: Mẫu giáo lớn 5-6 tuổi, Lớp Chồi, Nhà trẻ...)"
                className="block w-full rounded-lg border-blue-300 bg-blue-50/50 p-2.5 text-slate-800 focus:border-blue-500 focus:ring-blue-500 text-sm transition-all shadow-sm"
                required
              />
              <p className="text-[11px] text-blue-600 font-medium">
                💡 Nhập lớp cụ thể (ví dụ: Lớp Lá, Lớp Chồi) hoặc độ tuổi để AI thiết kế đúng bối cảnh.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LessonForm;
