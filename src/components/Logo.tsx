import React from 'react';
import { Sparkles } from 'lucide-react';

export const Logo = ({ size = "md" }: { size?: "sm" | "md" | "lg" }) => {
  const isSm = size === "sm";
  const isLg = size === "lg";
  return (
    <div className={`flex items-center ${isSm ? 'gap-1' : 'gap-2'}`}>
      <div className={`bg-[#6C5CE7] rounded-xl shadow-lg shadow-[#6C5CE7]/30 border-2 border-white flex items-center justify-center ${isSm ? 'p-1' : isLg ? 'p-3' : 'p-2'}`}>
        <Sparkles className={`text-white ${isSm ? 'w-4 h-4' : isLg ? 'w-8 h-8' : 'w-6 h-6'}`} />
      </div>
      <span className={`font-black text-[#2D3436] tracking-tight uppercase leading-none ${isSm ? 'text-lg' : isLg ? 'text-4xl' : 'text-2xl'}`}>
        İSİM<br/><span className="text-[#6C5CE7]">ŞEHİR</span>
      </span>
    </div>
  );
};
