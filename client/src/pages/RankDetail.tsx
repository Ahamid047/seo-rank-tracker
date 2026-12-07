/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import {
    ArrowLeft,
    Target,
    Globe,
    Clock,
    TrendingUp,
    TrendingDown,
    Minus,
    RefreshCw,
    AlertCircle,
    ExternalLink,
    Trophy,
    Users,
    Calendar,
    Loader2,
    Sparkles,
    Lightbulb,
    CheckCircle2,
    Circle,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../lib/api";

interface RankHistoryEntry {
    date: string;
    position: number | null;
    page: number | null;
    title: string;
    snippet: string;
}

interface Competitor {
    position: number;
    url: string;
    domain: string;
    title: string;
    snippet: string;
}

interface ForecastPoint {
    dayOffset: number;
    date: string;
    predictedPosition: number;
    lowerBound: number;
    upperBound: number;
}

interface PredictionData {
    projected7d: number | null;
    projected14d: number | null;
    projected30d: number | null;
    optimizedProjected30d: number | null;
    trend: "improving" | "declining" | "stable";
    velocity: number;
    confidence: number;
    summary: string;
    factors: string[];
    forecastSeries: ForecastPoint[];
}

interface RecommendationItem {
    priority: "high" | "medium" | "low";
    category: string;
    title: string;
    description: string;
    expectedImpact: string;
    estimatedGain: number;
    status: "pending" | "applied";
}

interface TrackingData {
    _id: string;
    keyword: string;
    url: string;
    domain: string;
    currentPosition: number | null;
    currentPage: number | null;
    bestPosition: number | null;
    positionChange: number;
    rankHistory: RankHistoryEntry[];
    competitors: Competitor[];
    prediction?: PredictionData;
    recommendations?: RecommendationItem[];
    pageAuditSnapshot?: {
        seoScore: number | null;
        keywordInTitle: boolean;
        keywordInDescription: boolean;
        keywordInH1: boolean;
        keywordInUrl: boolean;
        keywordDensity: number;
        wordCount: number;
        loadTime: number;
        missingAltCount: number;
    };
    active: boolean;
    lastChecked: string | null;
    status: string;
    source?: string;
    createdAt: string;
}

export default function RankDetail() {
    const { id } = useParams();
    const [tracking, setTracking] = useState<TrackingData | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [togglingRec, setTogglingRec] = useState<number | null>(null);
    const [activeTab, setActiveTab] = useState("overview");
    const chartRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!id) return;
        let active = true;
        api.get(`/ranks/${id}`)
            .then(({ data }) => {
                if (active) setTracking(data.tracking);
            })
            .catch(() => {
                if (active) setTracking(null);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [id]);

    const handleRefresh = async () => {
        if (!tracking) return;
        setRefreshing(true);
        try {
            const { data } = await api.post(`/ranks/${tracking._id}/refresh`);
            setTracking(data.tracking);
            toast.success("Rank, prediction, and recommendations updated!");
        } catch {
            toast.error("Failed to refresh ranking");
        } finally {
            setRefreshing(false);
        }
    };

    const handleToggleRecommendation = async (index: number) => {
        if (!tracking) return;
        setTogglingRec(index);
        try {
            const { data } = await api.patch(`/ranks/${tracking._id}/recommendations/${index}`);
            setTracking(data.tracking);
        } catch {
            toast.error("Failed to update recommendation status");
        } finally {
            setTogglingRec(null);
        }
    };

    const drawChart = () => {
        const canvas = chartRef.current;
        if (!canvas || !tracking) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const history = tracking.rankHistory
            .filter((h) => h.position !== null)
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        const forecast = tracking.prediction?.forecastSeries || [];
        if (history.length === 0 && forecast.length === 0) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const w = rect.width;
        const h = rect.height;
        const padding = { top: 30, right: 30, bottom: 50, left: 50 };
        const chartW = w - padding.left - padding.right;
        const chartH = h - padding.top - padding.bottom;

        ctx.clearRect(0, 0, w, h);

        const allPositions = [
            ...history.map((e) => e.position!),
            ...forecast.map((f) => f.predictedPosition),
            ...forecast.map((f) => f.lowerBound),
            ...forecast.map((f) => f.upperBound),
        ];
        const minPos = Math.max(1, Math.min(...allPositions) - 2);
        const maxPos = Math.max(...allPositions) + 2;

        const styles = getComputedStyle(document.documentElement);
        const borderColor = styles.getPropertyValue("--border").trim() || "rgba(128,128,128,0.2)";
        const primaryColor = styles.getPropertyValue("--accent").trim() || "#3b82f6";
        const forecastColor = styles.getPropertyValue("--success").trim() || "#10b981";
        const textColor = styles.getPropertyValue("--muted-foreground").trim() || "rgba(128,128,128,0.5)";
        const bgColor = styles.getPropertyValue("--background").trim() || "#ffffff";

        // Grid & Y labels
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1;
        const gridLines = 5;
        for (let i = 0; i <= gridLines; i++) {
            const y = padding.top + (chartH / gridLines) * i;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(w - padding.right, y);
            ctx.stroke();

            const posVal = Math.round(minPos + ((maxPos - minPos) / gridLines) * i);
            ctx.fillStyle = textColor;
            ctx.font = "11px Outfit";
            ctx.textAlign = "right";
            ctx.fillText(`#${posVal}`, padding.left - 8, y + 4);
        }

        const totalPoints = history.length + forecast.length;
        const getX = (idx: number) => padding.left + (chartW / Math.max(totalPoints - 1, 1)) * idx;
        const getY = (pos: number) => {
            const yNorm = (pos - minPos) / Math.max(1, maxPos - minPos);
            return padding.top + yNorm * chartH;
        };

        // Combined date labels
        const allDates = [
            ...history.map((e) => new Date(e.date)),
            ...forecast.map((f) => new Date(f.date)),
        ];
        ctx.fillStyle = textColor;
        ctx.font = "10px Outfit";
        ctx.textAlign = "center";
        const maxLabels = Math.min(allDates.length, 7);
        const labelStep = Math.max(1, Math.floor(allDates.length / maxLabels));
        for (let i = 0; i < allDates.length; i += labelStep) {
            const d = allDates[i];
            const isFuture = i >= history.length;
            ctx.fillStyle = isFuture ? forecastColor : textColor;
            ctx.fillText(`${d.getMonth() + 1}/${d.getDate()}`, getX(i), h - padding.bottom + 20);
        }

        // Confidence band for forecast
        if (history.length > 0 && forecast.length > 0) {
            const anchorIdx = history.length - 1;
            const anchorPos = history[anchorIdx].position!;

            ctx.beginPath();
            ctx.moveTo(getX(anchorIdx), getY(anchorPos));
            forecast.forEach((f, idx) => {
                ctx.lineTo(getX(history.length + idx), getY(f.lowerBound));
            });
            for (let idx = forecast.length - 1; idx >= 0; idx--) {
                ctx.lineTo(getX(history.length + idx), getY(forecast[idx].upperBound));
            }
            ctx.lineTo(getX(anchorIdx), getY(anchorPos));
            ctx.closePath();
            ctx.fillStyle = "rgba(16, 185, 129, 0.12)";
            ctx.fill();
        }

        // Historical solid line
        if (history.length > 0) {
            ctx.beginPath();
            ctx.strokeStyle = primaryColor;
            ctx.lineWidth = 2.5;
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            history.forEach((entry, i) => {
                const x = getX(i);
                const y = getY(entry.position!);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            // Gradient under history
            const gradient = ctx.createLinearGradient(0, padding.top, 0, h - padding.bottom);
            gradient.addColorStop(0, "rgba(59, 130, 246, 0.15)");
            gradient.addColorStop(1, "rgba(59, 130, 246, 0)");
            ctx.beginPath();
            history.forEach((entry, i) => {
                const x = getX(i);
                const y = getY(entry.position!);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.lineTo(getX(history.length - 1), h - padding.bottom);
            ctx.lineTo(getX(0), h - padding.bottom);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();
        }

        // Predicted dashed line
        if (forecast.length > 0) {
            ctx.save();
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.strokeStyle = forecastColor;
            ctx.lineWidth = 2.5;
            if (history.length > 0) {
                const anchorIdx = history.length - 1;
                ctx.moveTo(getX(anchorIdx), getY(history[anchorIdx].position!));
            }
            forecast.forEach((f, idx) => {
                const x = getX(history.length + idx);
                const y = getY(f.predictedPosition);
                if (idx === 0 && history.length === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();
            ctx.restore();
        }

        // Historical dots
        history.forEach((entry, i) => {
            const x = getX(i);
            const y = getY(entry.position!);
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = primaryColor;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fillStyle = bgColor;
            ctx.fill();
        });

        // Forecast dots
        forecast.forEach((f, idx) => {
            const x = getX(history.length + idx);
            const y = getY(f.predictedPosition);
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = forecastColor;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fillStyle = bgColor;
            ctx.fill();
        });

        // Y-axis title
        ctx.save();
        ctx.translate(12, h / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = textColor;
        ctx.font = "11px Outfit";
        ctx.textAlign = "center";
        ctx.fillText("Position", 0, 0);
        ctx.restore();
    };

    const getChangeIndicator = (change: number) => {
        if (change > 0) return { icon: <TrendingUp size={16} />, text: `+${change}`, class: "text-emerald-500" };
        if (change < 0) return { icon: <TrendingDown size={16} />, text: `${change}`, class: "text-danger" };
        return { icon: <Minus size={16} />, text: "—", class: "text-muted-foreground" };
    };

    const getPositionColor = (pos: number | null | undefined) => {
        if (!pos) return "text-muted-foreground";
        if (pos <= 3) return "text-emerald-500";
        if (pos <= 10) return "text-primary";
        if (pos <= 20) return "text-accent";
        return "text-danger";
    };

    useEffect(() => {
        if (tracking && (activeTab === "overview" || activeTab === "predictions")) {
            drawChart();
        }
    }, [tracking, activeTab]);

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="size-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!tracking) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="text-center glass-strong rounded-2xl p-10">
                    <AlertCircle size={48} className="mx-auto text-danger mb-4" />
                    <h2 className="text-xl font-bold text-foreground mb-2">Tracking Not Found</h2>
                    <Link to="/rank-tracker" className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground mt-4 inline-block" style={{ color: "var(--background)" }}>
                        Back to Rank Tracker
                    </Link>
                </div>
            </div>
        );
    }

    const change = getChangeIndicator(tracking.positionChange);
    const pred = tracking.prediction;
    const recs = tracking.recommendations || [];
    const pendingRecsCount = recs.filter((r) => r.status !== "applied").length;

    const tabs = [
        { id: "overview", label: "Overview" },
        { id: "predictions", label: "Rank Prediction" },
        { id: "recommendations", label: `Optimization (${pendingRecsCount})` },
        { id: "competitors", label: `Competitors (${tracking.competitors.length})` },
        { id: "history", label: "History" },
    ];

    return (
        <div className="min-h-screen pt-16 md:pt-24 bg-background">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
                {/* Back + Header */}
                <div className="mb-8">
                    <Link to="/rank-tracker" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors">
                        <ArrowLeft size={16} />
                        Back to Rank Tracker
                    </Link>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-medium text-foreground">
                                "<span className="gradient-text">{tracking.keyword}</span>"
                            </h1>
                            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground flex-wrap">
                                <Globe size={14} />
                                <span>{tracking.domain}</span>
                                <a href={tracking.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1">
                                    Visit <ExternalLink size={12} />
                                </a>
                                {tracking.source && <span className="text-xs px-2 py-0.5 rounded-full bg-muted">Source: {tracking.source}</span>}
                            </div>
                        </div>
                        <button onClick={handleRefresh} disabled={refreshing || tracking.status === "checking"} className="glass px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-muted/50 transition-all disabled:opacity-50 self-start text-foreground">
                            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                            Check Rank & Re-Forecast
                        </button>
                    </div>
                </div>

                {/* Score Hero */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" style={{ animationDelay: "100ms" }}>
                    <div className="glass-strong rounded-2xl p-6 text-center">
                        <p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1">
                            <Target size={14} />
                            Current Position
                        </p>
                        <p className={`text-4xl font-bold ${getPositionColor(tracking.currentPosition)}`}>{tracking.currentPosition ? `#${tracking.currentPosition}` : "Not Ranked"}</p>
                        {tracking.currentPage && <p className="text-xs text-muted-foreground mt-1">Page {tracking.currentPage}</p>}
                    </div>

                    <div className="glass rounded-2xl p-6 text-center">
                        <p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1">
                            <Sparkles size={14} className="text-accent" />
                            30-Day Prediction
                        </p>
                        <p className={`text-3xl font-bold ${getPositionColor(pred?.projected30d)}`}>{pred?.projected30d ? `#${pred.projected30d}` : "—"}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                            {pred?.optimizedProjected30d ? `Up to #${pred.optimizedProjected30d} if optimized` : "Forecasted"}
                        </p>
                    </div>

                    <div className="glass rounded-2xl p-6 text-center">
                        <p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1">
                            <TrendingUp size={14} />
                            Position Change
                        </p>
                        <div className={`text-3xl font-bold flex items-center justify-center gap-2 ${change.class}`}>
                            {change.icon}
                            {change.text}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">since last check</p>
                    </div>

                    <div className="glass rounded-2xl p-6 text-center">
                        <p className="text-xs text-muted-foreground mb-2 flex items-center justify-center gap-1">
                            <Trophy size={14} />
                            Best Position
                        </p>
                        <p className={`text-3xl font-bold ${getPositionColor(tracking.bestPosition)}`}>{tracking.bestPosition ? `#${tracking.bestPosition}` : "—"}</p>
                        <p className="text-xs text-muted-foreground mt-1">{tracking.rankHistory.length} check(s) recorded</p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 mb-6 overflow-x-auto pb-1" style={{ animationDelay: "200ms" }}>
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? "bg-primary text-primary-foreground" : "glass text-muted-foreground hover:text-foreground hover:bg-muted/50"}`}
                            style={activeTab === tab.id ? { color: "var(--background)" } : {}}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                <div key={activeTab}>
                    {activeTab === "overview" && (
                        <div className="space-y-6">
                            {/* Ranking History + Forecast Chart */}
                            <div className="glass rounded-2xl p-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                                    <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                        <TrendingUp size={20} className="text-primary" />
                                        Ranking History & 30-Day Forecast
                                    </h3>
                                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                        <span className="flex items-center gap-1.5">
                                            <span className="w-3 h-0.5 bg-accent inline-block" /> Historical
                                        </span>
                                        <span className="flex items-center gap-1.5">
                                            <span className="w-3 h-0.5 bg-emerald-500 inline-block border-t border-dashed" /> Predicted
                                        </span>
                                    </div>
                                </div>
                                {tracking.rankHistory.filter((h) => h.position !== null).length > 0 ? (
                                    <div className="relative" style={{ height: "300px" }}>
                                        <canvas ref={chartRef} style={{ width: "100%", height: "100%" }} className="rounded-xl" />
                                    </div>
                                ) : (
                                    <div className="text-center py-12 text-muted-foreground">
                                        <Calendar size={32} className="mx-auto mb-2 opacity-50" />
                                        <p className="text-sm">No ranking data yet.</p>
                                    </div>
                                )}
                                <p className="text-xs text-muted-foreground mt-3 text-center">↑ Lower position number = higher rank. Shaded green band shows predicted confidence interval.</p>
                            </div>

                            {/* Quick Prediction & Top Recommendations Preview */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {pred && (
                                    <div className="glass rounded-2xl p-6">
                                        <div className="flex items-center justify-between mb-3">
                                            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                                <Sparkles size={20} className="text-accent" />
                                                Rank Prediction Summary
                                            </h3>
                                            <button onClick={() => setActiveTab("predictions")} className="text-sm text-primary hover:underline">
                                                Details →
                                            </button>
                                        </div>
                                        <p className="text-sm text-muted-foreground mb-4">{pred.summary}</p>
                                        <div className="grid grid-cols-3 gap-3 text-center">
                                            <div className="bg-muted/40 border border-border rounded-xl p-3">
                                                <p className="text-xl font-bold text-foreground">{pred.projected7d ? `#${pred.projected7d}` : "—"}</p>
                                                <p className="text-[11px] text-muted-foreground">7 Days</p>
                                            </div>
                                            <div className="bg-muted/40 border border-border rounded-xl p-3">
                                                <p className="text-xl font-bold text-accent">{pred.projected14d ? `#${pred.projected14d}` : "—"}</p>
                                                <p className="text-[11px] text-muted-foreground">14 Days</p>
                                            </div>
                                            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                                                <p className="text-xl font-bold text-emerald-500">{pred.optimizedProjected30d ? `#${pred.optimizedProjected30d}` : "—"}</p>
                                                <p className="text-[11px] text-muted-foreground">Optimized 30d</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="glass rounded-2xl p-6">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                            <Lightbulb size={20} className="text-warning" />
                                            Top Optimization Fixes
                                        </h3>
                                        <button onClick={() => setActiveTab("recommendations")} className="text-sm text-primary hover:underline">
                                            View All ({recs.length}) →
                                        </button>
                                    </div>
                                    {recs.length > 0 ? (
                                        <div className="space-y-2.5">
                                            {recs.slice(0, 3).map((rec, i) => (
                                                <div key={i} className="p-3 rounded-xl bg-muted/40 border border-border flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-medium text-foreground truncate">{rec.title}</p>
                                                        <p className="text-xs text-muted-foreground">{rec.category} · {rec.expectedImpact}</p>
                                                    </div>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase shrink-0 ${rec.priority === "high" ? "severity-critical" : rec.priority === "medium" ? "severity-warning" : "severity-info"}`}>
                                                        {rec.priority}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-muted-foreground">Page is well-optimized for this keyword.</p>
                                    )}
                                </div>
                            </div>

                            {/* Top 3 Competitors Preview */}
                            {tracking.competitors.length > 0 && (
                                <div className="glass rounded-2xl p-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                            <Users size={20} className="text-accent" />
                                            Top Competitors
                                        </h3>
                                        <button onClick={() => setActiveTab("competitors")} className="text-sm text-primary hover:underline">
                                            View All →
                                        </button>
                                    </div>
                                    <div className="space-y-2">
                                        {tracking.competitors.slice(0, 3).map((comp, i) => (
                                            <div key={i} className="glass rounded-xl p-4 flex items-start gap-4">
                                                <div
                                                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${
                                                        i === 0 ? "bg-amber-500/15 text-amber-400 border border-amber-500/30" : i === 1 ? "bg-gray-400/15 text-gray-300 border border-gray-400/30" : "bg-orange-500/15 text-orange-400 border border-orange-500/30"
                                                    }`}
                                                >
                                                    #{comp.position}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-foreground truncate">{comp.title || comp.domain}</p>
                                                    <p className="text-xs text-muted-foreground truncate">{comp.domain}</p>
                                                </div>
                                                <a href={comp.url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary shrink-0 transition-colors">
                                                    <ExternalLink size={14} />
                                                </a>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === "predictions" && (
                        <div className="space-y-6">
                            <div className="glass rounded-2xl p-6">
                                <h3 className="text-lg font-semibold text-foreground mb-2 flex items-center gap-2">
                                    <Sparkles size={20} className="text-accent" />
                                    Predictive Ranking Trajectory
                                </h3>
                                <p className="text-sm text-muted-foreground mb-6">{pred?.summary || "Forecasting based on ranking history and on-page SEO readiness."}</p>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6">
                                    <div className="bg-muted/40 border border-border rounded-xl p-4 text-center">
                                        <p className="text-2xl font-bold text-foreground">{pred?.projected7d ? `#${pred.projected7d}` : "—"}</p>
                                        <p className="text-xs text-muted-foreground mt-1">7-Day Forecast</p>
                                    </div>
                                    <div className="bg-muted/40 border border-border rounded-xl p-4 text-center">
                                        <p className="text-2xl font-bold text-foreground">{pred?.projected14d ? `#${pred.projected14d}` : "—"}</p>
                                        <p className="text-xs text-muted-foreground mt-1">14-Day Forecast</p>
                                    </div>
                                    <div className="bg-accent/10 border border-accent/20 rounded-xl p-4 text-center">
                                        <p className="text-2xl font-bold text-accent">{pred?.projected30d ? `#${pred.projected30d}` : "—"}</p>
                                        <p className="text-xs text-muted-foreground mt-1">30-Day Baseline</p>
                                    </div>
                                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-center">
                                        <p className="text-2xl font-bold text-emerald-500">{pred?.optimizedProjected30d ? `#${pred.optimizedProjected30d}` : "—"}</p>
                                        <p className="text-xs text-muted-foreground mt-1">30-Day Optimized</p>
                                    </div>
                                    <div className="bg-muted/40 border border-border rounded-xl p-4 text-center">
                                        <p className="text-2xl font-bold text-primary">{pred?.confidence ?? 50}%</p>
                                        <p className="text-xs text-muted-foreground mt-1">Model Confidence</p>
                                    </div>
                                </div>

                                <div className="relative mb-4" style={{ height: "280px" }}>
                                    <canvas ref={chartRef} style={{ width: "100%", height: "100%" }} className="rounded-xl" />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <div className="glass rounded-2xl p-6">
                                    <h4 className="text-base font-semibold text-foreground mb-3">Forecast Drivers</h4>
                                    <ul className="space-y-2.5">
                                        {(pred?.factors || []).map((f, idx) => (
                                            <li key={idx} className="text-sm text-muted-foreground flex items-start gap-2">
                                                <span className="text-accent mt-0.5">•</span>
                                                <span>{f}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                {tracking.pageAuditSnapshot && (
                                    <div className="glass rounded-2xl p-6">
                                        <h4 className="text-base font-semibold text-foreground mb-3">On-Page Keyword Signals</h4>
                                        <div className="grid grid-cols-2 gap-3 text-sm">
                                            {[
                                                { label: "Keyword in Title", ok: tracking.pageAuditSnapshot.keywordInTitle },
                                                { label: "Keyword in H1", ok: tracking.pageAuditSnapshot.keywordInH1 },
                                                { label: "Keyword in Meta Desc", ok: tracking.pageAuditSnapshot.keywordInDescription },
                                                { label: "Keyword in URL", ok: tracking.pageAuditSnapshot.keywordInUrl },
                                            ].map((sig) => (
                                                <div key={sig.label} className="p-3 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
                                                    <span className="text-muted-foreground text-xs">{sig.label}</span>
                                                    <span className={`text-xs font-semibold ${sig.ok ? "text-emerald-500" : "text-danger"}`}>{sig.ok ? "Yes" : "No"}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground px-1">
                                            <span>Keyword Density: {tracking.pageAuditSnapshot.keywordDensity}%</span>
                                            <span>SEO Score: {tracking.pageAuditSnapshot.seoScore ?? "—"}/100</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === "recommendations" && (
                        <div className="glass rounded-2xl p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                                <div>
                                    <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                                        <Lightbulb size={20} className="text-warning" />
                                        Optimization Recommendations for "{tracking.keyword}"
                                    </h3>
                                    <p className="text-xs text-muted-foreground mt-1">Mark recommendations as applied after updating your page to track remaining ranking upside.</p>
                                </div>
                                {pred?.optimizedProjected30d && (
                                    <span className="text-xs px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-500 font-medium self-start">
                                        Target if applied: #{pred.optimizedProjected30d}
                                    </span>
                                )}
                            </div>

                            {recs.length > 0 ? (
                                <div className="space-y-3">
                                    {recs.map((rec, i) => (
                                        <div key={i} className={`rounded-xl p-4 border transition-all ${rec.status === "applied" ? "bg-emerald-500/5 border-emerald-500/30 opacity-80" : "bg-muted/30 border-border"}`}>
                                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${rec.priority === "high" ? "severity-critical" : rec.priority === "medium" ? "severity-warning" : "severity-info"}`}>
                                                            {rec.priority} priority
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">{rec.category}</span>
                                                        {rec.expectedImpact && (
                                                            <span className="text-xs text-emerald-500 font-medium">{rec.expectedImpact}</span>
                                                        )}
                                                    </div>
                                                    <h4 className={`text-sm font-semibold text-foreground ${rec.status === "applied" ? "line-through" : ""}`}>{rec.title}</h4>
                                                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{rec.description}</p>
                                                </div>
                                                <button
                                                    onClick={() => handleToggleRecommendation(i)}
                                                    disabled={togglingRec === i}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors ${rec.status === "applied" ? "bg-emerald-500/20 text-emerald-500" : "bg-muted hover:bg-muted/80 text-foreground"}`}
                                                >
                                                    {togglingRec === i ? (
                                                        <Loader2 size={14} className="animate-spin" />
                                                    ) : rec.status === "applied" ? (
                                                        <CheckCircle2 size={14} />
                                                    ) : (
                                                        <Circle size={14} />
                                                    )}
                                                    {rec.status === "applied" ? "Applied" : "Mark Applied"}
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground">
                                    <CheckCircle2 size={32} className="mx-auto mb-2 text-emerald-500" />
                                    <p className="text-sm">No outstanding optimization issues found for this keyword!</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === "competitors" && (
                        <div className="glass rounded-2xl p-6">
                            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                                <Users size={20} className="text-accent" />
                                Competitors for "{tracking.keyword}"
                            </h3>
                            {tracking.competitors.length > 0 ? (
                                <div className="space-y-3">
                                    {tracking.competitors.map((comp, i) => (
                                        <div key={i} className="glass rounded-xl p-4 hover:bg-muted/50 transition-all">
                                            <div className="flex items-start gap-4">
                                                <div
                                                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${
                                                        comp.position <= 3 ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : comp.position <= 10 ? "bg-primary/15 text-primary border border-primary/30" : "bg-accent/15 text-accent border border-accent/30"
                                                    }`}
                                                >
                                                    #{comp.position}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-foreground">{comp.title || "Untitled"}</p>
                                                    <p className="text-xs text-primary mt-0.5">{comp.domain}</p>
                                                    {comp.snippet && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{comp.snippet}</p>}
                                                </div>
                                                <a href={comp.url} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-primary transition-all shrink-0">
                                                    <ExternalLink size={16} />
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground">
                                    <Users size={32} className="mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No competitor data available yet.</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === "history" && (
                        <div className="glass rounded-2xl p-6">
                            <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                                <Clock size={20} className="text-accent" />
                                Ranking History
                            </h3>
                            {tracking.rankHistory.length > 0 ? (
                                <div className="space-y-2">
                                    {[...tracking.rankHistory]
                                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                                        .map((entry, i) => (
                                            <div key={i} className="glass rounded-xl p-4 flex items-center gap-4 hover:bg-muted/50 transition-all">
                                                <div
                                                    className={`w-12 h-12 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${
                                                        entry.position === null
                                                            ? "bg-muted text-muted-foreground border border-border"
                                                            : entry.position <= 3
                                                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                                              : entry.position <= 10
                                                                ? "bg-primary/15 text-primary border border-primary/30"
                                                                : entry.position <= 20
                                                                  ? "bg-accent/15 text-accent border border-accent/30"
                                                                  : "bg-danger/15 text-danger border border-danger/30"
                                                    }`}
                                                >
                                                    {entry.position ? `#${entry.position}` : "—"}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-foreground">
                                                        {new Date(entry.date).toLocaleDateString("en-US", {
                                                            weekday: "short",
                                                            year: "numeric",
                                                            month: "short",
                                                            day: "numeric",
                                                        })}
                                                    </p>
                                                    <div className="flex items-center gap-3 mt-0.5">
                                                        {entry.page && <span className="text-xs text-muted-foreground">Page {entry.page}</span>}
                                                        {entry.title && <span className="text-xs text-muted-foreground truncate">{entry.title}</span>}
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className={`text-lg font-bold ${getPositionColor(entry.position)}`}>{entry.position || "N/R"}</p>
                                                </div>
                                            </div>
                                        ))}
                                </div>
                            ) : (
                                <div className="text-center py-12 text-muted-foreground">
                                    <Calendar size={32} className="mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No history data yet.</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
