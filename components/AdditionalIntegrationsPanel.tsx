import React from 'react';
import {
  AlertTriangle,
  CloudSun,
  Flag,
  Info,
  Scale,
  Shield,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  type AdditionalIntegratedContentId,
  type AdditionalIntegrationOptions,
  type IntegrationLevelCode,
  type Subject,
} from '../types';
import {
  INTEGRATED_CONTENT_DEFINITIONS,
  type IntegratedContentDefinition,
  evaluateIntegrationSuitability,
} from '../services/integratedContents';

interface AdditionalIntegrationsPanelProps {
  subject: Subject | string;
  grade: number | string;
  includeAICompetence: boolean;
  includeInclusionCompetence: boolean;
  value: AdditionalIntegrationOptions;
  onChange: (next: AdditionalIntegrationOptions) => void;
}

interface CardVisualStyle {
  cardBg: string;
  cardHover: string;
  cardBorder: string;
  checkboxClass: string;
  titleColor: string;
  subtitleColor: string;
  subPanelBorder: string;
  subItemHover: string;
  iconColor: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}

const CARD_VISUAL_STYLES: Record<AdditionalIntegratedContentId, CardVisualStyle> = {
  atm: {
    cardBg: 'bg-cyan-50/85',
    cardHover: 'hover:bg-cyan-100/80',
    cardBorder: 'border-cyan-200',
    checkboxClass: 'text-cyan-700 border-cyan-400 focus:ring-cyan-500',
    titleColor: 'text-cyan-950',
    subtitleColor: 'text-cyan-800',
    subPanelBorder: 'border-cyan-200',
    subItemHover: 'hover:bg-cyan-50',
    iconColor: 'text-cyan-700',
    Icon: ShieldCheck,
  },
  hcm: {
    cardBg: 'bg-amber-50/85',
    cardHover: 'hover:bg-amber-100/80',
    cardBorder: 'border-amber-200',
    checkboxClass: 'text-amber-700 border-amber-400 focus:ring-amber-500',
    titleColor: 'text-amber-950',
    subtitleColor: 'text-amber-800',
    subPanelBorder: 'border-amber-200',
    subItemHover: 'hover:bg-amber-50',
    iconColor: 'text-amber-700',
    Icon: Star,
  },
  lcpctn: {
    cardBg: 'bg-indigo-50/85',
    cardHover: 'hover:bg-indigo-100/80',
    cardBorder: 'border-indigo-200',
    checkboxClass: 'text-indigo-700 border-indigo-400 focus:ring-indigo-500',
    titleColor: 'text-indigo-950',
    subtitleColor: 'text-indigo-800',
    subPanelBorder: 'border-indigo-200',
    subItemHover: 'hover:bg-indigo-50',
    iconColor: 'text-indigo-700',
    Icon: Scale,
  },
  bdkh: {
    cardBg: 'bg-teal-50/85',
    cardHover: 'hover:bg-teal-100/80',
    cardBorder: 'border-teal-200',
    checkboxClass: 'text-teal-700 border-teal-400 focus:ring-teal-500',
    titleColor: 'text-teal-950',
    subtitleColor: 'text-teal-800',
    subPanelBorder: 'border-teal-200',
    subItemHover: 'hover:bg-teal-50',
    iconColor: 'text-teal-700',
    Icon: CloudSun,
  },
  gdqpan: {
    cardBg: 'bg-lime-50/85',
    cardHover: 'hover:bg-lime-100/80',
    cardBorder: 'border-lime-300',
    checkboxClass: 'text-lime-800 border-lime-500 focus:ring-lime-600',
    titleColor: 'text-lime-950',
    subtitleColor: 'text-lime-800',
    subPanelBorder: 'border-lime-300',
    subItemHover: 'hover:bg-lime-50',
    iconColor: 'text-lime-800',
    Icon: Shield,
  },
  ltcm: {
    cardBg: 'bg-pink-50/85',
    cardHover: 'hover:bg-pink-100/80',
    cardBorder: 'border-pink-200',
    checkboxClass: 'text-pink-700 border-pink-400 focus:ring-pink-500',
    titleColor: 'text-pink-950',
    subtitleColor: 'text-pink-800',
    subPanelBorder: 'border-pink-200',
    subItemHover: 'hover:bg-pink-50',
    iconColor: 'text-pink-700',
    Icon: Flag,
  },
};

const LEVEL_BADGE_CLASSES: Record<IntegrationLevelCode, string> = {
  A: 'bg-blue-100 text-blue-800 border-blue-200',
  NC: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  B: 'bg-sky-100 text-sky-800 border-sky-200',
  'B*': 'bg-purple-100 text-purple-800 border-purple-200',
  C: 'bg-amber-100 text-amber-900 border-amber-300',
};

