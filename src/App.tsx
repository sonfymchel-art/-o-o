/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import MainMenu from './components/MainMenu';
import LocalMode from './components/LocalMode';
import OnlineMode from './components/OnlineMode';
import { ScreenState } from './types';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>("menu");

  return (
    <div className="min-h-screen bg-[#FFD93D] text-slate-800 font-sans selection:bg-[#6C5CE7]/30 overflow-auto flex flex-col items-center">
      {screen === "menu" && <MainMenu onSelectMode={setScreen} />}
      {screen.startsWith("local") && <LocalMode onBack={() => setScreen("menu")} />}
      {screen.startsWith("online") && <OnlineMode onBack={() => setScreen("menu")} />}
    </div>
  );
}
