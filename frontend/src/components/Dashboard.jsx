import React, { useEffect, useState } from 'react';
import { Scale, FileText, Activity, AlertTriangle, ChevronRight, Gavel, Search, ShieldCheck, Zap, TrendingUp, History } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import { motion, AnimatePresence } from 'framer-motion';
import { buildPredictionDashboard } from '@/lib/clientWorkflows';

const LEGAL_SECTIONS = [
    'Section 138 NI Act',
    'Section 420 IPC',
    'IBC 2016',
    'Contract Act',
    'PMLA',
    'Arbitration Act'
];

const SECTIONS = {
    INPUT: 'input',
    LOADING: 'loading',
    RESULTS: 'results'
};

export default function Dashboard() {
    const [formData, setFormData] = useState({
        description: '',
        court: 'Delhi High Court',
        judge: '',
        sections: []
    });

    const [currentStep, setCurrentStep] = useState(SECTIONS.INPUT);
    const [results, setResults] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, [currentStep]);

    const toggleSection = (sec) => {
        setFormData(prev => ({
            ...prev,
            sections: prev.sections.includes(sec)
                ? prev.sections.filter(s => s !== sec)
                : [...prev.sections, sec]
        }));
    };

    const handleAnalyze = async () => {
        if (!formData.description.trim()) return;
        setCurrentStep(SECTIONS.LOADING);
        setError(null);

        try {
            const response = await buildPredictionDashboard(formData);
            setResults(response);
            setCurrentStep(SECTIONS.RESULTS);
        } catch (err) {
            console.error('Analysis error:', err);
            setError(err.message || 'Failed to analyze the matter.');
            setCurrentStep(SECTIONS.INPUT);
        }
    };

    const handleReset = () => {
        setCurrentStep(SECTIONS.INPUT);
        setResults(null);
        setError(null);
        setFormData({ description: '', court: 'Delhi High Court', judge: '', sections: [] });
    };

    return (
        <div className="w-full max-w-5xl mx-auto py-12 px-6 lg:px-8 min-h-screen relative z-10 pb-32">
            <div className="mb-12 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-nyaya-border pb-8">
                <div>
                    <h1 className="text-4xl font-black text-nyaya-text tracking-tight mb-3">Precedent Engine</h1>
                    <p className="text-nyaya-muted font-medium max-w-2xl text-[16px] leading-relaxed">Analyze a fact pattern against the local legal knowledge base and your uploaded references. If you have an active frontend AI key, the summary becomes richer and more structured.</p>
                </div>
                {currentStep === SECTIONS.RESULTS && (
                    <button onClick={handleReset} className="px-6 py-3 bg-nyaya-surface border border-nyaya-border rounded-xl text-nyaya-text font-bold text-sm shadow-sm hover:bg-nyaya-bg transition-colors whitespace-nowrap">
                        New Analysis
                    </button>
                )}
            </div>

            <AnimatePresence mode="wait">
                {currentStep === SECTIONS.INPUT && (
                    <motion.div key="input" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-10">
                        {!formData.description && !error && (
                            <div className="flex flex-col items-center justify-center text-center py-12 animate-in fade-in">
                                <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-6 shadow-sm border border-indigo-100">
                                    <Scale size={32} />
                                </div>
                                <h2 className="text-xl font-bold text-nyaya-text mb-2">Prediction Dashboard</h2>
                                <p className="text-nyaya-muted max-w-sm">Run a local, browser-side matter analysis without depending on the backend.</p>
                            </div>
                        )}
                        {error && (
                            <div className="bg-rose-50 border border-rose-200 text-rose-700 px-6 py-4 rounded-2xl flex items-center justify-between shadow-sm">
                                <div className="flex items-center gap-3">
                                    <AlertTriangle size={20} className="text-rose-600" />
                                    <span className="font-bold text-[14px]">{error}</span>
                                </div>
                                <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-600">&times;</button>
                            </div>
                        )}

                        <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50/50 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
                            <h2 className="text-xl font-bold text-nyaya-text mb-8 flex items-center gap-3">
                                <FileText size={24} className="text-indigo-600" />
                                1. Describe the Matter
                            </h2>
                            <textarea
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                rows={8}
                                className="w-full p-6 rounded-2xl bg-nyaya-bg/50 border border-nyaya-border text-[16px] text-nyaya-text focus:outline-none focus:border-indigo-400 focus:ring-[4px] focus:ring-indigo-500/10 resize-none transition-all placeholder:text-nyaya-muted/60 custom-scrollbar leading-relaxed"
                                placeholder="Describe the dispute, timeline, documents, and relief you expect to pursue."
                            />
                            <div className="flex justify-end text-[13px] font-semibold text-nyaya-muted mt-3">{formData.description.length} characters</div>
                        </div>

                        <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm">
                            <h2 className="text-xl font-bold text-nyaya-text mb-8 flex items-center gap-3">
                                <Scale size={24} className="text-indigo-600" />
                                2. Jurisdiction & Context
                            </h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-3">
                                    <label className="text-[14px] font-bold text-nyaya-text tracking-wide">Forum</label>
                                    <div className="relative">
                                        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-nyaya-muted" />
                                        <select value={formData.court} onChange={(e) => setFormData({ ...formData, court: e.target.value })} className="w-full py-4 pl-12 pr-4 rounded-2xl bg-nyaya-bg/50 border border-nyaya-border text-[15px] font-medium text-nyaya-text focus:outline-none focus:border-indigo-400 focus:ring-[4px] focus:ring-indigo-500/10 transition-all appearance-none cursor-pointer">
                                            <option value="Supreme Court">Supreme Court of India</option>
                                            <option value="Delhi High Court">Delhi High Court</option>
                                            <option value="Bombay High Court">Bombay High Court</option>
                                            <option value="NCLT">National Company Law Tribunal</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="space-y-3">
                                    <label className="text-[14px] font-bold text-nyaya-text tracking-wide">Presiding Coram (Optional)</label>
                                    <input type="text" value={formData.judge} onChange={(e) => setFormData({ ...formData, judge: e.target.value })} placeholder="e.g. Justice D.Y. Chandrachud" className="w-full p-4 rounded-2xl bg-nyaya-bg/50 border border-nyaya-border text-[15px] font-medium text-nyaya-text focus:outline-none focus:border-indigo-400 focus:ring-[4px] focus:ring-indigo-500/10 transition-all placeholder:text-nyaya-muted/60" />
                                </div>
                            </div>

                            <div className="mt-10 space-y-4 border-t border-nyaya-border/50 pt-8">
                                <label className="text-[14px] font-bold text-nyaya-text tracking-wide flex items-center gap-2">
                                    Relevant Acts & Sections
                                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">{formData.sections.length} Selected</span>
                                </label>
                                <div className="flex flex-wrap gap-3">
                                    {LEGAL_SECTIONS.map(sec => (
                                        <button key={sec} onClick={() => toggleSection(sec)} className={`px-5 py-3 rounded-xl text-[14px] font-bold transition-all border ${formData.sections.includes(sec) ? 'bg-nyaya-text text-nyaya-surface border-nyaya-text shadow-md' : 'bg-nyaya-surface text-nyaya-muted border-nyaya-border hover:border-indigo-300 hover:text-indigo-600'}`}>
                                            {sec}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end pt-4">
                            <button onClick={handleAnalyze} disabled={!formData.description || formData.description.length < 10} className="px-10 py-5 bg-[#4F46E5] hover:bg-[#4338CA] text-white rounded-2xl font-black text-[16px] transition-all shadow-xl hover:shadow-2xl hover:-translate-y-1 active:scale-95 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-3 w-full md:w-auto min-w-[300px]">
                                <Zap size={20} />
                                <span>Run Engine Analysis</span>
                                <ChevronRight size={20} className="ml-2 opacity-50" />
                            </button>
                        </div>
                    </motion.div>
                )}

                {currentStep === SECTIONS.LOADING && (
                    <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
                        <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm space-y-4 animate-pulse">
                            <div className="h-4 w-32 bg-nyaya-border rounded-full" />
                            <div className="h-8 w-56 bg-nyaya-border rounded-full" />
                            <div className="h-4 w-full bg-nyaya-border rounded-full" />
                            <div className="h-4 w-4/5 bg-nyaya-border rounded-full" />
                        </div>
                        <div className="grid grid-cols-3 gap-6">
                            {[...Array(3)].map((_, i) => <div key={i} className="bg-nyaya-surface border border-nyaya-border rounded-2xl p-6 animate-pulse h-28" />)}
                        </div>
                    </motion.div>
                )}

                {currentStep === SECTIONS.RESULTS && results && (
                    <motion.div key="results" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
                        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 flex items-center justify-between shadow-sm gap-6">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center">
                                    <ShieldCheck size={24} className="text-emerald-600" />
                                </div>
                                <div>
                                    <h3 className="text-[16px] font-black text-emerald-900 leading-tight">Analysis Complete</h3>
                                    <p className="text-[14px] font-semibold text-emerald-700/80">{results.summary}</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className="block text-3xl font-black text-emerald-600 leading-none">{results.cases.length}</span>
                                <span className="text-[12px] font-bold text-emerald-700/60 uppercase tracking-widest">Matches</span>
                            </div>
                        </div>

                        <section className="space-y-6">
                            <h2 className="text-2xl font-black text-nyaya-text flex items-center gap-3">
                                <TrendingUp size={24} className="text-indigo-600" />
                                1. Matter Outlook
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm flex flex-col items-center">
                                    <h3 className="text-[16px] font-bold text-nyaya-text mb-8 w-full">Outcome Distribution</h3>
                                    <div className="h-64 relative flex items-center justify-center w-full mb-8">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie data={results.analytics.outcomes} cx="50%" cy="50%" innerRadius={80} outerRadius={110} paddingAngle={4} dataKey="value" stroke="none" cornerRadius={8}>
                                                    {results.analytics.outcomes.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                                                </Pie>
                                                <Tooltip formatter={(value) => `${value}%`} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                            <span className="text-5xl font-black text-nyaya-text mb-2">{results.analytics.winRate}%</span>
                                            <span className="text-[12px] uppercase tracking-widest font-bold text-nyaya-muted">Support Score</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-center gap-6 w-full pt-6 border-t border-nyaya-border/50">
                                        {results.analytics.outcomes.map(item => (
                                            <div key={item.name} className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full shadow-sm" style={{ backgroundColor: item.color }}></div>
                                                <span className="text-[14px] font-bold text-nyaya-text">{item.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm flex flex-col gap-6">
                                    <div className="p-6 bg-nyaya-bg/50 rounded-2xl border border-nyaya-border/50">
                                        <div className="text-[13px] font-bold text-nyaya-muted uppercase tracking-wider mb-3">Average Resolution Time</div>
                                        <div className="text-3xl font-black text-nyaya-text">{results.analytics.avgDuration}</div>
                                    </div>
                                    <div className="p-6 bg-nyaya-bg/50 rounded-2xl border border-nyaya-border/50">
                                        <div className="text-[13px] font-bold text-nyaya-muted uppercase tracking-wider mb-3">Forum / Coram Tendency</div>
                                        <div className="text-2xl font-black text-nyaya-text">{results.analytics.judgeTendency}</div>
                                        <p className="text-[13px] font-medium text-nyaya-muted mt-3">This is a planning signal derived from the local matter analysis, not a prediction of any individual judge.</p>
                                    </div>
                                    {results.explanation?.confidence_band && (
                                        <div className="p-6 bg-nyaya-bg/50 rounded-2xl border border-nyaya-border/50">
                                            <div className="text-[13px] font-bold text-nyaya-muted uppercase tracking-wider mb-3">Confidence Band</div>
                                            <div className="text-2xl font-black text-nyaya-text">{Math.round(results.explanation.confidence_band.low * 100)}% - {Math.round(results.explanation.confidence_band.high * 100)}%</div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>

                        {results.explanation?.top_features?.length > 0 && (
                            <section className="space-y-6">
                                <h2 className="text-2xl font-black text-nyaya-text flex items-center gap-3">
                                    <Activity size={24} className="text-indigo-600" />
                                    2. Why the engine leans this way
                                </h2>
                                <div className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-10 shadow-sm">
                                    <ResponsiveContainer width="100%" height={260}>
                                        <BarChart data={results.explanation.top_features} layout="vertical" margin={{ top: 5, right: 20, left: 30, bottom: 5 }}>
                                            <XAxis type="number" />
                                            <YAxis dataKey="feature" type="category" width={140} tick={{ fontSize: 12 }} />
                                            <Tooltip cursor={{ fill: '#f8fafc' }} />
                                            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                                                {results.explanation.top_features.map((entry, index) => <Cell key={index} fill={entry.direction === 'positive' ? '#4F46E5' : '#E11D48'} />)}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </section>
                        )}

                        <section className="space-y-6">
                            <h2 className="text-2xl font-black text-nyaya-text flex items-center gap-3">
                                <History size={24} className="text-indigo-600" />
                                3. Comparable Authorities & References
                            </h2>
                            <div className="space-y-6">
                                {results.cases.map(item => (
                                    <div key={item.id} className="bg-nyaya-surface border border-nyaya-border rounded-[2rem] p-8 shadow-sm hover:shadow-lg transition-all duration-300 relative group overflow-hidden">
                                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8 border-b border-nyaya-border pb-6">
                                            <div className="space-y-2">
                                                <h3 className="text-xl font-black text-nyaya-text leading-tight group-hover:text-indigo-600 transition-colors">{item.name}</h3>
                                                <div className="flex flex-wrap items-center gap-4 text-[14px] font-bold text-nyaya-muted">
                                                    <span className="flex items-center gap-1.5"><Gavel size={16} /> {item.court}</span>
                                                    <span>{item.year}</span>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-start md:items-end gap-3">
                                                <span className="text-[14px] font-black text-indigo-800">{item.match}% Match</span>
                                                <span className={`px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-widest border ${item.outcome === 'Allowance' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : item.outcome === 'Dismissal' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`}>{item.outcome}</span>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                                            <div className="bg-nyaya-bg/60 rounded-2xl p-5 border border-nyaya-border/50">
                                                <div className="text-[12px] font-black uppercase tracking-[0.16em] text-nyaya-muted mb-2">Fact Similarity</div>
                                                <div className="text-[16px] font-black text-nyaya-text">{item.factSimilarity}</div>
                                            </div>
                                            <div className="bg-nyaya-bg/60 rounded-2xl p-5 border border-nyaya-border/50">
                                                <div className="text-[12px] font-black uppercase tracking-[0.16em] text-nyaya-muted mb-2">Legal Similarity</div>
                                                <div className="text-[16px] font-black text-nyaya-text">{item.legalSimilarity}</div>
                                            </div>
                                            <div className="bg-nyaya-bg/60 rounded-2xl p-5 border border-nyaya-border/50">
                                                <div className="text-[12px] font-black uppercase tracking-[0.16em] text-nyaya-muted mb-2">Tags</div>
                                                <div className="flex flex-wrap gap-2 mt-3">{item.tags.map(tag => <span key={tag} className="px-2 py-1 bg-white border border-nyaya-border rounded-lg text-[11px] font-bold text-nyaya-text">{tag}</span>)}</div>
                                            </div>
                                        </div>
                                        <div className="bg-nyaya-bg rounded-2xl p-6 border border-nyaya-border/60 text-[15px] leading-relaxed text-nyaya-muted font-medium mb-6">
                                            "{item.reason}"
                                        </div>
                                        {item.url && (
                                            <a 
                                                href={item.url} 
                                                target="_blank" 
                                                rel="noopener noreferrer" 
                                                className="inline-flex items-center gap-2 text-[12px] font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-800 transition-colors"
                                            >
                                                View Case on Indian Kanoon
                                                <ChevronRight size={14} />
                                            </a>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
