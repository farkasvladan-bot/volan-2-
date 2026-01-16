import React from 'react';
import { UserTier } from '../types';

interface DevPanelProps {
  currentTier: UserTier;
  setTier: (tier: UserTier) => void;
}

const DevPanel: React.FC<DevPanelProps> = ({ currentTier, setTier }) => {
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gray-900 bg-opacity-80 backdrop-blur-sm text-white p-2 z-50 flex items-center justify-center space-x-4 shadow-lg border-t border-sky-500/30">
      <span className="font-bold text-sm text-sky-400 mr-4">DEV MODE</span>
      <div className="flex space-x-2">
        {Object.values(UserTier).map(tier => (
          <button
            key={tier}
            onClick={() => setTier(tier)}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
              currentTier === tier
                ? 'bg-sky-500 text-white'
                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
            }`}
          >
            {tier}
          </button>
        ))}
      </div>
    </div>
  );
};

export default DevPanel;
