/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SearchIcon, GlobeIcon, FileSearchIcon, BrainIcon, CheckCircleIcon, AlertCircle, Loader2, ArrowRightIcon } from "lucide-react";
import toast from "react-hot-toast";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";

const STEPS = [
    { icon: <GlobeIcon size={22} />, label: "Connecting to site", desc: "Fetching live HTML and response headers..." },
    { icon: <FileSearchIcon size={22} />, label: "Scanning website", desc: "Extracting meta tags, headings, links, images..." },
    { icon: <BrainIcon size={22} />, label: "SEO & Optimization Audit", desc: "Scoring technical health & generating recommendations..." },
    { icon: <CheckCircleIcon size={22} />, label: "Report Ready", desc: "Your SEO report is complete!" },
];

export default function Analyze() {
    const [searchParams] = useSearchParams();
    const [url, setUrl] = useState(() => searchParams.get("url") || "");
    const [analyzing, setAnalyzing] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const [error, setError] = useState("");
    const timerRefs = useRef<number[]>([]);

    const { setUser } = useAuth();
    const navigate = useNavigate();

    const clearTimers = () => {
        timerRefs.current.forEach((t) => window.clearTimeout(t));
        timerRefs.current = [];
    };

    const handleAnalyze = async (submitUrl?: string) => {
        const targetUrl = (submitUrl || url).trim();
        if (!targetUrl) return;

        clearTimers();
        setError("");
        setAnalyzing(true);
        setCurrentStep(0);

        timerRefs.current.push(window.setTimeout(() => setCurrentStep(1), 600));
        timerRefs.current.push(window.setTimeout(() => setCurrentStep(2), 1600));

        try {
            const { data } = await api.post("/analysis", { url: targetUrl });
            clearTimers();
            setCurrentStep(3);
            if (data.user) {
                setUser(data.user);
            }
            toast.success("SEO analysis completed!");
            window.setTimeout(() => {
                setAnalyzing(false);
                navigate(`/report/${data.analysis._id}`);
            }, 500);
        } catch (err: unknown) {
            clearTimers();
            setAnalyzing(false);
            const msg =
                (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
                (err as { message?: string })?.message ||
                "Failed to analyze website";
            setError(msg);
            toast.error(msg);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleAnalyze();
    };

    useEffect(() => {
        const prefillUrl = searchParams.get("url");
        if (prefillUrl) {
            const t = window.setTimeout(() => handleAnalyze(prefillUrl), 300);
            timerRefs.current.push(t);
        }

        return () => clearTimers();
    }, []);

    return (
        <div className="min-h-screen pt-16 md:pt-24 bg-background">
            <div className="max-w-3xl mx-auto px-4 py-12">
                {!analyzing ? (
                    <div>
                        <div className="text-center mb-10 mt-24">
                            <h1 className="text-3xl sm:text-4xl font-medium text-foreground mb-3">
                                Analyze <span className="gradient-text">Any Website</span>
                            </h1>
                            <p className="text-muted-foreground">Enter a URL to get a comprehensive SEO audit & optimization plan.</p>
                        </div>

                        {error && (
                            <div className="mb-6 px-4 py-3 rounded-xl severity-critical text-sm flex items-center gap-2 max-w-xl mx-auto">
                                <AlertCircle size={18} className="shrink-0" />
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="max-w-xl mx-auto">
                            <div className="border border-primary/20 rounded-full p-1.5 px-2 flex items-center gap-2">
                                <div className="flex items-center gap-3 flex-1 px-3">
                                    <SearchIcon size={20} className="text-muted-foreground shrink-0" />
                                    <input
                                        type="text"
                                        value={url}
                                        onChange={(e) => setUrl(e.target.value)}
                                        placeholder="Enter website URL (e.g., example.com)"
                                        className="w-full bg-transparent text-foreground placeholder-muted-foreground outline-none text-base py-3"
                                        id="analyze-url-input"
                                        autoFocus
                                    />
                                </div>
                                <button type="submit" className="bg-primary px-6 py-3 rounded-full flex items-center gap-2 text-primary-foreground text-sm hover:opacity-90 transition-opacity shrink-0" id="analyze-submit-btn" style={{ color: "var(--background)" }}>
                                    Analyze <ArrowRightIcon className="text-background size-4 shrink-0" />
                                </button>
                            </div>
                        </form>

                        <div className="mt-6 text-center text-sm text-muted-foreground">
                            Examples:{" "}
                            {["github.com", "stripe.com", "vercel.com"].map((ex, i) => (
                                <span key={ex}>
                                    <button type="button" onClick={() => setUrl(ex)} className="text-primary hover:underline mx-1">
                                        {ex}
                                    </button>
                                    {i < 2 && "·"}
                                </span>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="glass rounded-2xl p-8 max-w-xl mx-auto mt-16">
                        <div className="text-center mb-8">
                            <Loader2 size={40} className="animate-spin text-primary mx-auto mb-3" />
                            <h2 className="text-xl font-semibold text-foreground">Analyzing {url}</h2>
                            <p className="text-xs text-muted-foreground mt-1">Running live HTML crawl and SEO checks...</p>
                        </div>

                        <div className="space-y-4">
                            {STEPS.map((step, i) => {
                                const done = i < currentStep;
                                const active = i === currentStep;
                                return (
                                    <div key={step.label} className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${active ? "border-primary/40 bg-primary/5" : done ? "border-success/30 bg-success/5" : "border-border opacity-50"}`}>
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${done ? "text-success" : active ? "text-primary" : "text-muted-foreground"}`}>
                                            {step.icon}
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-foreground">{step.label}</p>
                                            <p className="text-xs text-muted-foreground">{step.desc}</p>
                                        </div>
                                        {active && <Loader2 size={16} className="animate-spin text-primary" />}
                                        {done && <CheckCircleIcon size={16} className="text-success" />}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
