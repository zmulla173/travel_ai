import React from 'react';
import {
  Check,
  Coffee,
  Compass,
  Droplets,
  Footprints,
  Landmark,
  Leaf,
  Mountain,
  Sparkles,
  Sun,
  Trees,
  Utensils,
} from 'lucide-react';
import { TRAVEL_INTEREST_OPTIONS } from '../../types/account';

interface InterestPickerProps {
  selected: string[];
  onToggle: (key: string) => void;
  disabled?: boolean;
}

const INTEREST_ICONS: Record<string, React.ReactNode> = {
  heritage: <Landmark className="w-5 h-5" />,
  temples: <Sparkles className="w-5 h-5" />,
  hills: <Mountain className="w-5 h-5" />,
  waterfalls: <Droplets className="w-5 h-5" />,
  beaches: <Sun className="w-5 h-5" />,
  wildlife: <Trees className="w-5 h-5" />,
  coffee: <Coffee className="w-5 h-5" />,
  food: <Utensils className="w-5 h-5" />,
  trekking: <Footprints className="w-5 h-5" />,
  wellness: <Leaf className="w-5 h-5" />,
};

export function InterestPicker({ selected, onToggle, disabled }: InterestPickerProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {TRAVEL_INTEREST_OPTIONS.map((opt) => {
        const active = selected.includes(opt.key);
        return (
          <button
            key={opt.key}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onToggle(opt.key)}
            className={`group relative h-24 rounded-2xl overflow-hidden text-left p-3 flex flex-col justify-between transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D] disabled:opacity-50 ${
              active
                ? 'ring-2 ring-[#C5A46D] ring-offset-2 ring-offset-[#F6F0E5] dark:ring-offset-[#171612] scale-[1.01]'
                : 'hover:scale-[1.02] opacity-90 hover:opacity-100'
            }`}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${opt.gradient}`} />
            <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />

            <div className="relative flex items-start justify-between text-white">
              <span className="p-1.5 rounded-lg bg-white/15 backdrop-blur-xs">
                {INTEREST_ICONS[opt.key] || <Compass className="w-5 h-5" />}
              </span>
              {active && (
                <span className="w-5 h-5 rounded-full bg-[#C5A46D] text-[#171612] flex items-center justify-center shadow-xs">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
            </div>

            <div className="relative text-white">
              <div className="text-xs font-bold leading-tight">{opt.label}</div>
              <div className="text-[10px] text-white/80 leading-tight truncate">{opt.subtitle}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
