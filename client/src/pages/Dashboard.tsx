import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SearchIcon, ArrowRightIcon, BarChart3Icon, GlobeIcon, TrendingUpIcon, Target, Sparkles, Lightbulb } from "lucide-react";
import AnalysesCard from "../components/AnalysesCard";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";

interface AnalysisSummary {
    _id: string;
    url: string;
    overallScore: number;
    status: string;
    createdAt: string;
    categories: {
        seo: number;
        performance: number;
        accessibility: number;
        bestPractices: number;
    };
}

interface TrackedKeywordSummary {
    _id: string;
    keyword: string;
    domain: string;
    currentPosition: number | null;
    prediction?: {
        projected30d: number | null;
        optimizedProjected30d: number | null;
        trend: "improving" | "declining" | "stable";
        confidence: number;
    };
    recommendations?: { priority: string; status: string }[];
}

export default function Dashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [url, setUrl] = useState("");
    const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
    const [keywords, setKeywords] = useState<TrackedKeywordSummary[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        Promise.all([api.get("/analysis?limit=6"), api.get("/ranks")])
            .then(([analysisRes, rankRes]) => {
                if (!active) return;
                setAnalyses(analysisRes.data.analyses || []);
                setKeywords(rankRes.data.keywords || []);
            })
            .catch(() => {
                if (!active) return;
                setAnalyses([]);
                setKeywords([]);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const handleAnalyze = (e: React.FormEvent) => {
        e.preventDefault();
        if (url.trim()) {
            navigate(`/analyze?url=${encodeURIComponent(url.trim())}`);
        }
    };

    const completedAnalyses = analyses.filter((a) => a.status === "completed");
    const avgScore = completedAnalyses.length ? Math.round(completedAnalyses.reduce((sum, a) => sum + a.overallScore, 0) / completedAnalyses.length) : 0;

    const improvingCount = keywords.filter((k) => k.prediction?.trend === "improving").length;
    const pendingOptCount = keywords.reduce(
        (sum, k) => sum + (k.recommendations?.filter((r) => r.status !== "applied").length || 0),
        0
    );

    const getScoreClass = (s: number) => {
        if (s >= 80) return "score-good";
        if (s >= 50) return "score-medium";
        return "score-poor";
    };

    return (
        <div className="min-h-screen pt-16 md:pt-24 bg-background">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
                {/* Header */}
                <div className="mb-8">
                    <h1 className="text-2xl sm:text-3xl font-medium text-foreground mb-1">
                        Welcome back, <span className="gradient-text">{user?.name || "User"}</span>
                    </h1>
                    <p className="text-muted-foreground text-sm">Track site rankings, forecast future positions, and act on optimization recommendations.</p>
                </div>

                {/* Quick Analyze */}
                <form onSubmit={handleAnalyze} className="mb-10" style={{ animationDelay: "100ms" }}>
                    <div className="border border-primary/20 rounded-full p-2 flex items-center gap-2 max-w-2xl">
                        <div className="flex items-center gap-3 flex-1 px-3">
                            <SearchIcon size={20} className="text-muted-foreground shrink-0" />
                            <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Enter a URL to analyze..." className="w-full bg-transparent text-foreground placeholder-muted-foreground outline-none text-sm py-3" id="dashboard-url-input" />
                        </div>
                        <button type="submit" className="bg-primary px-5 py-3 rounded-full text-primary-foreground text-sm hover:opacity-90 transition-opacity shrink-0 flex items-center gap-2" style={{ color: "var(--background)" }} id="dashboard-analyze-btn">
                            Analyze
                            <ArrowRightIcon size={16} />
                        </button>
                    </div>
                </form>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
                    <div className="glass rounded-2xl p-5 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <GlobeIcon size={22} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-foreground">{analyses.length}</p>
                            <p className="text-xs text-muted-foreground">Site Audits</p>
                        </div>
                    </div>
                    <div className="glass rounded-2xl p-5 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <TrendingUpIcon size={22} />
                        </div>
                        <div>
                            <p className={`text-2xl font-bold ${avgScore ? getScoreClass(avgScore) : "text-foreground"}`}>{avgScore || "—"}</p>
                            <p className="text-xs text-muted-foreground">Avg SEO Score</p>
                        </div>
                    </div>
                    <div className="glass rounded-2xl p-5 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
                            <Target size={22} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-foreground">{keywords.length}</p>
                            <p className="text-xs text-muted-foreground">Tracked Keywords ({improvingCount} rising)</p>
                        </div>
                    </div>
                    <div className="glass rounded-2xl p-5 flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                            <Lightbulb size={22} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-foreground">{pendingOptCount}</p>
                            <p className="text-xs text-muted-foreground">
                                Optimization Tips · {user?.plan === "free" ? `${Math.max(0, 25 - (user?.analysisCount || 0))} scans left` : "Unlimited"}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Tracked Keywords & Predictions Preview */}
                {keywords.length > 0 && (
                    <div className="mb-10">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                <Sparkles size={18} className="text-accent" />
                                Rank Predictions & Active Trackers
                            </h2>
                            <Link to="/rank-tracker" className="text-sm text-primary hover:underline flex items-center gap-1">
                                Open Rank Tracker <ArrowRightIcon size={14} />
                            </Link>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {keywords.slice(0, 3).map((kw) => (
                                <Link key={kw._id} to={`/rank/${kw._id}`} className="glass rounded-2xl p-5 hover:border-primary/30 transition-all block">
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-foreground truncate">"{kw.keyword}"</p>
                                            <p className="text-xs text-muted-foreground truncate">{kw.domain}</p>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${kw.prediction?.trend === "improving" ? "bg-emerald-500/15 text-emerald-500" : kw.prediction?.trend === "declining" ? "bg-danger/15 text-danger" : "bg-accent/15 text-accent"}`}>
                                            {kw.prediction?.trend || "stable"}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-border">
                                        <div>
                                            <p className="text-base font-bold text-foreground">{kw.currentPosition ? `#${kw.currentPosition}` : "—"}</p>
                                            <p className="text-[10px] text-muted-foreground">Now</p>
                                        </div>
                                        <div>
                                            <p className="text-base font-bold text-accent">{kw.prediction?.projected30d ? `#${kw.prediction.projected30d}` : "—"}</p>
                                            <p className="text-[10px] text-muted-foreground">30d Forecast</p>
                                        </div>
                                        <div>
                                            <p className="text-base font-bold text-emerald-500">{kw.prediction?.optimizedProjected30d ? `#${kw.prediction.optimizedProjected30d}` : "—"}</p>
                                            <p className="text-[10px] text-muted-foreground">If Optimized</p>
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {/* Recent Analyses */}
                <div style={{ animationDelay: "300ms" }}>
                    <div className="flex items-center justify-between mb-5">
                        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                            <BarChart3Icon size={18} className="text-primary" />
                            Recent Site Audits
                        </h2>
                        {analyses.length > 0 && (
                            <Link to="/history" className="text-sm text-primary hover:underline flex items-center gap-1">
                                View All <ArrowRightIcon size={14} />
                            </Link>
                        )}
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <div className="size-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        </div>
                    ) : analyses.length === 0 ? (
                        <div className="glass rounded-2xl p-12 text-center">
                            <SearchIcon size={48} className="mx-auto text-muted-foreground mb-4 opacity-50" />
                            <h3 className="text-lg font-semibold text-foreground mb-2">No analyses yet</h3>
                            <p className="text-sm text-muted-foreground mb-6">Enter a URL above to run your first SEO audit or head to Rank Tracker to monitor keywords.</p>
                            <Link to="/rank-tracker" className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold inline-block" style={{ color: "var(--background)" }}>
                                Track a Keyword
                            </Link>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {analyses.map((a) => (
                                <AnalysesCard key={a._id} analysis={a} />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
