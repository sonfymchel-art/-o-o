import React from 'react';
import { motion } from 'motion/react';
import { Users, MonitorSmartphone, Globe, Sparkles } from 'lucide-react';
import { ScreenState } from '../types';
import { Logo } from './Logo';

export default function MainMenu({ onSelectMode }: { onSelectMode: (mode: ScreenState) => void }) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 w-full">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }} 
        animate={{ opacity: 1, scale: 1 }} 
        className="w-full max-w-md bg-white/90 backdrop-blur-sm border-4 border-white rounded-[32px] p-8 mb-12 relative shadow-xl flex flex-col"
      >
        <div className="text-center mt-2 mb-10 flex flex-col items-center justify-center">
          <Logo size="lg" />
          <p className="text-slate-500 font-bold tracking-wide uppercase text-xs mt-4">Klasik oyun, dijital eğlence.</p>
        </div>

        <div className="space-y-4">
          <button 
            onClick={() => onSelectMode('online_setup')}
            className="w-full flex items-center p-4 bg-[#F0EEFF] hover:bg-indigo-100 border-4 border-[#A29BFE] hover:border-[#6C5CE7] rounded-2xl transition-all group"
          >
            <div className="w-12 h-12 bg-white text-[#6C5CE7] rounded-xl flex items-center justify-center group-hover:scale-110 border-2 border-white transition-transform shadow-sm">
               <Globe size={24} />
            </div>
            <div className="ml-4 text-left">
              <h3 className="font-black text-slate-700 group-hover:text-[#6C5CE7] transition-colors uppercase">Online Oyna</h3>
              <p className="text-slate-500 text-[10px] font-black uppercase mt-1 opacity-80">(20 Kişiye Kadar)</p>
            </div>
          </button>

          <button 
            onClick={() => onSelectMode('local_setup')}
            className="w-full flex items-center p-4 bg-[#FFF0F4] hover:bg-pink-100 border-4 border-[#FD79A8] hover:border-[#FF7675] rounded-2xl transition-all group mt-4 hover:shadow-sm"
          >
            <div className="w-12 h-12 bg-white text-[#FF7675] rounded-xl flex items-center justify-center group-hover:scale-110 border-2 border-white transition-transform shadow-sm">
               <MonitorSmartphone size={24} />
            </div>
            <div className="ml-4 text-left">
              <h3 className="font-black text-slate-700 group-hover:text-[#FF7675] transition-colors uppercase">Yerel Mod</h3>
              <p className="text-slate-500 text-[10px] font-black uppercase mt-1 opacity-80">Tek cihazdan oynayın</p>
            </div>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
