import React, { useState } from 'react';
import { Clock, Calendar, FileText, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { extractTimelineFromText } from '@/lib/clientWorkflows';

export default function Chronology() {
    const [caseText, setCaseText] = useState('');
    const [loading, setLoading] = useState(false);
    const [timeline, setTimeline] = useState([]);
    const [message, setMessage] = useState('');
    const [error, setError] = useState(null);
    const [selectedEvent, setSelectedEvent] = useState(null);

    const handleGenerateTimeline = async () => {
        if (!caseText || caseText.trim().length < 50) {
            setError('Please enter at least 50 characters of case text.');
            return;
        }

        setLoading(true);
        setError(null);
        setTimeline([]);
        setMessage('');

        try {
            const result = extractTimelineFromText(caseText);
            setTimeline(result.events || []);
            setMessage(result.message || 'Timeline generated.');
            setSelectedEvent(result.events?.[0] || null);
        } catch (err) {
            setError(err.message || 'Failed to generate the chronology.');
        } finally {
            setLoading(false);
        }
    };

    const handleClear = () => {
        setCaseText('');
        setTimeline([]);
        setMessage('');
        setError(null);
        setSelectedEvent(null);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 relative z-10 w-full max-w-7xl mx-auto py-12 px-6">
            <div className="lg:col-span-1 space-y-6">
                <div className="bg-nyaya-surface border border-nyaya-border rounded-3xl p-8 relative overflow-hidden shadow-2xl">
                    <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-nyaya-accent/50 to-nyaya-primary/50"></div>

                    <h3 className="text-xl font-medium text-nyaya-text mb-8 flex items-center gap-3 relative z-10">
                        <div className="p-2 bg-nyaya-bg border border-nyaya-border rounded-xl">
                            <FileText className="text-nyaya-text" size={20} />
                        </div>
                        Case Document
                    </h3>

                    <textarea
                        value={caseText}
                        onChange={(e) => setCaseText(e.target.value)}
                        rows={16}
                        className="w-full px-5 py-4 rounded-2xl bg-nyaya-bg border border-nyaya-border text-nyaya-text placeholder-nyaya-muted/50 focus:outline-none focus:border-nyaya-primary/50 focus:ring-1 focus:ring-nyaya-primary/30 transition-all resize-none text-[15px] leading-relaxed shadow-inner relative z-10 custom-scrollbar"
                        placeholder="Paste a judgment, FIR, notice, or chronology with dates. The browser will extract events locally and sort them into a usable timeline."
                    />

                    {error && (
                        <div className="mt-4 p-4 bg-red-50 text-red-600 rounded-xl flex items-center gap-3 border border-red-200 relative z-10">
                            <AlertCircle size={18} className="shrink-0" />
                            <span className="text-sm font-medium">{error}</span>
                        </div>
                    )}

                    {message && !error && (
                        <div className="mt-4 p-4 bg-green-50 text-green-700 rounded-xl flex items-center gap-3 border border-green-200 relative z-10">
                            <CheckCircle2 size={18} className="shrink-0" />
                            <span className="text-sm font-medium">{message}</span>
                        </div>
                    )}

                    <div className="mt-8 flex gap-4 relative z-10">
                        <button
                            onClick={handleGenerateTimeline}
                            disabled={loading || !caseText}
                            className="flex-1 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-500 hover:to-indigo-500 rounded-2xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 shadow-lg hover:shadow-xl"
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="animate-spin" size={20} />
                                    Extracting Events...
                                </>
                            ) : (
                                <>
                                    <Calendar size={20} />
                                    Generate Timeline
                                </>
                            )}
                        </button>

                        {timeline.length > 0 && (
                            <button
                                onClick={handleClear}
                                className="px-6 py-4 bg-nyaya-bg text-nyaya-text rounded-2xl font-bold hover:bg-nyaya-surface transition-all border border-nyaya-border"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="lg:col-span-2 h-[850px]">
                {!loading && timeline.length === 0 ? (
                    <div className="h-full bg-nyaya-surface border border-nyaya-border rounded-3xl p-12 flex flex-col items-center justify-center text-center shadow-2xl">
                        <div className="w-16 h-16 bg-nyaya-bg rounded-full border border-nyaya-border flex items-center justify-center mb-6 shadow-inner">
                            <Clock size={32} className="text-nyaya-muted/50" />
                        </div>
                        <h3 className="text-xl font-bold text-nyaya-text mb-2">Case Timeline</h3>
                        <p className="text-base text-nyaya-muted max-w-sm leading-relaxed">
                            Enter dated case material on the left to build a chronology locally in the browser.
                        </p>
                    </div>
                ) : loading ? (
                    <div className="h-full bg-nyaya-surface border border-nyaya-border rounded-3xl p-8 space-y-5 animate-pulse">
                        <div className="h-6 w-40 bg-nyaya-border rounded-full" />
                        <div className="space-y-4 pt-8">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="h-24 bg-nyaya-border rounded-2xl" />
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="bg-nyaya-surface border border-nyaya-border rounded-3xl p-8 h-full flex flex-col shadow-2xl">
                        <h3 className="text-2xl font-medium text-nyaya-text mb-8 flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-nyaya-bg border border-nyaya-border flex items-center justify-center">
                                <Calendar className="text-nyaya-primary" size={20} />
                            </div>
                            Case Chronology
                            <span className="text-[11px] font-bold bg-nyaya-bg text-nyaya-muted px-3 py-1.5 rounded-full border border-nyaya-border tracking-widest uppercase ml-2">{timeline.length} Events</span>
                        </h3>

                        <div className="flex-1 overflow-y-auto space-y-4 custom-scrollbar pr-2">
                            {timeline.map((event, index) => (
                                <button
                                    key={`${event.date}-${index}`}
                                    onClick={() => setSelectedEvent(event)}
                                    className={`w-full text-left rounded-2xl border p-5 transition-all ${selectedEvent?.title === event.title && selectedEvent?.date === event.date ? 'border-nyaya-primary bg-nyaya-primary/5 shadow-lg' : 'border-nyaya-border bg-nyaya-bg hover:border-nyaya-primary/40'}`}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-nyaya-muted mb-2">Event {index + 1}</div>
                                            <h4 className="font-bold text-nyaya-text text-[16px] leading-snug">{event.title}</h4>
                                        </div>
                                        <span className="text-[11px] font-black bg-nyaya-text text-nyaya-bg px-3 py-1.5 rounded-lg tracking-widest uppercase whitespace-nowrap">
                                            {event.date !== 'Unknown' ? event.date : 'Unknown'}
                                        </span>
                                    </div>
                                    <p className="text-[14px] text-nyaya-muted leading-relaxed mt-3">{event.description}</p>
                                </button>
                            ))}
                        </div>

                        {selectedEvent && (
                            <div className="mt-6 pt-6 border-t border-nyaya-border">
                                <div className="bg-nyaya-bg rounded-2xl p-8 border border-nyaya-border shadow-inner">
                                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 mb-4 border-b border-nyaya-border/50 pb-4">
                                        <h4 className="font-medium text-nyaya-text text-xl max-w-xl leading-tight">{selectedEvent.title}</h4>
                                        <span className="text-[10px] font-black bg-nyaya-text text-nyaya-bg px-4 py-2 rounded-lg tracking-widest uppercase whitespace-nowrap self-start">
                                            {selectedEvent.date !== 'Unknown' ? selectedEvent.date : 'Date Unknown'}
                                        </span>
                                    </div>
                                    <p className="text-[15px] text-nyaya-muted leading-loose font-medium">{selectedEvent.description}</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