function isContentChecked(id: AdditionalIntegratedContentId, opts: AdditionalIntegrationOptions): boolean {
  switch (id) {
    case 'atm':
      return Boolean(opts.includeCyberSafety);
    case 'hcm':
      return Boolean(opts.includeHoChiMinh);
    case 'lcpctn':
      return Boolean(opts.includeIntegrity);
    case 'bdkh':
      return Boolean(opts.includeClimateChange);
    case 'gdqpan':
      return Boolean(opts.includeNationalDefense);
    case 'ltcm':
      return Boolean(opts.includeRevolutionaryIdeals);
  }
}

function getSubSelections(id: AdditionalIntegratedContentId, opts: AdditionalIntegrationOptions): string[] {
  switch (id) {
    case 'atm':
      return opts.cyberSafetyTopics || [];
    case 'hcm':
      return opts.hoChiMinhStrands || [];
    case 'lcpctn':
      return opts.integrityStrands || [];
    case 'bdkh':
      return opts.climateChangeThemes || [];
    case 'gdqpan':
      return opts.nationalDefenseThemes || [];
    case 'ltcm':
      return opts.revolutionaryIdealsThemes || [];
  }
}

function updateContentToggle(
  id: AdditionalIntegratedContentId,
  checked: boolean,
  opts: AdditionalIntegrationOptions
): AdditionalIntegrationOptions {
  switch (id) {
    case 'atm':
      return { ...opts, includeCyberSafety: checked, cyberSafetyTopics: checked ? opts.cyberSafetyTopics : [] };
    case 'hcm':
      return { ...opts, includeHoChiMinh: checked, hoChiMinhStrands: checked ? opts.hoChiMinhStrands : [] };
    case 'lcpctn':
      return { ...opts, includeIntegrity: checked, integrityStrands: checked ? opts.integrityStrands : [] };
    case 'bdkh':
      return { ...opts, includeClimateChange: checked, climateChangeThemes: checked ? opts.climateChangeThemes : [] };
    case 'gdqpan':
      return { ...opts, includeNationalDefense: checked, nationalDefenseThemes: checked ? opts.nationalDefenseThemes : [] };
    case 'ltcm':
      return {
        ...opts,
        includeRevolutionaryIdeals: checked,
        revolutionaryIdealsThemes: checked ? opts.revolutionaryIdealsThemes : [],
      };
  }
}

function updateSubSelections(
  id: AdditionalIntegratedContentId,
  nextList: string[],
  opts: AdditionalIntegrationOptions
): AdditionalIntegrationOptions {
  switch (id) {
    case 'atm':
      return { ...opts, cyberSafetyTopics: nextList };
    case 'hcm':
      return { ...opts, hoChiMinhStrands: nextList };
    case 'lcpctn':
      return { ...opts, integrityStrands: nextList };
    case 'bdkh':
      return { ...opts, climateChangeThemes: nextList };
    case 'gdqpan':
      return { ...opts, nationalDefenseThemes: nextList };
    case 'ltcm':
      return { ...opts, revolutionaryIdealsThemes: nextList };
  }
}

