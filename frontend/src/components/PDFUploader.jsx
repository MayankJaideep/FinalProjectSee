import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileText, CheckCircle, AlertCircle, Loader, Tag, Trash2 } from 'lucide-react';
import { getStoredKnowledgeDocs, ingestKnowledgeFiles, removeStoredKnowledgeDoc } from '@/lib/clientWorkflows';

export default function PDFUploader() {
    const [files, setFiles] = useState([]);
    const [uploadedDocs, setUploadedDocs] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [status, setStatus] = useState(null);
    const fileInputRef = useRef(null);

    useEffect(() => {
        setUploadedDocs(getStoredKnowledgeDocs());
    }, []);

    const handleFileChange = (e) => {
        if (e.target.files) {
            setFiles(Array.from(e.target.files));
            setStatus(null);
        }
    };

    const handleUpload = async () => {
        if (!files.length) return;
        setUploading(true);
        setStatus(null);
        try {
            const created = await ingestKnowledgeFiles(files);
            setUploadedDocs((prev) => [...created, ...prev]);
            setFiles([]);
            setStatus('success');
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (error) {
            console.error('Local knowledge-base ingestion failed:', error);
            setStatus('error');
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = (id) => {
        setUploadedDocs(removeStoredKnowledgeDoc(id));
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 relative z-10 py-12 px-6">
            <div className="bg-nyaya-surface border border-nyaya-border rounded-4xl p-10 md:p-14 text-center relative overflow-hidden shadow-2xl">
                <div className="absolute top-0 right-0 w-64 h-64 bg-nyaya-primary/5 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 w-64 h-64 bg-nyaya-accent/5 rounded-full blur-3xl -ml-32 -mb-32 pointer-events-none"></div>
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-nyaya-accent/30 via-nyaya-primary/50 to-nyaya-accent/30"></div>

                <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-nyaya-border rounded-[2.5rem] p-12 md:p-16 cursor-pointer hover:border-nyaya-primary/50 hover:bg-nyaya-bg/50 transition-all duration-300 bg-nyaya-bg relative z-10 shadow-inner"
                >
                    <div className="w-24 h-24 bg-nyaya-surface text-nyaya-primary rounded-3xl shadow-glow border border-nyaya-primary/20 flex items-center justify-center mx-auto mb-8 transition-all duration-500">
                        <Upload size={40} strokeWidth={1.5} />
                    </div>
                    <h3 className="text-2xl font-medium text-nyaya-text tracking-tight mb-3">Build a Local Knowledge Base</h3>
                    <p className="text-[15px] font-medium text-nyaya-muted max-w-md mx-auto leading-relaxed">
                        Add PDF or text-based reference files. They are stored only in this browser and tagged for the other client-side tools.
                    </p>
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        multiple
                        accept=".pdf,.txt,.md,.json"
                        className="hidden"
                    />
                </div>

                {files.length > 0 && (
                    <div className="mt-10 space-y-3 relative z-10 text-left">
                        {files.map((file, idx) => (
                            <div key={idx} className="flex items-center gap-4 bg-nyaya-bg border border-nyaya-border shadow-sm p-4 rounded-2xl text-[14px] text-nyaya-text font-medium">
                                <div className="w-12 h-12 rounded-xl bg-nyaya-surface border border-nyaya-border flex items-center justify-center flex-shrink-0 shadow-inner">
                                    <FileText size={20} className="text-nyaya-primary" />
                                </div>
                                <span className="flex-1 truncate">{file.name}</span>
                                <span className="text-[10px] font-bold uppercase tracking-widest text-nyaya-muted bg-nyaya-surface px-3 py-1.5 rounded-lg border border-nyaya-border shadow-sm">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                            </div>
                        ))}
                    </div>
                )}

                <div className="mt-10 relative z-10">
                    <button
                        onClick={handleUpload}
                        disabled={uploading || files.length === 0}
                        className={`w-full py-5 px-8 rounded-2xl font-bold flex items-center justify-center gap-3 transition-all duration-300 ${files.length === 0 ? 'bg-nyaya-bg text-nyaya-muted border border-nyaya-border cursor-not-allowed' : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-500 hover:to-indigo-500 shadow-lg hover:shadow-xl hover:-translate-y-1 active:scale-[0.98]'}`}
                    >
                        {uploading ? (
                            <>
                                <Loader className="animate-spin" size={20} />
                                Indexing Locally...
                            </>
                        ) : status === 'success' ? (
                            <>
                                <CheckCircle size={20} className="text-green-200" />
                                Added to Knowledge Base
                            </>
                        ) : status === 'error' ? (
                            <>
                                <AlertCircle size={20} className="text-red-200" />
                                Upload Failed
                            </>
                        ) : (
                            'Add to Knowledge Base'
                        )}
                    </button>
                </div>
            </div>

            {uploadedDocs.length > 0 ? (
                <div className="bg-white rounded-[2.5rem] p-10 border border-nyaya-border shadow-sm text-left relative z-10 w-full mb-6">
                    <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-nyaya-text"><Tag className="text-nyaya-primary" /> Local Document Library</h3>
                    <div className="space-y-4">
                        {uploadedDocs.map((doc) => (
                            <div key={doc.id} className="border border-nyaya-border/60 rounded-2xl p-5 hover:shadow-md transition bg-white">
                                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <div className="font-bold text-slate-800 text-[15px] truncate">{doc.name}</div>
                                        <div className="text-xs text-slate-500 mt-1">{(doc.size / 1024 / 1024).toFixed(2)} MB • Added {new Date(doc.addedAt).toLocaleDateString()}</div>
                                        <p className="text-sm text-slate-600 leading-relaxed mt-3">{doc.excerpt}</p>
                                    </div>
                                    <button onClick={() => handleDelete(doc.id)} className="shrink-0 p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600" title="Remove from local library">
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2 items-center mt-4">
                                    <span className="px-2 py-1 bg-slate-100 text-slate-700 text-[10px] uppercase font-bold rounded-md border border-slate-200">{doc.tags?.type || 'Document'}</span>
                                    {doc.tags?.court && <span className="px-2 py-1 bg-amber-50 text-amber-700 text-[10px] uppercase font-bold rounded-md border border-amber-200">{doc.tags.court}</span>}
                                    {doc.tags?.category && <span className="px-2 py-1 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded-md border border-indigo-200">{doc.tags.category}</span>}
                                    {doc.tags?.acts?.slice(0, 2).map((a, j) => (
                                        <span key={j} className="px-2 py-1 bg-purple-50 text-purple-700 text-[10px] font-bold rounded-md border border-purple-200">{a}</span>
                                    ))}
                                    {doc.tags?.sections?.slice(0, 3).map((s, j) => (
                                        <span key={j} className="px-2 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md border border-emerald-200">{s}</span>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ) : !uploading && (
                <div className="flex flex-col items-center justify-center text-center py-4 text-nyaya-muted animate-in fade-in">
                    <p className="text-sm font-medium">No local references yet. Add files above to power the dashboard and drafting tools.</p>
                </div>
            )}
        </div>
    );
}
