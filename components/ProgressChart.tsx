import React, { useState, useMemo } from 'react';
import { CallRecord } from '../types';

interface ProgressChartProps {
    callHistory: CallRecord[];
}

interface Point {
    x: number;
    y: number;
    call: CallRecord;
}

const ChartIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z" />
    </svg>
);


const ProgressChart: React.FC<ProgressChartProps> = ({ callHistory }) => {
    const [activePoint, setActivePoint] = useState<Point | null>(null);

    const data = useMemo(() => {
        return callHistory.slice(0, 15).reverse();
    }, [callHistory]);

    if (data.length < 2) {
        return (
            <div className="bg-slate-800/30 backdrop-blur-sm rounded-2xl p-6 shadow-2xl ring-1 ring-white/10 flex flex-col items-center justify-center h-48 text-center">
                <ChartIcon className="w-12 h-12 text-slate-500 mb-2"/>
                <h3 className="text-lg font-bold text-sky-300">Sledujte svůj pokrok</h3>
                <p className="text-slate-400">Dokončete alespoň dva hovory a zde se zobrazí graf vašeho vývoje.</p>
            </div>
        );
    }
    
    const width = 500;
    const height = 150;
    const padding = { top: 20, right: 20, bottom: 20, left: 30 };

    // OPTIMIZATION P2: Memoize points calculation to avoid recalculating on every render
    const points: Point[] = useMemo(() => {
        return data.map((call, i) => {
            const score = call.analysis?.score ?? 0; // Use analysis score, not call.score
            // Handle single point: if only one call, center it horizontally
            const divisor = data.length > 1 ? (data.length - 1) : 1;
            const x = data.length === 1 
                ? padding.left + (width - padding.left - padding.right) / 2
                : padding.left + (i / divisor) * (width - padding.left - padding.right);
            return {
                x,
                y: padding.top + ((100 - score) / 100) * (height - padding.top - padding.bottom),
                call
            };
        });
    }, [data, width, height]);

    // OPTIMIZATION P2: Memoize pathD calculation
    const pathD = useMemo(() => {
        return points.length === 1
            ? `M ${points[0].x - 10} ${points[0].y} L ${points[0].x + 10} ${points[0].y}`
            : points.map((p, i) => i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`).join(' ');
    }, [points]);
    
    // OPTIMIZATION P2: Memoize areaPathD
    const areaPathD = useMemo(() => `${pathD} V ${height - padding.bottom} H ${padding.left} Z`, [pathD, height, padding]);
    
    const yAxisLabels = [0, 25, 50, 75, 100];

    return (
        <div className="relative bg-slate-800/30 backdrop-blur-sm rounded-2xl p-4 sm:p-6 shadow-2xl ring-1 ring-white/10">
             <h3 className="text-lg font-bold text-sky-300 mb-2 flex items-center">
                <ChartIcon className="w-6 h-6 mr-2"/>
                Vývoj skóre
            </h3>
            <div className="relative">
                <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" aria-labelledby="chart-title" role="img">
                    <title id="chart-title">Graf vývoje skóre posledních {data.length} hovorů.</title>
                    <defs>
                        <linearGradient id="line-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="#60a5fa" /> 
                            <stop offset="100%" stopColor="#3b82f6" />
                        </linearGradient>
                        <linearGradient id="area-gradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3"/>
                            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0"/>
                        </linearGradient>
                    </defs>

                    {/* Y-Axis and Grid Lines */}
                    {yAxisLabels.map(label => {
                        const y = padding.top + ((100 - label) / 100) * (height - padding.top - padding.bottom);
                        return (
                            <g key={label}>
                                <text x="10" y={y + 4} className="text-xs fill-slate-500 font-semibold">{label}</text>
                                <line
                                    x1={padding.left}
                                    x2={width - padding.right}
                                    y1={y}
                                    y2={y}
                                    className="stroke-slate-700/50"
                                    strokeWidth="1"
                                    strokeDasharray="2 4"
                                />
                            </g>
                        );
                    })}

                    {/* Area under the line */}
                    <path d={areaPathD} fill="url(#area-gradient)" />
                    
                    {/* The line */}
                    <path d={pathD} fill="none" stroke="url(#line-gradient)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

                    {/* Data points */}
                    {points.map((p, i) => (
                        <g key={i} onMouseEnter={() => setActivePoint(p)} onMouseLeave={() => setActivePoint(null)}>
                            <circle cx={p.x} cy={p.y} r="8" className="fill-transparent cursor-pointer" />
                            <circle
                                cx={p.x}
                                cy={p.y}
                                r="4"
                                className={`fill-blue-400 stroke-slate-800 transition-transform duration-200 ${activePoint === p ? 'scale-150' : ''}`}
                                strokeWidth="2"
                            />
                        </g>
                    ))}
                </svg>

                {/* Tooltip */}
                {activePoint && (
                    <div
                        className="absolute bg-slate-900/80 backdrop-blur-sm text-white text-xs rounded-lg p-2 shadow-lg ring-1 ring-white/10 pointer-events-none transition-opacity duration-200"
                        style={{
                            left: `${(activePoint.x / width) * 100}%`,
                            top: `${(activePoint.y / height) * 100}%`,
                            transform: `translate(-50%, -110%)`
                        }}
                    >
                        <p className="font-bold">{activePoint.call.analysis?.score ?? 0} bodů</p>
                        <p className="text-slate-300 whitespace-nowrap">{activePoint.call.config?.scenario?.title || 'Neznámý scénář'}</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProgressChart;
