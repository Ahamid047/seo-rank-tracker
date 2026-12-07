import Analysis from "../models/Analysis.js";
import User from "../models/User.js";
import { analyzeWebsite, normalizeUrl } from "../services/seoAnalyzer.js";

export const createAnalysis = async (req, res) => {
    try {
        const { url } = req.body;
        if (!url || !url.trim()) {
            return res.status(400).json({ success: false, message: "Website URL is required" });
        }

        let normalized;
        try {
            normalized = normalizeUrl(url);
        } catch {
            return res.status(400).json({ success: false, message: "Please enter a valid website URL" });
        }

        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Reset daily counter if lastAnalysisDate is from a previous UTC day
        const today = new Date().toISOString().slice(0, 10);
        const lastDate = user.lastAnalysisDate ? new Date(user.lastAnalysisDate).toISOString().slice(0, 10) : null;
        if (lastDate !== today) {
            user.analysisCount = 0;
        }

        if (user.plan === "free" && user.analysisCount >= 25) {
            return res.status(429).json({
                success: false,
                message: "Daily free scan limit (25) reached. Upgrade to Pro for unlimited scans.",
            });
        }

        try {
            const result = await analyzeWebsite(normalized);
            const analysis = await Analysis.create({
                userId: req.userId,
                ...result,
            });

            user.analysisCount += 1;
            user.lastAnalysisDate = new Date();
            await user.save();

            return res.status(201).json({
                success: true,
                analysis,
                user: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    plan: user.plan,
                    analysisCount: user.analysisCount,
                    lastAnalysisDate: user.lastAnalysisDate,
                },
            });
        } catch (scrapeErr) {
            const failedAnalysis = await Analysis.create({
                userId: req.userId,
                url: normalized,
                status: "failed",
                errorMessage: scrapeErr.message || "Could not reach website",
            });
            return res.status(422).json({
                success: false,
                message: `Could not analyze ${normalized}: ${scrapeErr.message}`,
                analysis: failedAnalysis,
            });
        }
    } catch (error) {
        console.error("Create analysis error:", error.message);
        return res.status(500).json({ success: false, message: "Server error during SEO analysis" });
    }
};

export const getAnalyses = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const search = (req.query.search || "").trim();
        const status = (req.query.status || "all").trim();
        const sort = (req.query.sort || "newest").trim();

        const filter = { userId: req.userId };
        if (search) {
            filter.url = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
        }
        if (status && status !== "all") {
            filter.status = status;
        }

        const sortMap = {
            newest: { createdAt: -1 },
            oldest: { createdAt: 1 },
            score_high: { overallScore: -1 },
            score_low: { overallScore: 1 },
        };

        const [analyses, total] = await Promise.all([
            Analysis.find(filter)
                .sort(sortMap[sort] || sortMap.newest)
                .skip((page - 1) * limit)
                .limit(limit),
            Analysis.countDocuments(filter),
        ]);

        return res.json({
            success: true,
            analyses,
            total,
            page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        });
    } catch (error) {
        console.error("Get analyses error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const getAnalysisById = async (req, res) => {
    try {
        const analysis = await Analysis.findOne({ _id: req.params.id, userId: req.userId });
        if (!analysis) {
            return res.status(404).json({ success: false, message: "Analysis report not found" });
        }
        return res.json({ success: true, analysis });
    } catch (error) {
        console.error("Get analysis error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const deleteAnalysis = async (req, res) => {
    try {
        const deleted = await Analysis.findOneAndDelete({ _id: req.params.id, userId: req.userId });
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Analysis not found" });
        }
        return res.json({ success: true, message: "Analysis deleted" });
    } catch (error) {
        console.error("Delete analysis error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};
