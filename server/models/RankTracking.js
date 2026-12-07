import mongoose from "mongoose";

const rankHistoryEntrySchema = new mongoose.Schema(
    {
        date: { type: Date, default: Date.now },
        position: { type: Number, default: null },
        page: { type: Number, default: null },
        title: { type: String, default: "" },
        snippet: { type: String, default: "" },
    },
    { _id: false }
);

const competitorSchema = new mongoose.Schema(
    {
        position: { type: Number, required: true },
        url: { type: String, required: true },
        domain: { type: String, required: true },
        title: { type: String, default: "" },
        snippet: { type: String, default: "" },
    },
    { _id: false }
);

const recommendationSchema = new mongoose.Schema(
    {
        priority: { type: String, enum: ["high", "medium", "low"], default: "medium" },
        category: { type: String, required: true },
        title: { type: String, required: true },
        description: { type: String, required: true },
        expectedImpact: { type: String, default: "" },
        estimatedGain: { type: Number, default: 1 },
        status: { type: String, enum: ["pending", "applied"], default: "pending" },
    },
    { _id: false }
);

const forecastPointSchema = new mongoose.Schema(
    {
        dayOffset: { type: Number, required: true },
        date: { type: Date, required: true },
        predictedPosition: { type: Number, required: true },
        lowerBound: { type: Number, required: true },
        upperBound: { type: Number, required: true },
    },
    { _id: false }
);

const rankTrackingSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
        keyword: { type: String, required: true, trim: true },
        url: { type: String, required: true, trim: true },
        domain: { type: String, required: true, trim: true },
        currentPosition: { type: Number, default: null },
        currentPage: { type: Number, default: null },
        bestPosition: { type: Number, default: null },
        positionChange: { type: Number, default: 0 },
        active: { type: Boolean, default: true },
        lastChecked: { type: Date, default: null },
        status: { type: String, enum: ["pending", "checking", "completed", "failed"], default: "completed" },
        source: { type: String, default: "heuristic" },
        rankHistory: [rankHistoryEntrySchema],
        competitors: [competitorSchema],
        prediction: {
            projected7d: { type: Number, default: null },
            projected14d: { type: Number, default: null },
            projected30d: { type: Number, default: null },
            optimizedProjected30d: { type: Number, default: null },
            trend: { type: String, enum: ["improving", "declining", "stable"], default: "stable" },
            velocity: { type: Number, default: 0 },
            confidence: { type: Number, default: 50 },
            summary: { type: String, default: "" },
            factors: [{ type: String }],
            forecastSeries: [forecastPointSchema],
            updatedAt: { type: Date, default: null },
        },
        recommendations: [recommendationSchema],
        pageAuditSnapshot: {
            seoScore: { type: Number, default: null },
            keywordInTitle: { type: Boolean, default: false },
            keywordInDescription: { type: Boolean, default: false },
            keywordInH1: { type: Boolean, default: false },
            keywordInUrl: { type: Boolean, default: false },
            keywordDensity: { type: Number, default: 0 },
            wordCount: { type: Number, default: 0 },
            loadTime: { type: Number, default: 0 },
            missingAltCount: { type: Number, default: 0 },
        },
    },
    { timestamps: true }
);

const RankTracking = mongoose.model("RankTracking", rankTrackingSchema);

export default RankTracking;
