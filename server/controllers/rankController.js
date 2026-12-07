import RankTracking from "../models/RankTracking.js";
import {
    checkKeywordRank,
    computeRankPrediction,
    extractDomain,
    generateKeywordRecommendations,
} from "../services/rankEngine.js";
import { normalizeUrl } from "../services/seoAnalyzer.js";

function mergeRecommendations(nextRecs, existingRecs = []) {
    const appliedTitles = new Set(
        existingRecs.filter((r) => r.status === "applied").map((r) => r.title)
    );
    return nextRecs.map((rec) => ({
        ...rec,
        status: appliedTitles.has(rec.title) ? "applied" : "pending",
    }));
}

export const getRanks = async (req, res) => {
    try {
        const keywords = await RankTracking.find({ userId: req.userId }).sort({ createdAt: -1 });
        return res.json({ success: true, keywords });
    } catch (error) {
        console.error("Get ranks error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const addRank = async (req, res) => {
    try {
        const { keyword, url } = req.body;
        if (!keyword || !keyword.trim() || !url || !url.trim()) {
            return res.status(400).json({ success: false, message: "Keyword and website URL are required" });
        }

        let normalizedUrl;
        let domain;
        try {
            normalizedUrl = normalizeUrl(url);
            domain = extractDomain(normalizedUrl);
        } catch {
            return res.status(400).json({ success: false, message: "Please provide a valid URL" });
        }

        const cleanKeyword = keyword.trim();
        const existing = await RankTracking.findOne({
            userId: req.userId,
            keyword: { $regex: `^${cleanKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
            domain,
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                message: `Already tracking "${cleanKeyword}" for ${domain}`,
            });
        }

        const checkResult = await checkKeywordRank(cleanKeyword, normalizedUrl);
        const now = new Date();

        const rankHistory = [
            {
                date: now,
                position: checkResult.position,
                page: checkResult.page,
                title: checkResult.title,
                snippet: checkResult.snippet,
            },
        ];

        const recommendations = generateKeywordRecommendations(
            cleanKeyword,
            normalizedUrl,
            checkResult.pageAudit,
            checkResult.competitors,
            checkResult.scraped
        );

        const prediction = computeRankPrediction(rankHistory, checkResult.pageAudit, recommendations);

        const tracking = await RankTracking.create({
            userId: req.userId,
            keyword: cleanKeyword,
            url: normalizedUrl,
            domain,
            currentPosition: checkResult.position,
            currentPage: checkResult.page,
            bestPosition: checkResult.position,
            positionChange: 0,
            active: true,
            lastChecked: now,
            status: "completed",
            source: checkResult.source,
            rankHistory,
            competitors: checkResult.competitors,
            prediction,
            recommendations,
            pageAuditSnapshot: checkResult.pageAudit,
        });

        return res.status(201).json({ success: true, tracking });
    } catch (error) {
        console.error("Add rank error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to track keyword" });
    }
};

export const getRankById = async (req, res) => {
    try {
        const tracking = await RankTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) {
            return res.status(404).json({ success: false, message: "Tracked keyword not found" });
        }

        if (!tracking.prediction || !tracking.prediction.forecastSeries || tracking.prediction.forecastSeries.length === 0) {
            tracking.prediction = computeRankPrediction(
                tracking.rankHistory,
                tracking.pageAuditSnapshot || {},
                tracking.recommendations || []
            );
            await tracking.save();
        }

        return res.json({ success: true, tracking });
    } catch (error) {
        console.error("Get rank error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const refreshRank = async (req, res) => {
    try {
        const tracking = await RankTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) {
            return res.status(404).json({ success: false, message: "Tracked keyword not found" });
        }

        const prevPosition = tracking.currentPosition;
        const checkResult = await checkKeywordRank(tracking.keyword, tracking.url, prevPosition);
        const now = new Date();

        // Positive positionChange means ranking moved UP (e.g., from #10 to #6 = +4)
        const positionChange =
            typeof prevPosition === "number" && typeof checkResult.position === "number"
                ? prevPosition - checkResult.position
                : 0;

        const bestPosition =
            typeof tracking.bestPosition === "number" && typeof checkResult.position === "number"
                ? Math.min(tracking.bestPosition, checkResult.position)
                : checkResult.position ?? tracking.bestPosition;

        tracking.currentPosition = checkResult.position;
        tracking.currentPage = checkResult.page;
        tracking.bestPosition = bestPosition;
        tracking.positionChange = positionChange;
        tracking.lastChecked = now;
        tracking.status = "completed";
        tracking.source = checkResult.source;
        tracking.competitors = checkResult.competitors;
        tracking.pageAuditSnapshot = checkResult.pageAudit;

        tracking.rankHistory.push({
            date: now,
            position: checkResult.position,
            page: checkResult.page,
            title: checkResult.title,
            snippet: checkResult.snippet,
        });

        const freshRecs = generateKeywordRecommendations(
            tracking.keyword,
            tracking.url,
            checkResult.pageAudit,
            checkResult.competitors,
            checkResult.scraped
        );
        tracking.recommendations = mergeRecommendations(freshRecs, tracking.recommendations);
        tracking.prediction = computeRankPrediction(
            tracking.rankHistory,
            tracking.pageAuditSnapshot,
            tracking.recommendations
        );

        await tracking.save();
        return res.json({ success: true, tracking });
    } catch (error) {
        console.error("Refresh rank error:", error.message);
        return res.status(500).json({ success: false, message: "Failed to refresh keyword ranking" });
    }
};

export const toggleRankActive = async (req, res) => {
    try {
        const tracking = await RankTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) {
            return res.status(404).json({ success: false, message: "Tracked keyword not found" });
        }

        tracking.active = !tracking.active;
        await tracking.save();
        return res.json({ success: true, tracking });
    } catch (error) {
        console.error("Toggle rank error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const toggleRecommendationStatus = async (req, res) => {
    try {
        const idx = parseInt(req.params.index, 10);
        const tracking = await RankTracking.findOne({ _id: req.params.id, userId: req.userId });
        if (!tracking) {
            return res.status(404).json({ success: false, message: "Tracked keyword not found" });
        }

        if (Number.isNaN(idx) || idx < 0 || idx >= tracking.recommendations.length) {
            return res.status(400).json({ success: false, message: "Invalid recommendation index" });
        }

        const current = tracking.recommendations[idx].status;
        tracking.recommendations[idx].status = current === "applied" ? "pending" : "applied";
        tracking.prediction = computeRankPrediction(
            tracking.rankHistory,
            tracking.pageAuditSnapshot || {},
            tracking.recommendations
        );

        await tracking.save();
        return res.json({ success: true, tracking });
    } catch (error) {
        console.error("Toggle recommendation error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

export const deleteRank = async (req, res) => {
    try {
        const deleted = await RankTracking.findOneAndDelete({ _id: req.params.id, userId: req.userId });
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Tracked keyword not found" });
        }
        return res.json({ success: true, message: "Keyword tracking deleted" });
    } catch (error) {
        console.error("Delete rank error:", error.message);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};