const AdditionalIntegrationsPanel: React.FC<AdditionalIntegrationsPanelProps> = ({
  subject,
  grade,
  includeAICompetence,
  value,
  onChange,
}) => {
  // Đếm tổng số nội dung Mức B đang bật (tính cả Giáo dục AI nếu đang bật)
  let levelBCount = includeAICompetence ? 1 : 0;
  const checkedLevelCWarnings: Array<{ def: IntegratedContentDefinition; warning: string }> = [];
  let anyAdditionalChecked = false;

  for (const def of INTEGRATED_CONTENT_DEFINITIONS) {
    if (isContentChecked(def.id, value)) {
      anyAdditionalChecked = true;
      const suit = evaluateIntegrationSuitability(def.id, grade, subject);
      if (suit.level === 'B') {
        levelBCount += 1;
      } else if (suit.level === 'C' && suit.warning) {
        checkedLevelCWarnings.push({ def, warning: suit.warning });
      }
    }
  }

  return (
    <div className="space-y-2.5">
      {/* Dải tiêu đề phân nhóm 6 nội dung bổ sung trong Hồ sơ 9 nội dung tích hợp */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Bổ sung khung 9 nội dung giáo dục tích hợp (Bộ GD&amp;ĐT)
        </span>
        <span className="text-[11px] font-medium text-slate-500">
          Khuyến nghị: mỗi bài chọn tối đa 1–2 nội dung Mức B có địa chỉ tự nhiên
        </span>
      </div>

      {/* Cảnh báo nhẹ khi giáo viên tích chọn trên 2 nội dung Mức B cùng lúc */}
      {levelBCount > 2 && (
        <div
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-start gap-2"
          role="status"
        >
          <Info size={15} className="text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Lưu ý nghiệp vụ ({levelBCount} nội dung Mức B đang chọn):</span> Các văn bản
            CV 3456, CV 5588, CV 6206, QĐ 2995 và QĐ 2907 đều yêu cầu tích hợp theo địa chỉ tự nhiên, tránh dàn trải, quá
            tải hoặc hình thức. Mỗi bài dạy thường chỉ nên chọn tối đa <strong>1–2 nội dung Mức B</strong> phù hợp nhất.
          </div>
        </div>
      )}

      {/* Cảnh báo pháp lý khi chọn nội dung thuộc Mức C của môn/cấp hiện tại */}
      {checkedLevelCWarnings.map(({ def, warning }) => (
        <div
          key={def.id}
          className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-950 flex items-start gap-2"
          role="alert"
        >
          <AlertTriangle size={15} className="text-orange-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Cảnh báo căn cứ pháp lý ({def.shortTitle}):</span> {warning}
          </div>
        </div>
      ))}

      {/* Danh sách 6 nội dung tích hợp bổ sung */}
      {INTEGRATED_CONTENT_DEFINITIONS.map((def) => {
        const style = CARD_VISUAL_STYLES[def.id];
        const Icon = style.Icon;
        const checked = isContentChecked(def.id, value);
        const selectedSubs = getSubSelections(def.id, value);
        const suitability = evaluateIntegrationSuitability(def.id, grade, subject);

        return (
          <div key={def.id} className="space-y-1.5">
            <label
              className={`flex items-start space-x-3 cursor-pointer p-3 rounded-lg transition-colors border ${style.cardBg} ${style.cardHover} ${style.cardBorder}`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(updateContentToggle(def.id, e.target.checked, value))}
                className={`w-5 h-5 mt-0.5 rounded ${style.checkboxClass}`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon size={17} className={`shrink-0 ${style.iconColor}`} />
                    <span className={`text-sm font-medium leading-snug ${style.titleColor}`}>{def.title}</span>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${LEVEL_BADGE_CLASSES[suitability.level]}`}
                  >
                    {suitability.badgeText}
                  </span>
                </div>
                <p className={`text-xs mt-1 leading-relaxed ${style.subtitleColor}`}>{def.subtitle}</p>
              </div>
            </label>

            {checked && (
              <div className={`ml-8 rounded-lg border ${style.subPanelBorder} bg-white p-3 space-y-2`}>
                <div className="rounded-md bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-xs text-slate-700 space-y-1">
                  <div>
                    <span className="font-semibold text-slate-900">Căn cứ áp dụng:</span> {suitability.legalBasis}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Địa chỉ tự nhiên gợi ý:</span>{' '}
                    {suitability.naturalAddresses}
                  </div>
                </div>

                <p className={`text-xs font-semibold ${style.titleColor}`}>{def.subOptionsLabel}</p>
                <div className="space-y-1">
                  {def.subOptions.map((sub) => {
                    const subChecked = selectedSubs.includes(sub.id);
                    return (
                      <label
                        key={sub.id}
                        className={`flex items-start space-x-2 cursor-pointer text-xs sm:text-[13px] rounded px-2 py-1.5 transition-colors ${style.subItemHover}`}
                      >
                        <input
                          type="checkbox"
                          checked={subChecked}
                          onChange={(e) => {
                            const nextList = e.target.checked
                              ? [...selectedSubs, sub.id]
                              : selectedSubs.filter((item) => item !== sub.id);
                            onChange(updateSubSelections(def.id, nextList, value));
                          }}
                          className={`w-4 h-4 mt-0.5 rounded shrink-0 ${style.checkboxClass}`}
                        />
                        <span className="text-slate-800 leading-snug">
                          <strong className={style.titleColor}>{sub.codeLabel} — {sub.title}:</strong>{' '}
                          <span className="text-slate-600">{sub.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Ô nhập địa chỉ / ghi chú từ Kế hoạch môn học của Tổ chuyên môn (tùy chọn) */}
      {anyAdditionalChecked && (
        <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
          <label htmlFor="integration-address-note" className="block text-xs font-semibold text-sky-950 mb-1">
            Địa chỉ tích hợp cụ thể theo Kế hoạch môn học của Tổ chuyên môn (không bắt buộc):
          </label>
          <input
            id="integration-address-note"
            type="text"
            value={value.integrationAddressNote || ''}
            onChange={(e) => onChange({ ...value, integrationAddressNote: e.target.value })}
            placeholder="Ví dụ: Hoạt động Vận dụng bài toán lãi kép / Phân tích bảng số liệu lượng mưa địa phương..."
            className="w-full rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-700 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-200"
          />
        </div>
      )}
    </div>
  );
};

export default AdditionalIntegrationsPanel;
