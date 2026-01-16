import React from 'react';
import { MANUAL_CONTENT } from '../tips';

const AdviceCenter: React.FC = () => {
    return (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm prose prose-slate prose-lg max-w-none">
             <div dangerouslySetInnerHTML={{ 
                __html: MANUAL_CONTENT
                    .replace(/^# (.*$)/gim, '<h1 class="text-3xl font-bold mb-6 text-emerald-950 border-b border-slate-100 pb-2">$1</h1>')
                    .replace(/^## (.*$)/gim, '<h2 class="text-2xl font-bold mt-8 mb-4 text-emerald-700">$1</h2>')
                    .replace(/^\- (.*$)/gim, '<li class="ml-4 text-slate-600 mb-1 list-disc">$1</li>')
                    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-emerald-900 font-bold">$1</strong>')
                    .replace(/\n/g, '<br />')
            }} />
        </div>
    );
};

export default AdviceCenter;